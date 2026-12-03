import { createContext, useContext, useMemo, useReducer } from 'react'
import type { ReactNode } from 'react'

import {
  DEFAULT_ROLES,
  findRoleProblems,
  hasPermission,
  isLastManager,
} from '../model/access'
import type { PermissionId, Role } from '../model/access'

/**
 * Who is using the editor and what that role may do.
 *
 * The roles live next to the flag form, not in it: they are not part of the
 * flag file, and the form's validation stays about flags only.
 */

interface AccessState {
  roles: readonly Role[]
  activeRoleId: string
}

type AccessAction =
  | { type: 'act-as'; roleId: string }
  | { type: 'add-role'; role: Role }
  | { type: 'rename-role'; roleId: string; name: string }
  | { type: 'remove-role'; roleId: string }
  | {
      type: 'set-permission'
      roleId: string
      permission: PermissionId
      allowed: boolean
    }

function updateRole(
  state: AccessState,
  roleId: string,
  update: (role: Role) => Role,
): AccessState {
  return {
    ...state,
    roles: state.roles.map((role) =>
      role.id === roleId ? update(role) : role,
    ),
  }
}

function reduce(state: AccessState, action: AccessAction): AccessState {
  switch (action.type) {
    case 'act-as':
      return { ...state, activeRoleId: action.roleId }
    case 'add-role':
      return { ...state, roles: [...state.roles, action.role] }
    case 'rename-role':
      return updateRole(state, action.roleId, (role) => ({
        ...role,
        name: action.name,
      }))
    case 'remove-role': {
      if (isLastManager(state.roles, action.roleId)) return state
      const roles = state.roles.filter((role) => role.id !== action.roleId)
      const activeRoleId =
        state.activeRoleId === action.roleId ? roles[0].id : state.activeRoleId
      return { roles, activeRoleId }
    }
    case 'set-permission': {
      const { roleId, permission, allowed } = action
      if (
        !allowed &&
        permission === 'manage-roles' &&
        isLastManager(state.roles, roleId)
      ) {
        return state
      }
      return updateRole(state, roleId, (role) => ({
        ...role,
        permissions: allowed
          ? [...role.permissions, permission]
          : role.permissions.filter((id) => id !== permission),
      }))
    }
  }
}

const INITIAL_STATE: AccessState = {
  roles: DEFAULT_ROLES,
  activeRoleId: DEFAULT_ROLES[0].id,
}

interface Access extends AccessState {
  activeRole: Role | undefined
  /** Problems with the role names, by role id. */
  problems: Record<string, string>
  /** Names of the roles that are valid, for the targeting rules to offer. */
  roleNames: readonly string[]
  can: (permission: PermissionId) => boolean
  dispatch: (action: AccessAction) => void
}

function describe(state: AccessState, dispatch: Access['dispatch']): Access {
  const activeRole = state.roles.find((role) => role.id === state.activeRoleId)
  const problems = findRoleProblems(state.roles)
  return {
    ...state,
    activeRole,
    problems,
    roleNames: state.roles
      .filter((role) => !(role.id in problems))
      .map((role) => role.name.trim()),
    can: (permission) => hasPermission(activeRole, permission),
    dispatch,
  }
}

/**
 * Without a provider every permission is granted, so a component works on
 * its own, e.g. in a test that is not about access.
 */
const AccessContext = createContext<Access>(
  describe(INITIAL_STATE, () => undefined),
)

export function AccessProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, INITIAL_STATE)
  // A new value only when the roles change, so a consumer does not re-render
  // while a flag is being edited.
  const access = useMemo(() => describe(state, dispatch), [state])
  return (
    <AccessContext.Provider value={access}>{children}</AccessContext.Provider>
  )
}

export function useAccess(): Access {
  return useContext(AccessContext)
}
