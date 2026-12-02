import { memo } from 'react'

import { cn } from '#/lib/utils'

import { removeRow } from '../../form/array-actions'
import { focusAddedField } from '../../form/field-feedback'
import { createMetadataEntry } from '../../model/defaults'
import { AddButton } from '../layout/add-button'
import { ColumnHeaders, TWO_COLUMN_GRID } from '../layout/column-headers'
import { RemoveButton } from '../layout/remove-button'
import { SectionCard } from '../layout/section-card'
import type { FlagSectionProps } from './flag-section-props'

function MetadataSectionComponent({ form, flagIndex }: FlagSectionProps) {
  const metadataName = `flags[${flagIndex}].metadata` as const

  return (
    <SectionCard
      title="Metadata"
      description="Extra key/value pairs stored with the flag, such as an owner or a ticket. They are written next to the description above."
    >
      <form.Field name={metadataName} mode="array">
        {(field) => {
          const entries = field.state.value
          return (
            <>
              {entries.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No metadata yet.
                </p>
              ) : (
                <>
                  <ColumnHeaders first="Key" second="Value" />
                  <ul className="space-y-2">
                    {entries.map((entry, index) => {
                      const entryName = `${metadataName}[${index}]` as const
                      const position = index + 1
                      return (
                        <li key={entry.id} className="flex items-start gap-2">
                          <div
                            className={cn(
                              'grid min-w-0 flex-1 gap-2',
                              TWO_COLUMN_GRID,
                            )}
                          >
                            <form.AppField name={`${entryName}.key`}>
                              {(keyField) => (
                                <keyField.TextField
                                  label={`Metadata ${position} key`}
                                  hideLabel
                                  placeholder="Key, e.g. owner"
                                  mono
                                />
                              )}
                            </form.AppField>
                            <form.AppField name={`${entryName}.value`}>
                              {(valueField) => (
                                <valueField.TextField
                                  label={`Metadata ${position} value`}
                                  hideLabel
                                  placeholder="Value"
                                />
                              )}
                            </form.AppField>
                          </div>
                          <RemoveButton
                            label={`Remove metadata ${position}`}
                            title="Remove metadata"
                            onClick={(event) =>
                              removeRow(
                                form,
                                metadataName,
                                index,
                                event.currentTarget,
                              )
                            }
                          />
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
              <AddButton
                data-add=""
                onClick={() => {
                  field.pushValue(createMetadataEntry())
                  focusAddedField(`${metadataName}[${entries.length}].key`)
                }}
              >
                Add metadata
              </AddButton>
            </>
          )
        }}
      </form.Field>
    </SectionCard>
  )
}

export const MetadataSection = memo(MetadataSectionComponent)
