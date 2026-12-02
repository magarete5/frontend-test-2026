import { memo, useId } from 'react'
import { DndContext, closestCenter } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'

import { moveArrayItem } from '../../form/array-actions'
import { focusAddedField } from '../../form/field-feedback'
import { useRuleIds } from '../../form/use-flag-lists'
import { createTargetingRule } from '../../model/defaults'
import {
  SortableItem,
  createAnnouncements,
  useSortableSensors,
} from '../dnd/sortable'
import { AddButton } from '../layout/add-button'
import { SectionCard } from '../layout/section-card'
import type { FlagSectionProps } from './flag-section-props'
import { TargetingRuleCard } from './targeting-rule-card'

const ANNOUNCEMENTS = createAnnouncements('rule')

function TargetingSectionComponent({ form, flagIndex }: FlagSectionProps) {
  const rulesName = `flags[${flagIndex}].targeting` as const
  const ruleIds = useRuleIds(form, flagIndex)
  const sensors = useSortableSensors()
  const dndId = useId()

  function addRule() {
    const variations = form.getFieldValue(`flags[${flagIndex}].variations`)
    const rules = form.getFieldValue(rulesName)
    form.pushFieldValue(
      rulesName,
      createTargetingRule(
        variations.map((variation) => variation.id),
        rules.map((rule) => rule.name.trim()),
      ),
    )
    // A rule card is tall: without this the new one can open off screen.
    focusAddedField(`${rulesName}[${rules.length}].name`)
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = ruleIds.indexOf(String(active.id))
    const to = ruleIds.indexOf(String(over.id))
    if (from !== -1 && to !== -1) moveArrayItem(form, rulesName, from, to)
  }

  return (
    <SectionCard
      title="Targeting rules"
      description="Checked from top to bottom. The first rule a user matches decides what they get."
    >
      {ruleIds.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No targeting rules. Every user gets the default rule.
        </p>
      ) : (
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          accessibility={{ announcements: ANNOUNCEMENTS }}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={ruleIds}
            strategy={verticalListSortingStrategy}
          >
            <ol className="space-y-4">
              {ruleIds.map((id, index) => (
                <SortableItem key={id} id={id}>
                  {/* Keyed by position as well: a rule that moves gets fresh
                      fields bound to its new path. */}
                  <TargetingRuleCard
                    key={index}
                    form={form}
                    flagIndex={flagIndex}
                    ruleIndex={index}
                  />
                </SortableItem>
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
      {/* Below the list, like the other "Add" buttons: the new rule appears
          right above it. */}
      <AddButton data-add="" onClick={addRule}>
        Add rule
      </AddButton>
    </SectionCard>
  )
}

export const TargetingSection = memo(TargetingSectionComponent)
