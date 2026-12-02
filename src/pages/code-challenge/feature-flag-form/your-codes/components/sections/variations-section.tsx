import { memo } from 'react'
import { useStore } from '@tanstack/react-form'
import { Plus } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { removeArrayItem } from '../../form/array-actions'
import {
  focusAddedField,
  keepFocusAfterRemoval,
} from '../../form/field-feedback'
import { createVariation } from '../../model/defaults'
import { ColumnHeaders, TWO_COLUMN_GRID } from '../layout/column-headers'
import { RemoveButton } from '../layout/remove-button'
import { SectionCard } from '../layout/section-card'
import type { FlagSectionProps } from './flag-section-props'
import { VariationDot } from './variation-dot'

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
]

function VariationsSectionComponent({ form, flagIndex }: FlagSectionProps) {
  return (
    <SectionCard
      title="Variations"
      description="The values this flag can return. Rules pick one of them."
    >
      {/* Array mode: this subtree re-renders when a variation is added or
          removed, not while one is being edited. */}
      <form.Field name={`flags[${flagIndex}].variations`} mode="array">
        {(field) => {
          const variations = field.state.value
          return (
            <>
              <ColumnHeaders first="Name" second="Value" indent />
              <ul className="space-y-2">
                {variations.map((variation, index) => (
                  <VariationRow
                    key={variation.id}
                    form={form}
                    flagIndex={flagIndex}
                    index={index}
                    removable={variations.length > 1}
                  />
                ))}
              </ul>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-add=""
                onClick={() => {
                  // Read at click time: this subtree only re-renders when the
                  // list grows or shrinks, so `variations` above can hold
                  // names from before a rename.
                  const current = form.getFieldValue(
                    `flags[${flagIndex}].variations`,
                  )
                  field.pushValue(
                    createVariation(
                      form.getFieldValue(`flags[${flagIndex}].type`),
                      current.length,
                      current.map((variation) => variation.name.trim()),
                    ),
                  )
                  focusAddedField(
                    `flags[${flagIndex}].variations[${current.length}].name`,
                  )
                }}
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
  const position = index + 1

  return (
    <li className="flex items-start gap-2">
      <VariationDot index={index} />
      <div className={cn('grid min-w-0 flex-1 gap-2', TWO_COLUMN_GRID)}>
        <form.AppField name={`flags[${flagIndex}].variations[${index}].name`}>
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
        onClick={(event) => {
          keepFocusAfterRemoval(event.currentTarget)
          removeArrayItem(form, `flags[${flagIndex}].variations`, index)
        }}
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
