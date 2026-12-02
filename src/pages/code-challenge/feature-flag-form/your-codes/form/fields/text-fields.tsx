import type { ComponentProps } from 'react'

import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { cn } from '#/lib/utils'

import { MAX_LOCAL_DATE_TIME } from '../../model/rollout-date'
import { useFieldContext } from '../form-context'
import { FieldShell } from './field-shell'
import type { FieldShellProps } from './field-shell'

interface TextFieldProps
  extends
    FieldShellProps,
    Pick<
      ComponentProps<'input'>,
      'placeholder' | 'inputMode' | 'maxLength' | 'list'
    > {
  /** Monospace, for identifiers and query values. */
  mono?: boolean
}

export function TextField({
  mono = false,
  placeholder,
  inputMode,
  maxLength,
  list,
  ...shell
}: TextFieldProps) {
  const field = useFieldContext<string>()

  return (
    <FieldShell {...shell}>
      {(control) => (
        <Input
          {...control}
          name={field.name}
          value={field.state.value}
          onChange={(event) => field.handleChange(event.target.value)}
          onBlur={field.handleBlur}
          placeholder={placeholder}
          inputMode={inputMode}
          maxLength={maxLength}
          list={list}
          autoComplete="off"
          spellCheck={false}
          className={cn(mono && 'font-mono')}
        />
      )}
    </FieldShell>
  )
}

interface TextareaFieldProps
  extends
    FieldShellProps,
    Pick<ComponentProps<'textarea'>, 'placeholder' | 'rows' | 'maxLength'> {
  mono?: boolean
}

export function TextareaField({
  mono = false,
  placeholder,
  rows = 2,
  maxLength,
  ...shell
}: TextareaFieldProps) {
  const field = useFieldContext<string>()

  return (
    <FieldShell {...shell}>
      {(control) => (
        <Textarea
          {...control}
          name={field.name}
          value={field.state.value}
          onChange={(event) => field.handleChange(event.target.value)}
          onBlur={field.handleBlur}
          placeholder={placeholder}
          rows={rows}
          maxLength={maxLength}
          spellCheck={!mono}
          className={cn(mono && 'font-mono')}
        />
      )}
    </FieldShell>
  )
}

interface NumberFieldProps
  extends
    FieldShellProps,
    Pick<ComponentProps<'input'>, 'min' | 'max' | 'step' | 'placeholder'> {
  /** Unit shown inside the control, e.g. `%`. */
  suffix?: string
}

export function NumberField({
  suffix,
  min,
  max,
  step,
  placeholder,
  ...shell
}: NumberFieldProps) {
  // `undefined` happens for optional numbers, such as the rollout share of a
  // variation that was added after the rollout was set up.
  const field = useFieldContext<number | undefined>()
  const value = field.state.value
  const hasNumber = typeof value === 'number' && !Number.isNaN(value)

  return (
    <FieldShell {...shell}>
      {(control) => (
        <div className="relative">
          <Input
            {...control}
            type="number"
            name={field.name}
            // An emptied input is stored as NaN, which the schema rejects with
            // a clear message instead of silently becoming 0.
            value={hasNumber ? value : ''}
            onChange={(event) =>
              field.handleChange(
                event.target.value === ''
                  ? Number.NaN
                  : event.target.valueAsNumber,
              )
            }
            onBlur={field.handleBlur}
            min={min}
            max={max}
            step={step}
            placeholder={placeholder}
            className={cn('tabular-nums', suffix && 'pr-7')}
          />
          {suffix ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground"
            >
              {suffix}
            </span>
          ) : null}
        </div>
      )}
    </FieldShell>
  )
}

/** A whole percentage from 0 to 100, in the compact width every row uses. */
export function PercentageField(shell: FieldShellProps) {
  return (
    <NumberField
      suffix="%"
      min={0}
      max={100}
      step={1}
      className="w-28"
      {...shell}
    />
  )
}

/** A local date and time, stored as the control's own `YYYY-MM-DDTHH:mm`. */
export function DateTimeField(shell: FieldShellProps) {
  const field = useFieldContext<string>()

  return (
    <FieldShell {...shell}>
      {(control) => (
        <Input
          {...control}
          type="datetime-local"
          name={field.name}
          value={field.state.value}
          onChange={(event) => field.handleChange(event.target.value)}
          onBlur={field.handleBlur}
          max={MAX_LOCAL_DATE_TIME}
          className="tabular-nums"
        />
      )}
    </FieldShell>
  )
}
