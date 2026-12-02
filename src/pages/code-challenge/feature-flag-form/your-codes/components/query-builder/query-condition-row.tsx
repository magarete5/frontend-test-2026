import { memo } from 'react'

import { removeArrayItem } from '../../form/array-actions'
import { keepFocusAfterRemoval } from '../../form/field-feedback'
import { queryPaths } from '../../form/query-paths'
import type { QueryNodePath } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import {
  OPERATOR_OPTIONS,
  getOperandKind,
  isOperatorId,
} from '../../model/operators'
import { DragHandle } from '../dnd/sortable'
import { RemoveButton } from '../layout/remove-button'
import { ATTRIBUTE_SUGGESTIONS_ID } from './attribute-suggestions'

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
                  <form.AppField name={queryPaths.property(path, 'value')}>
                    {(valueField) => (
                      <valueField.TextField
                        label="Value"
                        hideLabel
                        placeholder={
                          operand === 'list'
                            ? 'Values, e.g. beta, internal'
                            : 'Value, e.g. beta'
                        }
                        className="min-w-28 flex-1"
                        mono
                      />
                    )}
                  </form.AppField>
                )}
              </>
            )
          }}
        </form.AppField>
      </div>

      <RemoveButton
        label="Remove condition"
        onClick={(event) => {
          keepFocusAfterRemoval(event.currentTarget)
          removeArrayItem(form, queryPaths.children(parentPath), index)
        }}
      />
    </div>
  )
}

export const QueryConditionRow = memo(QueryConditionRowComponent)
