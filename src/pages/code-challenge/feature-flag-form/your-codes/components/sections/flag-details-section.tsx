import { memo, useRef } from 'react'

import { MAX_DESCRIPTION_LENGTH } from '../../model/schema'
import type { FlagType } from '../../model/types'
import { coerceVariationValue } from '../../model/variation-value'
import { SectionCard } from '../layout/building-blocks'
import type { FlagSectionProps } from './flag-section-props'

const FLAG_TYPE_OPTIONS: { value: FlagType; label: string }[] = [
  { value: 'boolean', label: 'Boolean' },
  { value: 'string', label: 'String' },
  { value: 'number', label: 'Number' },
  { value: 'json', label: 'JSON' },
]

function FlagDetailsSectionComponent({ form, flagIndex }: FlagSectionProps) {
  const flagName = `flags[${flagIndex}]` as const

  // What each variation held under each flag type, so trying another type and
  // coming back restores the values instead of replacing them with defaults.
  const valuesByType = useRef(new Map<string, string>())
  const previousType = useRef<FlagType | null>(null)
  previousType.current ??= form.getFieldValue(`${flagName}.type`)

  function convertVariations(type: FlagType) {
    const from = previousType.current
    previousType.current = type

    form.setFieldValue(`${flagName}.variations`, (variations) =>
      variations.map((variation, index) => {
        if (from) {
          valuesByType.current.set(`${from}:${variation.id}`, variation.value)
        }
        const remembered = valuesByType.current.get(`${type}:${variation.id}`)
        return {
          ...variation,
          value:
            remembered ?? coerceVariationValue(type, variation.value, index),
        }
      }),
    )
  }

  return (
    <SectionCard
      title="Flag details"
      description="How the flag is identified and whether it is live."
    >
      {/* Narrow: the name on a line of its own, type and version share the
          next. Wide: all three on one line. */}
      <div className="grid grid-cols-2 gap-4 @lg:grid-cols-[minmax(0,1fr)_9rem_9rem]">
        <form.AppField name={`${flagName}.name`}>
          {(field) => (
            <field.TextField
              label="Flag name"
              placeholder="my-new-feature"
              description="The key your code uses to evaluate this flag."
              className="col-span-2 @lg:col-span-1"
              mono
            />
          )}
        </form.AppField>

        <form.AppField
          name={`${flagName}.type`}
          listeners={{
            // Variation values are typed text, so a new flag type may make
            // them invalid. Each one becomes what it was under that type
            // before, or else what still fits, or else a default.
            onChange: ({ value }) => convertVariations(value),
          }}
        >
          {(field) => (
            <field.SelectField label="Flag type" options={FLAG_TYPE_OPTIONS} />
          )}
        </form.AppField>

        <form.AppField name={`${flagName}.version`}>
          {(field) => (
            <field.TextField label="Version" placeholder="e.g. 1.0.0" mono />
          )}
        </form.AppField>
      </div>

      <form.AppField name={`${flagName}.description`}>
        {(field) => (
          <field.TextareaField
            label="Description"
            placeholder="What does this flag control?"
            description={`Optional, up to ${MAX_DESCRIPTION_LENGTH} characters. Written to metadata.description.`}
          />
        )}
      </form.AppField>

      <form.AppField name={`${flagName}.enabled`}>
        {(field) => (
          <field.SwitchField
            label="Enabled"
            description="When off, no rule is evaluated and your code gets the default value it passed to the SDK. Off is written as disable: true."
          />
        )}
      </form.AppField>

      <form.AppField name={`${flagName}.trackEvents`}>
        {(field) => (
          <field.SwitchField
            label="Track events"
            description="Collect usage data for this flag. Off is written as trackEvents: false."
          />
        )}
      </form.AppField>
    </SectionCard>
  )
}

export const FlagDetailsSection = memo(FlagDetailsSectionComponent)
