import { z } from 'zod'

/**
 * Roles and what they may do in the editor.
 *
 * A role has two uses. It decides what the person using the editor may
 * change, and its name is what a targeting rule matches on, e.g.
 * `role == 'admin'`. Roles are not part of the flag file: GO Feature Flag has
 * no such setting, so the output stays exactly what the assignment expects.
 */

export const PERMISSIONS = [
  {
    id: 'edit-flags',
    label: 'Edit flags',
    description: 'Change names, variations, rules and metadata',
  },
  {
    id: 'manage-flags',
    label: 'Add and remove flags',
    description: 'Add or remove flags and reset the editor',
  },
  {
    id: 'export',
    label: 'Export',
    description: 'Copy and download the flag file',
  },
  {
    id: 'manage-roles',
    label: 'Manage roles',
    description: 'Add, rename and remove roles and change what they may do',
  },
] as const

export type PermissionId = (typeof PERMISSIONS)[number]['id']

export interface Role {
  id: string
  name: string
  permissions: readonly PermissionId[]
}

const ALL_PERMISSIONS = PERMISSIONS.map((permission) => permission.id)

/** Fixed ids, so the server render and the client hydration agree. */
export const DEFAULT_ROLES: readonly Role[] = [
  { id: 'role_admin', name: 'admin', permissions: ALL_PERMISSIONS },
  { id: 'role_editor', name: 'editor', permissions: ['edit-flags', 'export'] },
  { id: 'role_viewer', name: 'viewer', permissions: ['export'] },
]

export function hasPermission(
  role: Role | undefined,
  permission: PermissionId,
): boolean {
  return role?.permissions.includes(permission) ?? false
}

/**
 * A role name is also a value in a query, so it is kept to what can be
 * written there without quotes getting in the way.
 */
const roleNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a role name, e.g. support')
  .regex(
    /^[a-z][a-z0-9_-]*$/,
    'Start with a lowercase letter and use only lowercase letters, digits, - and _',
  )

/** Every role, with names that are valid and unique. */
export const rolesSchema = z
  .array(
    z.object({
      id: z.string(),
      name: roleNameSchema,
      permissions: z.array(z.enum(PERMISSIONS.map(({ id }) => id))),
    }),
  )
  .superRefine((roles, ctx) => {
    const names = roles.map((role) => role.name)
    names.forEach((name, index) => {
      if (names.indexOf(name) !== index) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'name'],
          message: `"${name}" is used more than once. Role names must be unique.`,
        })
      }
    })
  })

/** Problems with the roles, by role id: the first one of each role. */
export function findRoleProblems(
  roles: readonly Role[],
): Record<string, string> {
  const result = rolesSchema.safeParse(roles)
  if (result.success) return {}

  const problems: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const role = roles[Number(issue.path[0])]
    problems[role.id] ??= issue.message
  }
  return problems
}

/**
 * Whether a permission of a role may be switched off or the role removed.
 * At least one role has to keep "Manage roles", or nobody could ever change
 * the roles again.
 */
export function isLastManager(roles: readonly Role[], roleId: string): boolean {
  const managers = roles.filter((role) => hasPermission(role, 'manage-roles'))
  return managers.length === 1 && managers[0].id === roleId
}
