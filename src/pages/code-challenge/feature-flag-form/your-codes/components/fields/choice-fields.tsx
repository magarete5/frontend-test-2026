import { Label } from '#/components/ui/label'
import { NativeSelect } from '#/components/ui/native-select'
import { Switch } from '#/components/ui/switch'
import { cn } from '#/lib/utils'

import { fieldDomId } from '../../form/field-feedback'
import { useFieldContext } from '../../form/form-context'
import { FieldShell } from './field-shell'
import type { FieldShellProps } from './field-shell'

export interface Option {
  value: string
  label: string
}

interface SelectFieldProps extends FieldShellProps {
  options: readonly Option[]
  /** Shown when the current value matches none of the options. */
  placeholder?: string
}

export function SelectField({
  options,
  placeholder = 'Select…',
  ...shell
}: SelectFieldProps) {
  const field = useFieldContext<string>()
  const value = field.state.value
  const isKnown = options.some((option) => option.value === value)

  return (
    <FieldShell {...shell}>
      {(control) => (
        <NativeSelect
          {...control}
          name={field.name}
          value={value}
          onChange={(event) => field.handleChange(event.target.value)}
          onBlur={field.handleBlur}
          className={cn(!isKnown && 'text-muted-foreground')}
        >
          {isKnown ? null : (
            <option value={value} disabled>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      )}
    </FieldShell>
  )
}

interface SwitchFieldProps {
  label: string
  description?: string
}

export function SwitchField({ label, description }: SwitchFieldProps) {
  const field = useFieldContext<boolean>()
  const id = fieldDomId(field.name)
  const descriptionId = `${id}-message`

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        {description ? (
          <p id={descriptionId} className="text-xs text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      <Switch
        id={id}
        name={field.name}
        checked={field.state.value}
        onCheckedChange={field.handleChange}
        onBlur={field.handleBlur}
        aria-describedby={description ? descriptionId : undefined}
      />
    </div>
  )
}

interface SegmentedFieldProps {
  /** Accessible name of the group; the segments are self-describing. */
  label: string
  options: readonly Option[]
}

/** A compact either/or choice, used for the AND / OR combinator. */
export function SegmentedField({ label, options }: SegmentedFieldProps) {
  const field = useFieldContext<string>()

  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex shrink-0 rounded-lg border border-input p-0.5"
    >
      {options.map((option) => {
        const selected = option.value === field.state.value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => field.handleChange(option.value)}
            className={cn(
              'h-6 rounded-md px-2 text-xs font-semibold tracking-wide uppercase transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              selected
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

interface ToggleFieldProps {
  /** Accessible name; `text` is what is printed on the button. */
  label: string
  text: string
}

/** A pressable chip for a boolean, used for the group's NOT modifier. */
export function ToggleField({ label, text }: ToggleFieldProps) {
  const field = useFieldContext<boolean>()
  const pressed = field.state.value

  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      onClick={() => field.handleChange(!pressed)}
      className={cn(
        'h-7 shrink-0 rounded-lg border px-2 text-xs font-semibold tracking-wide uppercase transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        pressed
          ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
          : 'border-input text-muted-foreground hover:text-foreground',
      )}
    >
      {text}
    </button>
  )
}
