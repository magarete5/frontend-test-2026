/**
 * Reading validation results.
 *
 * The Zod schema is the form's only validator, so the form-level error map
 * (`form.state.errorMap.onChange`, field name -> messages) is the complete list
 * of problems. Everything that shows an error reads it from there: inline
 * messages, the error summary and the validity badge always agree, and an
 * error survives its field being unmounted and remounted when the condition
 * tree is rearranged.
 */

/** One validation problem, ready to show in the error summary. */
export interface FormIssue {
  /** Field name, which is also how the offending control is found. */
  name: string
  /** Index of the flag the problem belongs to. */
  flagIndex: number
  /** Where the problem is inside that flag, in the user's terms. */
  label: string
  message: string
}

/**
 * TanStack Form types the error map by what a validator may return, which is
 * wider than what `validateEditor` returns. This narrows it back.
 */
function toMessages(errors: unknown): string[] {
  return Array.isArray(errors)
    ? errors.filter((error): error is string => typeof error === 'string')
    : []
}

function isErrorMap(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Names of the fields that have a problem. */
export function getIssueNames(errorMap: unknown): string[] {
  return isErrorMap(errorMap) ? Object.keys(errorMap) : []
}

/** How many problems the form has, without describing them. */
export function countIssues(errorMap: unknown): number {
  if (!isErrorMap(errorMap)) return 0
  return Object.values(errorMap).reduce<number>(
    (count, errors) => count + toMessages(errors).length,
    0,
  )
}

/** Indexes of the flags that have a problem, in ascending order. */
export function getInvalidFlagIndexes(errorMap: unknown): number[] {
  return [...new Set(getIssueNames(errorMap).map(getFlagIndex))].sort(
    (a, b) => a - b,
  )
}

/** The message to show for one field, if it has a problem. */
export function getFieldMessage(
  errorMap: unknown,
  name: string,
): string | undefined {
  return isErrorMap(errorMap) ? toMessages(errorMap[name]).at(0) : undefined
}

const FLAG_NAME_PREFIX = /^flags\[(\d+)\]\.?/

/** Index of the flag a field belongs to; 0 for names outside any flag. */
function getFlagIndex(name: string): number {
  const match = FLAG_NAME_PREFIX.exec(name)
  return match ? Number(match[1]) : 0
}

const FLAG_PROPERTY_LABELS: Record<string, string> = {
  name: 'Flag name',
  description: 'Description',
  version: 'Version',
  variations: 'Variations',
}

const NODE_PROPERTY_LABELS: Record<string, string> = {
  field: 'Attribute',
  operator: 'Operator',
  value: 'Value',
  children: 'Empty group',
}

const ROLLOUT_STEP_LABELS: Record<string, string> = {
  variationId: 'Variation',
  percentage: 'Percentage',
  date: 'Date',
}

/** Describes a path inside a serve configuration, e.g. `progressive.end.date`. */
function describeServe(path: string): string {
  if (path === 'variationId') return 'Variation to serve'
  if (path === 'percentages') return 'Rollout percentages'
  if (path.startsWith('percentages.')) return 'Rollout percentage'

  const step = /^progressive\.(initial|end)\.(\w+)$/.exec(path)
  if (step) {
    const end = step[1] === 'initial' ? 'Start on' : 'End on'
    return `${end} › ${ROLLOUT_STEP_LABELS[step[2]] ?? step[2]}`
  }
  return path
}

function describeRule(path: string): string {
  if (path === 'name') return 'Rule name'
  if (path === 'percentage') return 'Percentage'
  if (path.startsWith('serve.'))
    return describeServe(path.slice('serve.'.length))

  // Inside the condition tree: collect the position at every level.
  const positions = [...path.matchAll(/children\[(\d+)\]/g)].map(
    (match) => Number(match[1]) + 1,
  )
  const lastSegment = path.split('.').at(-1) ?? ''
  const property = NODE_PROPERTY_LABELS[lastSegment] ?? path
  if (positions.length === 0) return property
  const kind = lastSegment === 'children' ? 'Group' : 'Condition'
  return `${kind} ${positions.join('.')} › ${property}`
}

/**
 * Turns a field name into a location a person can find on screen, e.g.
 * `flags[0].targeting[0].query.children[1].children[0].value` becomes
 * "Rule 1 › Condition 2.1 › Value". The flag itself is not part of the label.
 */
function describeFieldName(name: string): string {
  const path = name.replace(FLAG_NAME_PREFIX, '')
  if (path in FLAG_PROPERTY_LABELS) return FLAG_PROPERTY_LABELS[path]

  const variation = /^variations\[(\d+)\]\.(name|value)$/.exec(path)
  if (variation) {
    const property = variation[2] === 'name' ? 'Name' : 'Value'
    return `Variation ${Number(variation[1]) + 1} › ${property}`
  }

  const metadata = /^metadata\[(\d+)\]\.(key|value)$/.exec(path)
  if (metadata) {
    const property = metadata[2] === 'key' ? 'Key' : 'Value'
    return `Metadata ${Number(metadata[1]) + 1} › ${property}`
  }

  if (path.startsWith('defaultRule.')) {
    return `Default rule › ${describeServe(path.slice('defaultRule.'.length))}`
  }

  const rule = /^targeting\[(\d+)\]\.(.+)$/.exec(path)
  if (rule) return `Rule ${Number(rule[1]) + 1} › ${describeRule(rule[2])}`

  return path
}

/**
 * Flattens the form-level error map into a list, in schema order. With
 * `only`, the list is limited to those field names.
 */
export function collectIssues(
  errorMap: unknown,
  only?: ReadonlySet<string>,
): FormIssue[] {
  if (!isErrorMap(errorMap)) return []

  const entries = Object.entries(errorMap).filter(
    ([name]) => !only || only.has(name),
  )
  return entries.flatMap(([name, errors]) =>
    toMessages(errors).map((message) => ({
      name,
      flagIndex: getFlagIndex(name),
      label: describeFieldName(name),
      message,
    })),
  )
}

export function sameIssues(a: FormIssue[], b: FormIssue[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (issue, index) =>
        issue.name === b[index].name && issue.message === b[index].message,
    )
  )
}
