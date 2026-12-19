import { Checkbox, Label, Select } from 'radix-ui';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

export type FieldType = 'text' | 'email' | 'password' | 'number' | 'tel' | 'date' | 'textarea' | 'select' | 'checkbox';

export interface FieldOption {
    value: string;
    label: string;
}

export interface FieldProps {
    name: string;
    label: string;
    type?: FieldType;
    value: string | boolean;
    onChange: (value: string | boolean) => void;
    required?: boolean;
    placeholder?: string;
    help?: string;
    error?: string;
    options?: readonly FieldOption[];
    disabled?: boolean;
    className?: string;
}

/**
 * The one control skin — native input, native textarea and the Radix select
 * trigger all wear it, which is what stops a `<select>` from looking like a
 * different family of control to the `<input>` beside it.
 */
export const fieldControlVariants = cva(
    [
        'w-full rounded-md border bg-card px-2.5 py-1.5 text-sm text-foreground',
        'placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60',
    ],
    {
        variants: {
            invalid: {
                true: 'border-destructive',
                false: 'border-border',
            },
        },
        defaultVariants: {
            invalid: false,
        },
    }
);

/** The Radix checkbox box. Same radius and border language as the controls. */
export const fieldCheckboxVariants = cva(
    [
        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border bg-card',
        'transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground',
    ],
    {
        variants: {
            invalid: {
                true: 'border-destructive',
                false: 'border-border',
            },
        },
        defaultVariants: {
            invalid: false,
        },
    }
);

/**
 * One form control for every input type.
 *
 * Label, control, help text and error message always sit in the same order
 * with the same spacing, and the error is wired to the control through
 * `aria-describedby` + `aria-invalid` — so accessibility is a property of the
 * component, not something each generated form has to remember.
 *
 * Radix earns its place three times here: `Label` for the label/control
 * association, `Select` for a keyboard- and screen-reader-correct listbox that
 * a native `<select>` cannot be styled into, and `Checkbox` for a box we can
 * actually paint. Text, email, password, number, tel, date and textarea stay
 * native — the platform control is already the right one.
 *
 * Radix does not set `aria-invalid` or `aria-describedby` for us, so those are
 * still wired by hand on every branch, exactly as before.
 */
/**
 * Sentinel for "no selection" inside Radix Select, which reserves the empty
 * string for itself. Never leaves this module: onValueChange maps it back to
 * '' so `FieldProps.onChange` still only ever emits real values or ''.
 */
const SELECT_EMPTY_VALUE = '__field_empty__';

const SELECT_ITEM_CLASS = cn(
    'relative flex cursor-default select-none items-center rounded-md',
    'py-1.5 pl-2 pr-8 text-sm outline-none',
    'data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground',
    'data-[disabled]:pointer-events-none data-[disabled]:opacity-50'
);

export function Field({
    name, label, type = 'text', value, onChange, required = false,
    placeholder, help, error, options, disabled, className,
}: Readonly<FieldProps>) {
    const describedBy = [error ? `${name}-error` : null, help ? `${name}-help` : null]
        .filter(Boolean)
        .join(' ') || undefined;

    const invalid = Boolean(error);
    const controlClass = fieldControlVariants({ invalid });

    const requiredMark = required ? <span className="ml-0.5 text-destructive">*</span> : null;

    if (type === 'checkbox') {
        return (
            <div className={cn('flex items-start gap-2', className)}>
                <Checkbox.Root
                    id={name}
                    name={name}
                    checked={Boolean(value)}
                    disabled={disabled}
                    aria-describedby={describedBy}
                    aria-invalid={invalid ? true : undefined}
                    onCheckedChange={(checked) => onChange(checked === true)}
                    className={fieldCheckboxVariants({ invalid })}
                >
                    <Checkbox.Indicator className="flex items-center justify-center">
                        <Icon name="Check" size={11} />
                    </Checkbox.Indicator>
                </Checkbox.Root>
                <div className="min-w-0">
                    <Label.Root htmlFor={name} className="text-sm text-foreground">
                        {label}
                        {requiredMark}
                    </Label.Root>
                    {help && (
                        <p id={`${name}-help`} className="text-xs text-muted-foreground">{help}</p>
                    )}
                    {error && (
                        <p id={`${name}-error`} role="alert" className="text-xs text-destructive">
                            {error}
                        </p>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className={cn('flex flex-col gap-1.5', className)}>
            <Label.Root htmlFor={name} className="text-sm font-medium text-foreground">
                {label}
                {requiredMark}
            </Label.Root>

            {type === 'textarea' && (
                <textarea
                    id={name} name={name} rows={4} disabled={disabled}
                    value={String(value)} placeholder={placeholder}
                    aria-describedby={describedBy} aria-invalid={invalid ? true : undefined}
                    onChange={(e) => onChange(e.target.value)}
                    className={cn(controlClass, 'resize-y')}
                />
            )}

            {type === 'select' && (
                <Select.Root
                    name={name}
                    // Radix treats undefined as "nothing selected" and shows the
                    // placeholder. Passing '' would throw: it reserves the empty
                    // string for its own internal reset.
                    value={value === '' ? undefined : String(value)}
                    disabled={disabled}
                    onValueChange={(next) => onChange(next === SELECT_EMPTY_VALUE ? '' : next)}
                >
                    <Select.Trigger
                        id={name}
                        aria-describedby={describedBy}
                        aria-invalid={invalid ? true : undefined}
                        className={cn(
                            controlClass,
                            'flex items-center justify-between gap-2 text-left',
                            'data-[placeholder]:text-muted-foreground'
                        )}
                    >
                        <Select.Value placeholder={placeholder ?? '—'} />
                        <Select.Icon>
                            <Icon name="ChevronDown" size={14} className="opacity-60" />
                        </Select.Icon>
                    </Select.Trigger>
                    <Select.Portal>
                        <Select.Content
                            position="popper"
                            sideOffset={4}
                            className={cn(
                                'z-50 max-h-60 min-w-[var(--radix-select-trigger-width)] overflow-hidden',
                                'rounded-md border border-border bg-popover text-popover-foreground shadow-md',
                                'data-[state=open]:animate-in data-[state=closed]:animate-out',
                                'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0'
                            )}
                        >
                            <Select.Viewport className="p-1">
                                {/* An optional select must be clearable. Radix
                                    rejects value="", so a sentinel item stands
                                    in and is mapped back to '' in onValueChange. */}
                                {!required && (
                                    <Select.Item
                                        value={SELECT_EMPTY_VALUE}
                                        className={cn(SELECT_ITEM_CLASS, 'text-muted-foreground')}
                                    >
                                        <Select.ItemText>{placeholder ?? '—'}</Select.ItemText>
                                    </Select.Item>
                                )}
                                {options?.map((option) => (
                                    <Select.Item
                                        key={option.value}
                                        value={option.value}
                                        className={SELECT_ITEM_CLASS}
                                    >
                                        <Select.ItemText>{option.label}</Select.ItemText>
                                        <Select.ItemIndicator className="absolute right-2 flex items-center">
                                            <Icon name="Check" size={14} />
                                        </Select.ItemIndicator>
                                    </Select.Item>
                                ))}
                            </Select.Viewport>
                        </Select.Content>
                    </Select.Portal>
                </Select.Root>
            )}

            {type !== 'textarea' && type !== 'select' && (
                <input
                    id={name} name={name} type={type} disabled={disabled}
                    value={String(value)} placeholder={placeholder}
                    aria-describedby={describedBy} aria-invalid={invalid ? true : undefined}
                    onChange={(e) => onChange(e.target.value)}
                    className={controlClass}
                />
            )}

            {help && <p id={`${name}-help`} className="text-xs text-muted-foreground">{help}</p>}
            {error && (
                <p id={`${name}-error`} className="text-xs text-destructive" role="alert">{error}</p>
            )}
        </div>
    );
}
