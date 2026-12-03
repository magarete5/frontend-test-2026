import { createContext, useContext, useMemo, useReducer } from 'react'
import type { Dispatch, ReactNode } from 'react'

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
 *
 * Three contexts, so a consumer re-renders only for what it reads: typing a
 * role name changes the roles, not what the active role may do, so the flag
 * editor does not re-render for it.
 */

export interface AccessState {
  roles: readonly Role[]
  activeRoleId: string
}

export type AccessAction =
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

export function reduceAccess(
  state: AccessState,
  action: AccessAction,
): AccessState {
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
      if (state.activeRoleId !== action.roleId) return { ...state, roles }
      // Removing the role in use hands the editor to one that may still
      // manage roles, so the person is not locked out by their own click.
      const manager = roles.find((role) => hasPermission(role, 'manage-roles'))
      return { roles, activeRoleId: (manager ?? roles[0]).id }
    }
    case 'set-permission': {
      const { roleId, permission, allowed } = action
      const role = state.roles.find(({ id }) => id === roleId)
      if (!role || role.permissions.includes(permission) === allowed) {
        return state
      }
      if (
        !allowed &&
        permission === 'manage-roles' &&
        isLastManager(state.roles, roleId)
      ) {
        return state
      }
      return updateRole(state, roleId, () => ({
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

interface RolesValue extends AccessState {
  activeRole: Role | undefined
  /** Problems with the role names, by role id. */
  problems: Record<string, string>
  dispatch: Dispatch<AccessAction>
}

/**
 * Without a provider every permission is granted and the default roles are
 * listed, so a component works on its own, e.g. in a test that is not about
 * access.
 */
const RolesContext = createContext<RolesValue>({
  ...INITIAL_STATE,
  activeRole: DEFAULT_ROLES[0],
  problems: {},
  dispatch: () => undefined,
})
const PermissionsContext = createContext<readonly PermissionId[]>(
  DEFAULT_ROLES[0].permissions,
)
const RoleNamesContext = createContext<readonly string[]>(
  DEFAULT_ROLES.map((role) => role.name),
)

export function AccessProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduceAccess, INITIAL_STATE)
  const activeRole = state.roles.find((role) => role.id === state.activeRoleId)
  const problems = useMemo(() => findRoleProblems(state.roles), [state.roles])

  const roles = useMemo(
    () => ({ ...state, activeRole, problems, dispatch }),
    [state, activeRole, problems],
  )

  const permissions = useStableList(activeRole?.permissions ?? [])
  const roleNames = useStableList(
    state.roles
      .filter((role) => !(role.id in problems))
      .map((role) => role.name.trim()),
  )

  return (
    <RolesContext.Provider value={roles}>
      <PermissionsContext.Provider value={permissions}>
        <RoleNamesContext.Provider value={roleNames}>
          {children}
        </RoleNamesContext.Provider>
      </PermissionsContext.Provider>
    </RolesContext.Provider>
  )
}

/** The roles and their editing, for the roles panel. */
export function useRoles(): RolesValue {
  return useContext(RolesContext)
}

/** Whether the role in use may do something. */
export function useCan(permission: PermissionId): boolean {
  return useContext(PermissionsContext).includes(permission)
}

/** Names of the valid roles, for the targeting rules to offer. */
export function useRoleNames(): readonly string[] {
  return useContext(RoleNamesContext)
}

/**
 * The same array for as long as its items stay the same, so whatever
 * subscribes to it re-renders when the content changes, not when a new
 * array with equal items is built. Items must not contain `|`.
 */
function useStableList<T extends string>(items: readonly T[]): T[] {
  const key = items.join('|')
  return useMemo(() => (key === '' ? [] : (key.split('|') as T[])), [key])
}
