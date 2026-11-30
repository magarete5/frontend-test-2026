import { memo } from 'react'
import { X } from 'lucide-react'

import { Button } from '#/components/ui/button'

import { queryPaths } from '../../form/query-paths'
import type { QueryNodePath } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import {
  OPERATOR_OPTIONS,
  getOperandKind,
  isOperatorId,
} from '../../model/operators'
import { DragHandle } from '../dnd/sortable'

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
    <div className="flex min-w-0 flex-1 items-start gap-1.5 rounded-lg border border-border bg-background p-1.5">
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
              placeholder="Attribute, e.g. group"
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

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Remove condition"
        title="Remove condition"
        onClick={() =>
          void form.removeFieldValue(queryPaths.children(parentPath), index)
        }
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  )
}

export const QueryConditionRow = memo(QueryConditionRowComponent)
