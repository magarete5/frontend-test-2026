import { useMemo } from 'react'
import { useStore } from '@tanstack/react-form'

import type { EditorFormValues } from '../model/types'
import type { Option } from './fields/choice-fields'
import type { FeatureFlagForm } from './use-feature-flag-form'

/**
 * A flag's variations and rules, for the places that offer or list them.
 * Each hook returns a value that compares by content, so a subscriber
 * re-renders when what it shows changes and not while a value is being typed.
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

function variationsOf(values: EditorFormValues, flagIndex: number) {
  return values.flags.at(flagIndex)?.variations ?? []
}

/**
 * The ids of one of a flag's lists, in order. Joined ids compare by value:
 * the array changes when items are added, removed or reordered, never while
 * one is being edited.
 */
function useIds(
  form: FeatureFlagForm,
  select: (values: EditorFormValues) => readonly { id: string }[],
): string[] {
  const key = useStore(form.store, (state) =>
    select(state.values)
      .map((item) => item.id)
      .join('|'),
  )
  return useMemo(() => (key === '' ? [] : key.split('|')), [key])
}

/** Variations as select options: changes on add, remove, reorder and rename. */
export function useVariationOptions(
  form: FeatureFlagForm,
  flagIndex: number,
): Option[] {
  return useStore(
    form.store,
    (state) =>
      variationsOf(state.values, flagIndex).map((variation, index) => ({
        value: variation.id,
        label: labelOf(variation.name, index),
      })),
    sameOptions,
  )
}

export function useVariationIds(
  form: FeatureFlagForm,
  flagIndex: number,
): string[] {
  return useIds(form, (values) => variationsOf(values, flagIndex))
}

export function useRuleIds(form: FeatureFlagForm, flagIndex: number): string[] {
  return useIds(form, (values) => values.flags.at(flagIndex)?.targeting ?? [])
}

/** The display name of one variation. */
export function useVariationLabel(
  form: FeatureFlagForm,
  flagIndex: number,
  variationId: string,
): string {
  return useStore(form.store, (state) => {
    const variations = variationsOf(state.values, flagIndex)
    const index = variations.findIndex(
      (variation) => variation.id === variationId,
    )
    return index === -1 ? '' : labelOf(variations[index].name, index)
  })
}
