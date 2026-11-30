import type { ComponentProps } from 'react'

import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { cn } from '#/lib/utils'

import { useFieldContext } from '../../form/form-context'
import { FieldShell } from './field-shell'
import type { FieldShellProps } from './field-shell'

interface TextFieldProps
  extends
    FieldShellProps,
    Pick<ComponentProps<'input'>, 'placeholder' | 'inputMode' | 'maxLength'> {
  /** Monospace, for identifiers and query values. */
  mono?: boolean
}

export function TextField({
  mono = false,
  placeholder,
  inputMode,
  maxLength,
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
    Pick<ComponentProps<'input'>, 'min' | 'max' | 'step'> {
  /** Unit shown inside the control, e.g. `%`. */
  suffix?: string
}

export function NumberField({
  suffix,
  min,
  max,
  step,
  ...shell
}: NumberFieldProps) {
  const field = useFieldContext<number>()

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
            value={Number.isNaN(field.state.value) ? '' : field.state.value}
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
