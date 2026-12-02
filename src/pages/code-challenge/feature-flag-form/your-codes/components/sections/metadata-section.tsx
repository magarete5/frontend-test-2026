import { memo } from 'react'
import { Plus } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { removeArrayItem } from '../../form/array-actions'
import {
  focusAddedField,
  keepFocusAfterRemoval,
} from '../../form/field-feedback'
import { createMetadataEntry } from '../../model/defaults'
import { ColumnHeaders, TWO_COLUMN_GRID } from '../layout/column-headers'
import { RemoveButton } from '../layout/remove-button'
import { SectionCard } from '../layout/section-card'
import type { FlagSectionProps } from './flag-section-props'

function MetadataSectionComponent({ form, flagIndex }: FlagSectionProps) {
  return (
    <SectionCard
      title="Metadata"
      description="Extra key/value pairs stored with the flag, such as an owner or a ticket. They are written next to the description above."
    >
      <form.Field name={`flags[${flagIndex}].metadata`} mode="array">
        {(field) => (
          <>
            {field.state.value.length === 0 ? (
              <p className="text-sm text-muted-foreground">No metadata yet.</p>
            ) : (
              <>
                <ColumnHeaders first="Key" second="Value" />
                <ul className="space-y-2">
                  {field.state.value.map((entry, index) => (
                    <li key={entry.id} className="flex items-start gap-2">
                      <div
                        className={cn(
                          'grid min-w-0 flex-1 gap-2',
                          TWO_COLUMN_GRID,
                        )}
                      >
                        <form.AppField
                          name={`flags[${flagIndex}].metadata[${index}].key`}
                        >
                          {(key) => (
                            <key.TextField
                              label={`Metadata ${index + 1} key`}
                              hideLabel
                              placeholder="Key, e.g. owner"
                              mono
                            />
                          )}
                        </form.AppField>
                        <form.AppField
                          name={`flags[${flagIndex}].metadata[${index}].value`}
                        >
                          {(value) => (
                            <value.TextField
                              label={`Metadata ${index + 1} value`}
                              hideLabel
                              placeholder="Value"
                            />
                          )}
                        </form.AppField>
                      </div>
                      <RemoveButton
                        label={`Remove metadata ${index + 1}`}
                        title="Remove metadata"
                        onClick={(event) => {
                          keepFocusAfterRemoval(event.currentTarget)
                          removeArrayItem(
                            form,
                            `flags[${flagIndex}].metadata`,
                            index,
                          )
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-add=""
              onClick={() => {
                const position = field.state.value.length
                field.pushValue(createMetadataEntry())
                focusAddedField(
                  `flags[${flagIndex}].metadata[${position}].key`,
                )
              }}
            >
              <Plus aria-hidden="true" />
              Add metadata
            </Button>
          </>
        )}
      </form.Field>
    </SectionCard>
  )
}

export const MetadataSection = memo(MetadataSectionComponent)
