import { useStore } from '@tanstack/react-form'

import type { Option } from '../components/fields/choice-fields'
import type { FeatureFlagForm } from './use-feature-flag-form'

function sameOptions(a: Option[], b: Option[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (option, index) =>
        option.value === b[index].value && option.label === b[index].label,
    )
  )
}

/**
 * Variations as select options. The custom comparison means subscribers only
 * re-render when a variation is added, removed or renamed, not when one of
 * the variation values is being typed.
 */
export function useVariationOptions(form: FeatureFlagForm): Option[] {
  return useStore(
    form.store,
    (state) =>
      state.values.variations.map((variation, index) => ({
        value: variation.id,
        label: variation.name.trim() || `Variation ${index + 1}`,
      })),
    sameOptions,
  )
}
