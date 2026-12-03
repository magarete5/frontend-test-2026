import { useStore } from '@tanstack/react-form'
import { Plus } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { useAccess } from '../../form/access'
import { removeArrayItem } from '../../form/array-actions'
import { focusAddedField } from '../../form/field-feedback'
import { FOCUS_RING } from '../../form/fields/focus-ring'
import { getInvalidFlagIndexes } from '../../form/form-issues'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { createFlag } from '../../model/defaults'
import { RemoveButton } from '../layout/remove-button'

interface FlagTab {
  id: string
  name: string
}

function sameTabs(a: FlagTab[], b: FlagTab[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (tab, index) => tab.id === b[index].id && tab.name === b[index].name,
    )
  )
}

interface FlagTabsProps {
  form: FeatureFlagForm
  activeIndex: number
  onSelect: (flagIndex: number) => void
}

/**
 * Switches between the flags of the file and adds or removes them. Only the
 * selected flag is rendered below; a dot marks flags that still have
 * problems.
 */
const NO_PERMISSION = 'Your role may not add or remove flags'

export function FlagTabs({ form, activeIndex, onSelect }: FlagTabsProps) {
  const mayManageFlags = useAccess().can('manage-flags')
  const tabs = useStore(
    form.store,
    (state) =>
      state.values.flags.map((flag) => ({
        id: flag.id,
        name: flag.name.trim(),
      })),
    sameTabs,
  )
  // A comma separated list compares by value, unlike a fresh array.
  const invalidKey = useStore(form.store, (state) =>
    getInvalidFlagIndexes(state.errorMap.onChange).join(','),
  )
  const invalidIndexes = new Set(
    invalidKey.split(',').filter(Boolean).map(Number),
  )

  function addFlag() {
    form.pushFieldValue('flags', createFlag(tabs.map((tab) => tab.name)))
    onSelect(tabs.length)
    focusAddedField(`flags[${tabs.length}].name`)
  }

  function removeActiveFlag() {
    const name = tabs.at(activeIndex)?.name || 'this flag'
    if (!window.confirm(`Remove "${name}" and all of its rules?`)) return

    removeArrayItem(form, 'flags', activeIndex)
    onSelect(Math.min(activeIndex, tabs.length - 2))
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2 text-card-foreground shadow-xs">
      <span className="px-2 text-sm font-medium text-muted-foreground">
        Flags
      </span>

      <div role="group" aria-label="Flags" className="flex flex-wrap gap-1">
        {tabs.map((tab, index) => {
          const selected = index === activeIndex
          const invalid = invalidIndexes.has(index)
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(index)}
              className={cn(
                'flex h-8 max-w-56 items-center gap-1.5 rounded-lg px-3 font-mono text-sm transition-colors',
                FOCUS_RING,
                selected
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <span className="truncate">{tab.name || 'untitled flag'}</span>
              {invalid ? (
                <span
                  className={cn(
                    'size-2 shrink-0 rounded-full bg-destructive',
                    // On the filled tab the dot needs an edge to stand out.
                    selected && 'ring-1 ring-primary-foreground',
                  )}
                >
                  <span className="sr-only">has problems</span>
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      <div className="ml-auto flex items-center gap-1">
        <span
          title={mayManageFlags ? undefined : NO_PERMISSION}
          className={cn(!mayManageFlags && 'cursor-not-allowed')}
        >
          <Button
            type="button"
            variant="outline"
            disabled={!mayManageFlags}
            onClick={addFlag}
          >
            <Plus aria-hidden="true" />
            Add flag
          </Button>
        </span>
        <RemoveButton
          label="Remove this flag"
          disabledReason={
            !mayManageFlags
              ? NO_PERMISSION
              : tabs.length < 2
                ? 'The file needs at least one flag'
                : undefined
          }
          onClick={removeActiveFlag}
        />
      </div>
    </div>
  )
}
