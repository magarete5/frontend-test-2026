import { useId, useRef } from 'react'

import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { NativeSelect } from '#/components/ui/native-select'
import { cn } from '#/lib/utils'

import { useCan, useRoles } from '../../form/access'
import { PERMISSIONS, isLastManager } from '../../model/access'
import type { Role } from '../../model/access'
import { AddButton, RemoveButton, SectionCard } from '../layout/building-blocks'

/**
 * Roles, what each may do, and which one the editor is used as. Switching
 * the role shows the limits at work: the rest of the editor follows it.
 */
export function AccessPanel() {
  const { roles, activeRole, activeRoleId, problems, dispatch } = useRoles()
  const actAsId = useId()
  const lockNoteId = useId()
  const nextRoleNumber = useRef(1)
  const mayManage = useCan('manage-roles')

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
      description="What each role may do in this editor. Switching role only previews its access here; a real system checks it on the server as well. A role name can also be targeted by a rule, e.g. role == 'admin'."
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={actAsId}>Preview the editor as</Label>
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
          {allowed.length === PERMISSIONS.length
            ? ''
            : ' Everything else is read only.'}
        </p>
      </div>

      {mayManage ? null : (
        <p id={lockNoteId} className="text-sm text-muted-foreground">
          Only a role that may manage roles can change them.
        </p>
      )}
      {/* Everything in it needs "Manage roles"; a disabled fieldset turns off
          every control at once. */}
      <fieldset
        disabled={!mayManage}
        aria-describedby={mayManage ? undefined : lockNoteId}
        className="min-w-0 space-y-3"
      >
        <legend className="sr-only">Roles</legend>
        {/* A table where there is room for one; on a narrow column every
            role becomes a card with a labelled checkbox per permission. */}
        <table className="block w-full text-sm @lg:table">
          <thead className="hidden @lg:table-header-group">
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
          <tbody className="block space-y-3 @lg:table-row-group @lg:space-y-0">
            {roles.map((role, index) => (
              <RoleRow
                key={role.id}
                role={role}
                position={index + 1}
                problem={problems[role.id]}
                keepsManageRoles={isLastManager(roles, role.id)}
              />
            ))}
          </tbody>
        </table>
        <AddButton onClick={addRole}>Add role</AddButton>
      </fieldset>
    </SectionCard>
  )
}

interface RoleRowProps {
  role: Role
  /** Tells apart the rows of roles that have no name yet. */
  position: number
  problem: string | undefined
  /** The last role that may manage roles keeps that permission. */
  keepsManageRoles: boolean
}

function RoleRow({ role, position, problem, keepsManageRoles }: RoleRowProps) {
  const { dispatch } = useRoles()
  const nameId = useId()
  const label = role.name.trim() || `unnamed role ${position}`

  return (
    <tr className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 rounded-lg border border-border p-2 align-top @lg:table-row @lg:border-0 @lg:p-0">
      <td className="col-start-1 row-start-1 block py-1 @lg:table-cell @lg:pr-2">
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
          <td
            key={permission.id}
            className="col-span-2 block py-0.5 @lg:table-cell @lg:px-2 @lg:py-1 @lg:text-center"
          >
            <label className="inline-flex items-center gap-2">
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
                  'size-4 accent-primary @lg:mt-2',
                  !locked && 'cursor-pointer disabled:cursor-not-allowed',
                )}
              />
              {/* The column heading says it on a wide screen. */}
              <span aria-hidden="true" className="@lg:hidden">
                {permission.label}
              </span>
            </label>
          </td>
        )
      })}
      <td className="col-start-2 row-start-1 block py-1 @lg:table-cell @lg:pl-2">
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
