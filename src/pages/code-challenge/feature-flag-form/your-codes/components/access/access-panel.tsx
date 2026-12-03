import { useId, useRef } from 'react'

import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { NativeSelect } from '#/components/ui/native-select'
import { cn } from '#/lib/utils'

import { useAccess } from '../../form/access'
import { PERMISSIONS, isLastManager } from '../../model/access'
import type { Role } from '../../model/access'
import { AddButton } from '../layout/add-button'
import { RemoveButton } from '../layout/remove-button'
import { SectionCard } from '../layout/section-card'

/**
 * Roles, what each may do, and which one the editor is used as. Switching
 * the role shows the limits at work: the rest of the editor follows it.
 */
export function AccessPanel() {
  const { roles, activeRole, activeRoleId, problems, can, dispatch } =
    useAccess()
  const actAsId = useId()
  const nextRoleNumber = useRef(1)
  const mayManage = can('manage-roles')

  function addRole() {
    const number = nextRoleNumber.current++
    dispatch({
      type: 'add-role',
      role: { id: `role_new_${number}`, name: '', permissions: [] },
    })
  }

  const allowed = PERMISSIONS.filter((permission) =>
    activeRole?.permissions.includes(permission.id),
  ).map((permission) => permission.label.toLowerCase())

  return (
    <SectionCard
      title="Roles and permissions"
      description="What each role may do in this editor. A role name can also be targeted by a rule, e.g. role == 'admin'."
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={actAsId}>Use the editor as</Label>
          <NativeSelect
            id={actAsId}
            value={activeRoleId}
            onChange={(event) =>
              dispatch({ type: 'act-as', roleId: event.target.value })
            }
          >
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name.trim() || 'unnamed role'}
              </option>
            ))}
          </NativeSelect>
        </div>
        <p role="status" className="pb-1.5 text-sm text-muted-foreground">
          {allowed.length === 0
            ? 'This role cannot change anything.'
            : `This role may: ${allowed.join(', ')}.`}
        </p>
      </div>

      {/* Everything below needs "Manage roles"; a disabled fieldset turns off
          every control in it at once. */}
      <fieldset disabled={!mayManage} className="min-w-0 space-y-3">
        <legend className="sr-only">Roles</legend>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pb-2 font-medium">
                  Role
                </th>
                {PERMISSIONS.map((permission) => (
                  <th
                    key={permission.id}
                    scope="col"
                    title={permission.description}
                    className="px-2 pb-2 text-center font-medium"
                  >
                    {permission.label}
                  </th>
                ))}
                <th scope="col" className="pb-2">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {roles.map((role) => (
                <RoleRow
                  key={role.id}
                  role={role}
                  problem={problems[role.id]}
                  keepsManageRoles={isLastManager(roles, role.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
        <AddButton onClick={addRole}>Add role</AddButton>
      </fieldset>
      {mayManage ? null : (
        <p className="text-xs text-muted-foreground">
          Only a role that may manage roles can change them.
        </p>
      )}
    </SectionCard>
  )
}

interface RoleRowProps {
  role: Role
  problem: string | undefined
  /** The last role that may manage roles keeps that permission. */
  keepsManageRoles: boolean
}

function RoleRow({ role, problem, keepsManageRoles }: RoleRowProps) {
  const { dispatch } = useAccess()
  const nameId = useId()
  const label = role.name.trim() || 'unnamed role'

  return (
    <tr className="align-top">
      <td className="py-1 pr-2">
        <label htmlFor={nameId} className="sr-only">
          Name of role {label}
        </label>
        <Input
          id={nameId}
          value={role.name}
          placeholder="Role name, e.g. support"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${nameId}-message` : undefined}
          onChange={(event) =>
            dispatch({
              type: 'rename-role',
              roleId: role.id,
              name: event.target.value,
            })
          }
          className="font-mono"
        />
        {problem ? (
          <p id={`${nameId}-message`} className="mt-1 text-xs text-destructive">
            {problem}
          </p>
        ) : null}
      </td>
      {PERMISSIONS.map((permission) => {
        const allowed = role.permissions.includes(permission.id)
        const locked =
          allowed && permission.id === 'manage-roles' && keepsManageRoles
        return (
          <td key={permission.id} className="px-2 py-1 text-center">
            <input
              type="checkbox"
              checked={allowed}
              disabled={locked}
              aria-label={`${label} may ${permission.label.toLowerCase()}`}
              title={
                locked
                  ? 'At least one role must be able to manage roles'
                  : permission.description
              }
              onChange={(event) =>
                dispatch({
                  type: 'set-permission',
                  roleId: role.id,
                  permission: permission.id,
                  allowed: event.target.checked,
                })
              }
              className={cn(
                'mt-2 size-4 accent-primary',
                !locked && 'cursor-pointer disabled:cursor-not-allowed',
              )}
            />
          </td>
        )
      })}
      <td className="py-1 pl-2">
        <RemoveButton
          label={`Remove role ${label}`}
          disabledReason={
            keepsManageRoles
              ? 'At least one role must be able to manage roles'
              : undefined
          }
          onClick={() => dispatch({ type: 'remove-role', roleId: role.id })}
        />
      </td>
    </tr>
  )
}
