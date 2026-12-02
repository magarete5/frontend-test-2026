/**
 * Attributes offered while typing in a condition. Any attribute of the
 * evaluation context can be typed; these are common ones, including the
 * `group` and `role` a targeting rule usually starts from.
 */
export const ATTRIBUTE_SUGGESTIONS = [
  'group',
  'role',
  'email',
  'country',
  'plan',
  'company',
  'anonymous',
] as const

/** Id of the `<datalist>` the attribute inputs point to. */
export const ATTRIBUTE_SUGGESTIONS_ID = 'ff-attribute-suggestions'
