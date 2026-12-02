import { OPERATORS } from './operators'
import type { LiteralKinds } from './operators'
import type { QueryCondition, QueryGroup, QueryNode } from './types'

/**
 * How strings are quoted in a query.
 *
 * - `single`: the assignment's `expected.json` (`group == 'beta'`).
 * - `double`: what GO Feature Flag's query parser actually accepts
 *   (`group == "beta"`); it has no single-quoted strings.
 */
export type QuoteStyle = 'single' | 'double'

/** Plain numbers. `007` is not one: it is an identifier with zeros. */
const INTEGER_PATTERN = /^-?(0|[1-9]\d*)$/
const DECIMAL_PATTERN = /^-?(0|[1-9]\d*)\.\d+$/
const QUOTED_PATTERN = /^(['"])(.*)\1$/s
const BRACKETED_PATTERN = /^\s*\[(.*)\]\s*$/s

/**
 * Characters a query string cannot carry: the parser strips the quotes
 * without un-escaping, so a double quote or a backslash would end the string
 * early and turn the rest of the value into query syntax.
 */
const UNSAFE_IN_STRING = /["\\\p{Cc}\u2028\u2029]/u

type LiteralType = 'integer' | 'decimal' | 'boolean' | 'string'

interface Literal {
  type: LiteralType
  /** The value without the quotes the user may have typed around it. */
  text: string
}

/**
 * Reads what the user typed. Numbers and booleans are recognised; wrapping
 * the input in quotes forces a string, so `"42"` is the text 42.
 */
function readLiteral(raw: string): Literal {
  const text = raw.trim()
  const quoted = QUOTED_PATTERN.exec(text)
  if (quoted) return { type: 'string', text: quoted[2] }
  if (INTEGER_PATTERN.test(text)) return { type: 'integer', text }
  if (DECIMAL_PATTERN.test(text)) return { type: 'decimal', text }
  if (text === 'true' || text === 'false') return { type: 'boolean', text }
  return { type: 'string', text }
}

function isAllowedBare(type: LiteralType, kinds: LiteralKinds): boolean {
  if (type === 'string' || kinds === 'text') return false
  return kinds === 'any' || type !== 'boolean'
}

function quote(text: string, style: QuoteStyle): string {
  if (style === 'double') return `"${text}"`
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

/**
 * Turns what the user typed into a query literal. `kinds` is what the
 * operator can compare with: `contains` only takes strings, so `555` becomes
 * `'555'` there while it stays a number for `equals`.
 */
export function formatLiteral(
  raw: string,
  kinds: LiteralKinds = 'any',
  style: QuoteStyle = 'single',
): string {
  const literal = readLiteral(raw)
  return isAllowedBare(literal.type, kinds)
    ? literal.text
    : quote(literal.text, style)
}

/**
 * Splits a comma separated list, ignoring blank entries. A comma inside
 * quotes belongs to the item: `"a, b", c` is two items. Surrounding brackets
 * are accepted and dropped, so pasting `["a", "b"]` works.
 */
export function parseList(raw: string): string[] {
  const body = BRACKETED_PATTERN.exec(raw)?.[1] ?? raw
  const items: string[] = []
  let current = ''
  let openQuote: string | null = null

  for (const character of body) {
    if (openQuote) {
      if (character === openQuote) openQuote = null
      current += character
    } else if (
      (character === '"' || character === "'") &&
      current.trim() === ''
    ) {
      // A quote only opens a string at the start of an item, so the
      // apostrophe in `O'Brien, Smith` does not swallow the comma.
      openQuote = character
      current += character
    } else if (character === ',') {
      items.push(current)
      current = ''
    } else {
      current += character
    }
  }
  items.push(current)

  return items.map((item) => item.trim()).filter((item) => item !== '')
}

/**
 * A list must hold one type: all integers, all decimals or all strings.
 * Anything mixed, and booleans, is written as strings.
 */
function formatList(raw: string, style: QuoteStyle): string {
  const literals = parseList(raw).map(readLiteral)
  const type = literals.at(0)?.type
  const isUniformNumbers =
    (type === 'integer' || type === 'decimal') &&
    literals.every((literal) => literal.type === type)

  const items = literals.map((literal) =>
    isUniformNumbers ? literal.text : quote(literal.text, style),
  )
  return `[${items.join(', ')}]`
}

/**
 * Why a condition value cannot be written into a query, if it cannot.
 * `inList` is for the items of an `is one of` list.
 */
export function literalProblem(
  raw: string,
  inList = false,
): string | undefined {
  const literal = readLiteral(raw)
  if (UNSAFE_IN_STRING.test(literal.text)) {
    return 'Remove double quotes, backslashes and line breaks from the value'
  }
  if (literal.type !== 'integer') return undefined

  // GO Feature Flag reads whole numbers as 64-bit integers. Beyond what
  // JavaScript can hold exactly there is no telling what would be compared.
  if (!Number.isSafeInteger(Number(literal.text))) {
    return `${literal.text} is too large for a number. Put it in quotes to compare it as text.`
  }
  // Its grammar has no negative whole numbers inside a list.
  if (inList && literal.text.startsWith('-')) {
    return `A list cannot hold the negative whole number ${literal.text}. Write it with a decimal point, e.g. ${literal.text}.0`
  }
  return undefined
}

function serializeCondition(
  condition: QueryCondition,
  style: QuoteStyle,
): string {
  const field = condition.field.trim()
  // A condition without a field cannot be expressed. Validation reports it;
  // the live preview simply leaves it out.
  if (field === '') return ''

  const { token, operand, literals } = OPERATORS[condition.operator]
  switch (operand) {
    case 'none':
      return `${field} ${token}`
    case 'list':
      return `${field} ${token} ${formatList(condition.value, style)}`
    case 'single':
      return `${field} ${token} ${formatLiteral(condition.value, literals, style)}`
  }
}

function serializeNode(
  node: QueryNode,
  isRoot: boolean,
  style: QuoteStyle,
): string {
  if (node.kind === 'condition') return serializeCondition(node, style)

  const parts = node.children
    .map((child) => serializeNode(child, false, style))
    .filter((part) => part !== '')
  if (parts.length === 0) return ''

  const joined = parts.join(` ${node.combinator} `)
  if (node.not) return `not (${joined})`
  // Parentheses are only needed where they change precedence.
  return isRoot || parts.length === 1 ? joined : `(${joined})`
}

/** Serializes a rule's condition tree into its query string. */
export function serializeQuery(
  root: QueryGroup,
  style: QuoteStyle = 'single',
): string {
  return serializeNode(root, true, style)
}
