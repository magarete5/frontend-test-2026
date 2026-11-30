import { memo } from 'react'

import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { MAX_DESCRIPTION_LENGTH } from '../../model/schema'
import type { FlagType } from '../../model/types'
import { coerceVariationValue } from '../../model/variation-value'
import { SectionCard } from '../layout/section-card'

const FLAG_TYPE_OPTIONS: { value: FlagType; label: string }[] = [
  { value: 'boolean', label: 'Boolean' },
  { value: 'string', label: 'String' },
  { value: 'number', label: 'Number' },
  { value: 'json', label: 'JSON' },
]

function FlagDetailsSectionComponent({ form }: { form: FeatureFlagForm }) {
  return (
    <SectionCard
      title="Flag details"
      description="How the flag is identified and whether it is live."
    >
      <div className="grid gap-4 @lg:grid-cols-[minmax(0,1fr)_10rem]">
        <form.AppField name="name">
          {(field) => (
            <field.TextField
              label="Flag name"
              placeholder="my-new-feature"
              description="The key your code uses to evaluate this flag."
              mono
            />
          )}
        </form.AppField>

        <form.AppField
          name="type"
          listeners={{
            // Variation values are typed text, so a new flag type may make
            // them invalid. Keep the ones that still fit and reset the rest.
            onChange: ({ value }) => {
              form.setFieldValue('variations', (variations) =>
                variations.map((variation, index) => ({
                  ...variation,
                  value: coerceVariationValue(value, variation.value, index),
                })),
              )
            },
          }}
        >
          {(field) => (
            <field.SelectField label="Value type" options={FLAG_TYPE_OPTIONS} />
          )}
        </form.AppField>
      </div>

      <form.AppField name="description">
        {(field) => (
          <field.TextareaField
            label="Description"
            placeholder="What does this flag control?"
            description={`Optional, up to ${MAX_DESCRIPTION_LENGTH} characters.`}
          />
        )}
      </form.AppField>

      <form.AppField name="enabled">
        {(field) => (
          <field.SwitchField
            label="Enabled"
            description="A disabled flag skips all rules and is written with disable: true."
          />
        )}
      </form.AppField>
    </SectionCard>
  )
}

export const FlagDetailsSection = memo(FlagDetailsSectionComponent)
