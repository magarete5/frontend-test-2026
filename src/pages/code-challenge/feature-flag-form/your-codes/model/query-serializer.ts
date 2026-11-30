import { OPERATORS } from './operators'
import type { QueryCondition, QueryGroup, QueryNode } from './types'

const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/
const QUOTED_PATTERN = /^(['"])(.*)\1$/s

function quote(text: string): string {
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

/**
 * Turns what the user typed into a query literal.
 *
 * Numbers and booleans stay bare, everything else becomes a quoted string.
 * Wrapping the input in quotes forces a string, so `"42"` yields `'42'`.
 */
export function formatLiteral(raw: string): string {
  const text = raw.trim()
  const quoted = QUOTED_PATTERN.exec(text)
  if (quoted) return quote(quoted[2])
  if (NUMBER_PATTERN.test(text) || text === 'true' || text === 'false') {
    return text
  }
  return quote(text)
}

/** Splits a comma separated list, ignoring blank entries. */
export function parseList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')
}

function serializeCondition(condition: QueryCondition): string {
  const field = condition.field.trim()
  // A condition without a field cannot be expressed. Validation reports it;
  // the live preview simply leaves it out.
  if (field === '') return ''

  const { token, operand } = OPERATORS[condition.operator]
  switch (operand) {
    case 'none':
      return `${field} ${token}`
    case 'list': {
      const items = parseList(condition.value).map(formatLiteral)
      return `${field} ${token} [${items.join(', ')}]`
    }
    case 'single':
      return `${field} ${token} ${formatLiteral(condition.value)}`
  }
}

function serializeNode(node: QueryNode, isRoot: boolean): string {
  if (node.kind === 'condition') return serializeCondition(node)

  const parts = node.children
    .map((child) => serializeNode(child, false))
    .filter((part) => part !== '')
  if (parts.length === 0) return ''

  const joined = parts.join(` ${node.combinator} `)
  if (node.not) return `not (${joined})`
  // Parentheses are only needed where they change precedence.
  return isRoot || parts.length === 1 ? joined : `(${joined})`
}

/** Serializes a rule's condition tree into its query string. */
export function serializeQuery(root: QueryGroup): string {
  return serializeNode(root, true)
}
