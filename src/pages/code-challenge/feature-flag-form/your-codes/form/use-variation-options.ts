import { useMemo } from 'react'
import { useStore } from '@tanstack/react-form'

import type { Option } from './fields/choice-fields'
import type { FeatureFlagForm } from './use-feature-flag-form'

/**
 * A flag's variations, for the places that offer or list them. Each hook
 * returns a value that compares by content, so a subscriber re-renders when
 * what it shows changes and not while a variation value is being typed.
 */

function sameOptions(a: Option[], b: Option[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (option, index) =>
        option.value === b[index].value && option.label === b[index].label,
    )
  )
}

function labelOf(name: string, index: number): string {
  return name.trim() || `Variation ${index + 1}`
}

/** Variations as select options: changes on add, remove, reorder and rename. */
export function useVariationOptions(
  form: FeatureFlagForm,
  flagIndex: number,
): Option[] {
  return useStore(
    form.store,
    (state) =>
      (state.values.flags.at(flagIndex)?.variations ?? []).map(
        (variation, index) => ({
          value: variation.id,
          label: labelOf(variation.name, index),
        }),
      ),
    sameOptions,
  )
}

/** Variation ids in order: changes on add, remove and reorder, not on rename. */
export function useVariationIds(
  form: FeatureFlagForm,
  flagIndex: number,
): string[] {
  const key = useStore(form.store, (state) =>
    (state.values.flags.at(flagIndex)?.variations ?? [])
      .map((variation) => variation.id)
      .join('|'),
  )
  return useMemo(() => (key === '' ? [] : key.split('|')), [key])
}

/** The display name of one variation. */
export function useVariationLabel(
  form: FeatureFlagForm,
  flagIndex: number,
  variationId: string,
): string {
  return useStore(form.store, (state) => {
    const variations = state.values.flags.at(flagIndex)?.variations ?? []
    const index = variations.findIndex(
      (variation) => variation.id === variationId,
    )
    return index === -1 ? '' : labelOf(variations[index].name, index)
  })
}
