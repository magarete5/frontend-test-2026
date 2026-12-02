/**
 * Operator registry for targeting conditions.
 *
 * This is the single place that knows which operators exist. The Zod schema,
 * the query serializer and the operator <select> are all derived from it, so
 * adding an operator is a one-line change here.
 */

/** How many values an operator compares the field against. */
export type OperandKind = 'single' | 'list' | 'none'

/**
 * Which literals an operator accepts in a query. Text operators only work on
 * strings and ordering operators cannot compare booleans, so a value that
 * merely looks like a number or a boolean is written as a string for them.
 */
export type LiteralKinds = 'any' | 'ordered' | 'text'

export interface OperatorDefinition {
  /** Human readable label shown in the operator select. */
  label: string
  /** Token written into the generated query string. */
  token: string
  operand: OperandKind
  literals: LiteralKinds
}

export const OPERATORS = {
  eq: { label: 'equals', token: '==', operand: 'single', literals: 'any' },
  ne: {
    label: 'does not equal',
    token: '!=',
    operand: 'single',
    literals: 'any',
  },
  lt: {
    label: 'is less than',
    token: '<',
    operand: 'single',
    literals: 'ordered',
  },
  gt: {
    label: 'is greater than',
    token: '>',
    operand: 'single',
    literals: 'ordered',
  },
  le: {
    label: 'is at most',
    token: '<=',
    operand: 'single',
    literals: 'ordered',
  },
  ge: {
    label: 'is at least',
    token: '>=',
    operand: 'single',
    literals: 'ordered',
  },
  co: { label: 'contains', token: 'co', operand: 'single', literals: 'text' },
  sw: {
    label: 'starts with',
    token: 'sw',
    operand: 'single',
    literals: 'text',
  },
  ew: { label: 'ends with', token: 'ew', operand: 'single', literals: 'text' },
  in: { label: 'is one of', token: 'in', operand: 'list', literals: 'any' },
  pr: { label: 'is present', token: 'pr', operand: 'none', literals: 'any' },
} as const satisfies Record<string, OperatorDefinition>

export type OperatorId = keyof typeof OPERATORS

export const OPERATOR_IDS = Object.keys(OPERATORS) as [
  OperatorId,
  ...OperatorId[],
]

export const OPERATOR_OPTIONS = OPERATOR_IDS.map((id) => ({
  value: id,
  label: OPERATORS[id].label,
}))

export function isOperatorId(value: unknown): value is OperatorId {
  return typeof value === 'string' && value in OPERATORS
}

export function getOperandKind(operator: OperatorId): OperandKind {
  return OPERATORS[operator].operand
}

export const COMBINATORS = ['and', 'or'] as const
export type Combinator = (typeof COMBINATORS)[number]

/**
 * Words that mean something in a query and therefore cannot name an
 * attribute: the combinators, `not`, the literals `true`, `false` and `null`,
 * and the id of every operator. GO Feature Flag's grammar accepts each
 * comparison both as a symbol and as its word (`==` and `eq`), so the ids of
 * the symbol operators are reserved too.
 */
export const RESERVED_WORDS: ReadonlySet<string> = new Set([
  ...COMBINATORS,
  'not',
  'true',
  'false',
  'null',
  ...OPERATOR_IDS,
])
