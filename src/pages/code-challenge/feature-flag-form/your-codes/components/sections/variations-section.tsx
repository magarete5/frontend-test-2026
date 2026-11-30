import { memo } from 'react'
import { useStore } from '@tanstack/react-form'
import { Plus, Trash2 } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { createVariation } from '../../model/defaults'
import { SectionCard } from '../layout/section-card'
import { VARIATION_COLORS } from './variation-colors'

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
]

function VariationsSectionComponent({ form }: { form: FeatureFlagForm }) {
  return (
    <SectionCard
      title="Variations"
      description="The values this flag can return. Rules pick one of them."
    >
      {/* Array mode: this subtree re-renders when a variation is added or
          removed, not while one is being edited. */}
      <form.Field name="variations" mode="array">
        {(field) => {
          const variations = field.state.value
          return (
            <>
              <ul className="space-y-3">
                {variations.map((variation, index) => (
                  <VariationRow
                    key={variation.id}
                    form={form}
                    index={index}
                    removable={variations.length > 1}
                  />
                ))}
              </ul>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  field.pushValue(
                    createVariation(
                      form.getFieldValue('type'),
                      variations.length,
                      variations.map((variation) => variation.name),
                    ),
                  )
                }
              >
                <Plus aria-hidden="true" />
                Add variation
              </Button>
            </>
          )
        }}
      </form.Field>
    </SectionCard>
  )
}

export const VariationsSection = memo(VariationsSectionComponent)

interface VariationRowProps {
  form: FeatureFlagForm
  index: number
  removable: boolean
}

function VariationRowComponent({ form, index, removable }: VariationRowProps) {
  const position = index + 1

  return (
    <li className="flex items-start gap-2">
      <span
        aria-hidden="true"
        className={cn(
          'mt-2.5 size-3 shrink-0 rounded-full',
          VARIATION_COLORS[index % VARIATION_COLORS.length],
        )}
      />
      <div className="grid min-w-0 flex-1 gap-2 @lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <form.AppField name={`variations[${index}].name`}>
          {(field) => (
            <field.TextField
              label={`Variation ${position} name`}
              hideLabel
              placeholder="Name, e.g. on"
              mono
            />
          )}
        </form.AppField>
        <VariationValueField form={form} index={index} />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={!removable}
        aria-label={`Remove variation ${position}`}
        title={
          removable ? 'Remove variation' : 'A flag needs at least one variation'
        }
        onClick={() => void form.removeFieldValue('variations', index)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </li>
  )
}

const VariationRow = memo(VariationRowComponent)

/** The control for a variation value follows the flag's value type. */
function VariationValueField({
  form,
  index,
}: {
  form: FeatureFlagForm
  index: number
}) {
  const type = useStore(form.store, (state) => state.values.type)
  const label = `Variation ${index + 1} value`

  return (
    <form.AppField name={`variations[${index}].value`}>
      {(field) => {
        switch (type) {
          case 'boolean':
            return (
              <field.SelectField
                label={label}
                hideLabel
                options={BOOLEAN_OPTIONS}
                placeholder="Choose true or false"
              />
            )
          case 'string':
            return (
              <field.TextField
                label={label}
                hideLabel
                placeholder="Text value"
              />
            )
          case 'number':
            return (
              <field.TextField
                label={label}
                hideLabel
                placeholder="Number, e.g. 42"
                inputMode="decimal"
                mono
              />
            )
          case 'json':
            return (
              <field.TextareaField
                label={label}
                hideLabel
                placeholder='JSON, e.g. {"limit": 10}'
                rows={3}
                mono
              />
            )
        }
      }}
    </form.AppField>
  )
}
