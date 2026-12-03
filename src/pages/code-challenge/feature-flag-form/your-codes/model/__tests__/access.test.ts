import { describe, expect, it } from 'vitest'

import {
  DEFAULT_ROLES,
  findRoleProblems,
  hasPermission,
  isLastManager,
} from '../access'
import { reduceAccess } from '../../form/access'
import type { Role } from '../access'

function role(id: string, name: string, permissions: Role['permissions'] = []) {
  return { id, name, permissions }
}

describe('default roles', () => {
  it('give admin everything, editor editing and viewer only export', () => {
    const [admin, editor, viewer] = DEFAULT_ROLES

    expect(hasPermission(admin, 'manage-roles')).toBe(true)
    expect(hasPermission(admin, 'manage-flags')).toBe(true)
    expect(hasPermission(editor, 'edit-flags')).toBe(true)
    expect(hasPermission(editor, 'manage-flags')).toBe(false)
    expect(hasPermission(viewer, 'edit-flags')).toBe(false)
    expect(hasPermission(viewer, 'export')).toBe(true)
  })

  it('are valid', () => {
    expect(findRoleProblems(DEFAULT_ROLES)).toEqual({})
  })
})

describe('hasPermission', () => {
  it('grants nothing without a role', () => {
    expect(hasPermission(undefined, 'export')).toBe(false)
  })
})

describe('findRoleProblems', () => {
  it('asks for a name', () => {
    expect(findRoleProblems([role('a', '  ')])).toEqual({
      a: 'Enter a role name, e.g. support',
    })
  })

  it('keeps names usable as a query value', () => {
    for (const name of ['Admin', '1st', 'team lead', 'qa.lead']) {
      expect(findRoleProblems([role('a', name)])).toHaveProperty('a')
    }
    for (const name of ['admin', 'qa-lead', 'tier_2']) {
      expect(findRoleProblems([role('a', name)])).toEqual({})
    }
  })

  it('reports a duplicate on the second use only', () => {
    const problems = findRoleProblems([
      role('a', 'support'),
      role('b', 'support '),
    ])

    expect(problems).toEqual({
      b: '"support" is used more than once. Role names must be unique.',
    })
  })
})

describe('isLastManager', () => {
  it('is true only for the one role left that may manage roles', () => {
    const roles = [
      role('a', 'admin', ['manage-roles']),
      role('b', 'viewer', ['export']),
    ]

    expect(isLastManager(roles, 'a')).toBe(true)
    expect(isLastManager(roles, 'b')).toBe(false)
    expect(
      isLastManager([...roles, role('c', 'owner', ['manage-roles'])], 'a'),
    ).toBe(false)
  })
})

describe('reduceAccess', () => {
  const state = { roles: DEFAULT_ROLES, activeRoleId: 'role_admin' }

  it('does not add a permission twice', () => {
    const next = reduceAccess(state, {
      type: 'set-permission',
      roleId: 'role_viewer',
      permission: 'export',
      allowed: true,
    })
    expect(next).toBe(state)
  })

  it('keeps the last role that may manage roles', () => {
    expect(
      reduceAccess(state, { type: 'remove-role', roleId: 'role_admin' }),
    ).toBe(state)
  })
})
