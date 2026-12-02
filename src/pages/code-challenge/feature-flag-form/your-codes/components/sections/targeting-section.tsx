import { memo, useId, useMemo } from 'react'
import { DndContext, closestCenter } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useStore } from '@tanstack/react-form'
import { Plus } from 'lucide-react'

import { Button } from '#/components/ui/button'

import { moveArrayItem } from '../../form/array-actions'
import { focusAddedField } from '../../form/field-feedback'
import { createTargetingRule } from '../../model/defaults'
import {
  SortableItem,
  createAnnouncements,
  useSortableSensors,
} from '../dnd/sortable'
import { SectionCard } from '../layout/section-card'
import type { FlagSectionProps } from './flag-section-props'
import { TargetingRuleCard } from './targeting-rule-card'

const ANNOUNCEMENTS = createAnnouncements('rule')

function TargetingSectionComponent({ form, flagIndex }: FlagSectionProps) {
  const rulesName = `flags[${flagIndex}].targeting` as const

  // Joined ids compare by value: the list re-renders when rules are added,
  // removed or reordered, never while a rule is being edited.
  const ruleIdsKey = useStore(form.store, (state) =>
    (state.values.flags.at(flagIndex)?.targeting ?? [])
      .map((rule) => rule.id)
      .join('|'),
  )
  const ruleIds = useMemo(
    () => (ruleIdsKey === '' ? [] : ruleIdsKey.split('|')),
    [ruleIdsKey],
  )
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
                    index={index}
                  />
                </SortableItem>
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
      {/* Below the list, like the other "Add" buttons: the new rule appears
          right above it. */}
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-add=""
        onClick={addRule}
      >
        <Plus aria-hidden="true" />
        Add rule
      </Button>
    </SectionCard>
  )
}

export const TargetingSection = memo(TargetingSectionComponent)
