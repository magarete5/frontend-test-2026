/**
 * Reading validation results.
 *
 * The Zod schema is the form's only validator, so the form-level error map
 * (`form.state.errorMap.onChange`, field name -> issues) is the complete list
 * of problems. Everything that shows an error reads it from there: inline
 * messages, the error summary and the validity badge always agree, and an
 * error survives its field being unmounted and remounted when the condition
 * tree is rearranged.
 */

/** One validation problem, ready to show in the error summary. */
export interface FormIssue {
  /** Field name, which is also how the offending control is found. */
  name: string
  /** Where the problem is, in the user's terms. */
  label: string
  message: string
}

/** Extracts messages from Standard Schema issues (`{ message }`) or strings. */
function toMessages(errors: unknown): string[] {
  if (!Array.isArray(errors)) return []

  const messages = new Set<string>()
  for (const error of errors as unknown[]) {
    if (typeof error === 'string') {
      messages.add(error)
    } else if (
      typeof error === 'object' &&
      error !== null &&
      'message' in error &&
      typeof error.message === 'string'
    ) {
      messages.add(error.message)
    }
  }
  return [...messages]
}

function isErrorMap(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** The message to show for one field, if it has a problem. */
export function getFieldMessage(
  errorMap: unknown,
  name: string,
): string | undefined {
  return isErrorMap(errorMap) ? toMessages(errorMap[name]).at(0) : undefined
}

const NODE_PROPERTY_LABELS: Record<string, string> = {
  field: 'Attribute',
  operator: 'Operator',
  value: 'Value',
  children: 'Empty group',
}

const RULE_PROPERTY_LABELS: Record<string, string> = {
  name: 'Rule name',
  variationId: 'Variation to serve',
  percentage: 'Percentage',
}

const TOP_LEVEL_LABELS: Record<string, string> = {
  name: 'Flag name',
  description: 'Description',
  variations: 'Variations',
  'defaultRule.variationId': 'Default rule',
}

/**
 * Turns a field name into a location a person can find on screen, e.g.
 * `targeting[0].query.children[1].children[0].value` becomes
 * "Rule 1 › Condition 2.1 › Value".
 */
export function describeFieldName(name: string): string {
  if (name in TOP_LEVEL_LABELS) return TOP_LEVEL_LABELS[name]

  const variation = /^variations\[(\d+)\]\.(name|value)$/.exec(name)
  if (variation) {
    const property = variation[2] === 'name' ? 'Name' : 'Value'
    return `Variation ${Number(variation[1]) + 1} › ${property}`
  }

  const rule = /^targeting\[(\d+)\]\.(.+)$/.exec(name)
  if (!rule) return name
  const ruleLabel = `Rule ${Number(rule[1]) + 1}`
  const rest = rule[2]
  if (rest in RULE_PROPERTY_LABELS) {
    return `${ruleLabel} › ${RULE_PROPERTY_LABELS[rest]}`
  }

  // Inside the condition tree: collect the position at every level.
  const positions = [...rest.matchAll(/children\[(\d+)\]/g)].map(
    (match) => Number(match[1]) + 1,
  )
  const lastSegment = rest.split('.').at(-1) ?? ''
  const property = NODE_PROPERTY_LABELS[lastSegment] ?? rest
  if (positions.length === 0) return `${ruleLabel} › ${property}`
  const kind = lastSegment === 'children' ? 'Group' : 'Condition'
  return `${ruleLabel} › ${kind} ${positions.join('.')} › ${property}`
}

/** Flattens the form-level error map into a list, in schema order. */
export function collectIssues(errorMap: unknown): FormIssue[] {
  if (!isErrorMap(errorMap)) return []

  return Object.entries(errorMap).flatMap(([name, errors]) =>
    toMessages(errors).map((message) => ({
      name,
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
