import { memo } from 'react'
import { useStore } from '@tanstack/react-form'

import { useRoleNames } from '../../form/access'
import { removeRow } from '../../form/array-actions'
import { queryPaths } from '../../form/query-paths'
import type { QueryNodePath } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import {
  OPERATOR_OPTIONS,
  getOperandKind,
  isOperatorId,
} from '../../model/operators'
import { DragHandle } from '../dnd/sortable'
import { RemoveButton } from '../layout/building-blocks'
import {
  ATTRIBUTE_SUGGESTIONS_ID,
  ROLE_ATTRIBUTE,
  ROLE_SUGGESTIONS_ID,
} from './attribute-suggestions'

interface QueryConditionRowProps {
  form: FeatureFlagForm
  path: QueryNodePath
  parentPath: QueryNodePath
  /** Position among the parent's children. */
  index: number
}

/** A single `<attribute> <operator> <value>` condition. */
function QueryConditionRowComponent({
  form,
  path,
  parentPath,
  index,
}: QueryConditionRowProps) {
  return (
    <div
      // Every row has an "Attribute", an "Operator" and a remove button;
      // the group name tells a screen reader user which row they are in.
      role="group"
      aria-label={`Condition ${index + 1}`}
      className="flex min-w-0 flex-1 items-start gap-1.5 rounded-lg border border-border bg-background p-1.5"
    >
      <DragHandle label="Reorder condition" />

      {/* Flex with wrapping: the row adapts to its own width, which shrinks
          with every nesting level, and the attribute takes the free space
          when the operator needs no value. */}
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
        <form.AppField name={queryPaths.property(path, 'field')}>
          {(field) => (
            <field.TextField
              label="Attribute"
              hideLabel
              placeholder="Attribute, e.g. group or role"
              list={ATTRIBUTE_SUGGESTIONS_ID}
              className="min-w-28 flex-1"
              mono
            />
          )}
        </form.AppField>

        {/* The operator decides whether a value is needed at all, so the
            value field is rendered from inside the operator field. */}
        <form.AppField name={queryPaths.property(path, 'operator')}>
          {(field) => {
            // Inside the tree the form type is opaque, so the value is narrowed
            // at runtime instead of asserted.
            const operator = field.state.value
            const operand = isOperatorId(operator)
              ? getOperandKind(operator)
              : 'single'
            return (
              <>
                <field.SelectField
                  label="Operator"
                  hideLabel
                  options={OPERATOR_OPTIONS}
                  className="w-36"
                />
                {operand === 'none' ? null : (
                  <ConditionValue
                    form={form}
                    path={path}
                    isList={operand === 'list'}
                  />
                )}
              </>
            )
          }}
        </form.AppField>
      </div>

      <RemoveButton
        label="Remove condition"
        onClick={(event) =>
          removeRow(
            form,
            queryPaths.children(parentPath),
            index,
            event.currentTarget,
          )
        }
      />
    </div>
  )
}

export const QueryConditionRow = memo(QueryConditionRowComponent)

interface ConditionValueProps {
  form: FeatureFlagForm
  path: QueryNodePath
  isList: boolean
}

/**
 * The value of a condition. When the attribute is `role` it offers the role
 * names defined in the editor. It subscribes to that yes/no answer only, so
 * typing an attribute re-renders it when the answer flips, not per key.
 */
function ConditionValue({ form, path, isList }: ConditionValueProps) {
  const attributeName = queryPaths.property(path, 'field')
  const isRole = useStore(form.store, () => {
    // Inside the tree the form type is opaque, so the value is narrowed.
    const attribute: unknown = form.getFieldValue(attributeName)
    return typeof attribute === 'string' && attribute.trim() === ROLE_ATTRIBUTE
  })
  const valueName = queryPaths.property(path, 'value')
  const roleNames = useRoleNames()
  // Selects the notice, not the value: typing re-renders this component only
  // when the notice changes.
  const unknownRoleNotice = useStore(form.store, () => {
    const value: unknown = form.getFieldValue(valueName)
    if (!isRole || typeof value !== 'string') return undefined
    const unknown = (isList ? value.split(',') : [value])
      .map((name) => name.trim())
      .filter((name) => name !== '' && !roleNames.includes(name))
    return unknown.length === 0
      ? undefined
      : `No role named ${unknown.join(', ')} yet.`
  })

  return (
    <form.AppField name={valueName}>
      {(field) => (
        <field.TextField
          label="Value"
          hideLabel
          description={unknownRoleNotice}
          placeholder={
            isRole
              ? 'Role, e.g. admin'
              : isList
                ? 'Values, e.g. beta, internal'
                : 'Value, e.g. beta'
          }
          list={isRole ? ROLE_SUGGESTIONS_ID : undefined}
          className="min-w-28 flex-1"
          mono
        />
      )}
    </form.AppField>
  )
}
