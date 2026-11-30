/**
 * Operator registry for targeting conditions.
 *
 * This is the single place that knows which operators exist. The Zod schema,
 * the query serializer and the operator <select> are all derived from it, so
 * adding an operator is a one-line change here.
 */

/** How many values an operator compares the field against. */
export type OperandKind = 'single' | 'list' | 'none'

export interface OperatorDefinition {
  /** Human readable label shown in the operator select. */
  label: string
  /** Token written into the generated query string. */
  token: string
  operand: OperandKind
}

export const OPERATORS = {
  eq: { label: 'equals', token: '==', operand: 'single' },
  ne: { label: 'does not equal', token: '!=', operand: 'single' },
  lt: { label: 'is less than', token: '<', operand: 'single' },
  le: { label: 'is at most', token: '<=', operand: 'single' },
  gt: { label: 'is greater than', token: '>', operand: 'single' },
  ge: { label: 'is at least', token: '>=', operand: 'single' },
  co: { label: 'contains', token: 'co', operand: 'single' },
  sw: { label: 'starts with', token: 'sw', operand: 'single' },
  ew: { label: 'ends with', token: 'ew', operand: 'single' },
  in: { label: 'is one of', token: 'in', operand: 'list' },
  pr: { label: 'is present', token: 'pr', operand: 'none' },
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
