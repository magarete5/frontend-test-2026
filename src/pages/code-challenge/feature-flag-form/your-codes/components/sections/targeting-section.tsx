import { memo, useId, useMemo } from 'react'
import { DndContext, closestCenter } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useStore } from '@tanstack/react-form'
import { Plus } from 'lucide-react'

import { Button } from '#/components/ui/button'

import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { createTargetingRule } from '../../model/defaults'
import { SortableItem, useSortableSensors } from '../dnd/sortable'
import { SectionCard } from '../layout/section-card'
import { TargetingRuleCard } from './targeting-rule-card'

function TargetingSectionComponent({ form }: { form: FeatureFlagForm }) {
  // Joined ids compare by value: the list re-renders when rules are added,
  // removed or reordered, never while a rule is being edited.
  const ruleIdsKey = useStore(form.store, (state) =>
    state.values.targeting.map((rule) => rule.id).join('|'),
  )
  const ruleIds = useMemo(
    () => (ruleIdsKey === '' ? [] : ruleIdsKey.split('|')),
    [ruleIdsKey],
  )
  const sensors = useSortableSensors()
  const dndId = useId()

  function addRule() {
    const firstVariation = form.getFieldValue('variations').at(0)
    form.pushFieldValue(
      'targeting',
      createTargetingRule(firstVariation?.id ?? ''),
    )
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = ruleIds.indexOf(String(active.id))
    const to = ruleIds.indexOf(String(over.id))
    // `moveFieldValues` moves the rule's field state (touched, errors) along
    // with its value.
    if (from !== -1 && to !== -1) form.moveFieldValues('targeting', from, to)
  }

  return (
    <SectionCard
      title="Targeting rules"
      description="Checked from top to bottom. The first rule a user matches decides what they get."
      action={
        <Button type="button" variant="outline" size="sm" onClick={addRule}>
          <Plus aria-hidden="true" />
          Add rule
        </Button>
      }
    >
      {ruleIds.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No targeting rules. Every user gets the default variation.
        </p>
      ) : (
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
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
                  <TargetingRuleCard key={index} form={form} index={index} />
                </SortableItem>
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </SectionCard>
  )
}

export const TargetingSection = memo(TargetingSectionComponent)
