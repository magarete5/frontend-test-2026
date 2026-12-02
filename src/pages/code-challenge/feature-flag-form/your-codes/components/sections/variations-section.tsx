import { memo } from 'react'
import { useStore } from '@tanstack/react-form'

import { cn } from '#/lib/utils'

import { removeRow } from '../../form/array-actions'
import { focusAddedField } from '../../form/field-feedback'
import type { Option } from '../../form/fields/choice-fields'
import { createVariation } from '../../model/defaults'
import { AddButton } from '../layout/add-button'
import { ColumnHeaders, TWO_COLUMN_GRID } from '../layout/column-headers'
import { RemoveButton } from '../layout/remove-button'
import { SectionCard } from '../layout/section-card'
import type { FlagSectionProps } from './flag-section-props'
import { VariationDot } from './variation-dot'

const BOOLEAN_OPTIONS: Option[] = [
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
]

function VariationsSectionComponent({ form, flagIndex }: FlagSectionProps) {
  const variationsName = `flags[${flagIndex}].variations` as const

  function addVariation() {
    // Read at click time: the list below only re-renders when it grows or
    // shrinks, so what it rendered can hold names from before a rename.
    const variations = form.getFieldValue(variationsName)
    form.pushFieldValue(
      variationsName,
      createVariation(
        form.getFieldValue(`flags[${flagIndex}].type`),
        variations.length,
        variations.map((variation) => variation.name.trim()),
      ),
    )
    focusAddedField(`${variationsName}[${variations.length}].name`)
  }

  return (
    <SectionCard
      title="Variations"
      description="The values this flag can return. Rules pick one of them."
    >
      {/* Array mode: this subtree re-renders when a variation is added or
          removed, not while one is being edited. */}
      <form.Field name={variationsName} mode="array">
        {(field) => (
          <>
            <ColumnHeaders first="Name" second="Value" indent />
            <ul className="space-y-2">
              {field.state.value.map((variation, index) => (
                <VariationRow
                  key={variation.id}
                  form={form}
                  flagIndex={flagIndex}
                  index={index}
                  removable={field.state.value.length > 1}
                />
              ))}
            </ul>
          </>
        )}
      </form.Field>
      <AddButton data-add="" onClick={addVariation}>
        Add variation
      </AddButton>
    </SectionCard>
  )
}

export const VariationsSection = memo(VariationsSectionComponent)

interface VariationRowProps extends FlagSectionProps {
  index: number
  removable: boolean
}

function VariationRowComponent({
  form,
  flagIndex,
  index,
  removable,
}: VariationRowProps) {
  const variationsName = `flags[${flagIndex}].variations` as const
  const position = index + 1

  return (
    <li className="flex items-start gap-2">
      <VariationDot index={index} />
      <div className={cn('grid min-w-0 flex-1 gap-2', TWO_COLUMN_GRID)}>
        <form.AppField name={`${variationsName}[${index}].name`}>
          {(field) => (
            <field.TextField
              label={`Variation ${position} name`}
              hideLabel
              placeholder="Name, e.g. on"
              mono
            />
          )}
        </form.AppField>
        <VariationValueField form={form} flagIndex={flagIndex} index={index} />
      </div>
      <RemoveButton
        label={`Remove variation ${position}`}
        title="Remove variation"
        disabledReason={
          removable ? undefined : 'A flag needs at least one variation'
        }
        onClick={(event) =>
          removeRow(form, variationsName, index, event.currentTarget)
        }
      />
    </li>
  )
}

const VariationRow = memo(VariationRowComponent)

/** The control for a variation value follows the flag type. */
function VariationValueField({
  form,
  flagIndex,
  index,
}: FlagSectionProps & { index: number }) {
  const type = useStore(
    form.store,
    (state) => state.values.flags.at(flagIndex)?.type ?? 'boolean',
  )
  const label = `Variation ${index + 1} value`

  return (
    <form.AppField name={`flags[${flagIndex}].variations[${index}].value`}>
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
