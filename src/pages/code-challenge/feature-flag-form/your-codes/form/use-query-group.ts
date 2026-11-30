import { useMemo } from 'react'
import { useStore } from '@tanstack/react-form'

import type { Combinator } from '../model/operators'
import { childrenSignature, parseChildrenSignature } from '../model/query-tree'
import type { ChildReference } from '../model/query-tree'
import { getQueryGroup } from './query-paths'
import type { QueryNodePath } from './query-paths'
import type { FeatureFlagForm } from './use-feature-flag-form'

interface GroupSnapshot {
  id: string
  combinator: Combinator
  signature: string
}

function sameSnapshot(a: GroupSnapshot, b: GroupSnapshot): boolean {
  return (
    a.id === b.id &&
    a.combinator === b.combinator &&
    a.signature === b.signature
  )
}

export interface QueryGroupStructure {
  id: string
  combinator: Combinator
  children: ChildReference[]
}

/**
 * Subscribes a group to its own structure only.
 *
 * `form.Field mode="array"` re-renders on length changes, which misses a
 * reorder. Subscribing to the children themselves would re-render the group
 * on every keystroke in any descendant. The signature sits in between: it
 * changes when children are added, removed, reordered or moved across
 * groups, and at no other time.
 */
export function useQueryGroup(
  form: FeatureFlagForm,
  path: QueryNodePath,
): QueryGroupStructure {
  const { id, combinator, signature } = useStore(
    form.store,
    (state): GroupSnapshot => {
      const group = getQueryGroup(state.values, path)
      return {
        id: group?.id ?? '',
        combinator: group?.combinator ?? 'and',
        signature: childrenSignature(group?.children ?? []),
      }
    },
    sameSnapshot,
  )

  const children = useMemo(() => parseChildrenSignature(signature), [signature])
  return { id, combinator, children }
}
