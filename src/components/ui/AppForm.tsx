import React from 'react';
import { cn } from '@/lib/utils';
import { Button } from './Button';
import { Field, type FieldOption, type FieldType } from './Field';
import { Surface } from './Surface';

export interface FormFieldSpec {
    name: string;
    label: string;
    type?: FieldType;
    required?: boolean;
    placeholder?: string;
    help?: string;
    options?: readonly FieldOption[];
    /** Simple built-in validators, applied in order. */
    pattern?: string;
    minLength?: number;
    /** Initial value. Defaults to '' (or false for a checkbox). */
    defaultValue?: string | boolean;
}

export interface AppFormProps {
    title?: string;
    description?: string;
    fields: readonly FormFieldSpec[];
    submitLabel?: string;
    /** Two columns on wide viewports. Single column is the default. */
    columns?: 1 | 2;
    busy?: boolean;
    /** Top-level error, e.g. a rejected API response. */
    submitError?: string;
    /** Shown after a successful submit. */
    successMessage?: string;
    onSubmit: (values: Record<string, string | boolean>) => void | Promise<void>;
    className?: string;
}

function initialValues(fields: readonly FormFieldSpec[]): Record<string, string | boolean> {
    return Object.fromEntries(
        fields.map((f) => [f.name, f.defaultValue ?? (f.type === 'checkbox' ? false : '')])
    );
}

/** Returns a map of field name -> error message. Empty when the form is valid. */
export function validate(
    fields: readonly FormFieldSpec[],
    values: Record<string, string | boolean>
): Record<string, string> {
    const errors: Record<string, string> = {};
    for (const field of fields) {
        const value = values[field.name];

        if (field.required) {
            const empty = field.type === 'checkbox' ? value !== true : String(value ?? '').trim() === '';
            if (empty) {
                errors[field.name] = `${field.label} is required`;
                continue;
            }
        }

        if (typeof value !== 'string' || value === '') continue;

        if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            errors[field.name] = `Enter a valid email address`;
        } else if (field.minLength !== undefined && value.length < field.minLength) {
            errors[field.name] = `${field.label} must be at least ${field.minLength} characters`;
        } else if (field.pattern && !new RegExp(field.pattern).test(value)) {
            errors[field.name] = `${field.label} is not in the expected format`;
        }
    }
    return errors;
}

/**
 * The form.
 *
 * Validation runs on submit and again on change once a field has errored —
 * the standard "don't nag until they've tried" behaviour, implemented once so
 * every generated form behaves the same. The submit button stays disabled
 * while required fields are empty, which is the behaviour the demo shows.
 *
 * No Radix at this level: the `<form>` element is the primitive. The Radix
 * parts live one layer down, inside Field.
 */
export function AppForm({
    title, description, fields, submitLabel = 'Submit', columns = 1,
    busy = false, submitError, successMessage, onSubmit, className,
}: Readonly<AppFormProps>) {
    const [values, setValues] = React.useState(() => initialValues(fields));
    const [errors, setErrors] = React.useState<Record<string, string>>({});
    const [submitted, setSubmitted] = React.useState(false);

    const setValue = (name: string, value: string | boolean) => {
        const next = { ...values, [name]: value };
        setValues(next);
        if (submitted || errors[name]) setErrors(validate(fields, next));
    };

    const requiredComplete = fields
        .filter((f) => f.required)
        .every((f) => (f.type === 'checkbox' ? values[f.name] === true : String(values[f.name] ?? '').trim() !== ''));

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setSubmitted(true);
        const nextErrors = validate(fields, values);
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;
        await onSubmit(values);
    };

    return (
        <Surface tone="raised" className={cn('p-5', className)}>
            <form onSubmit={handleSubmit} noValidate data-testid="app-form">
                {title && <h2 className="text-base font-semibold text-foreground">{title}</h2>}
                {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}

                <div
                    className={cn(
                        'mt-4 grid gap-4',
                        columns === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                    )}
                >
                    {fields.map((field) => (
                        <Field
                            key={field.name}
                            name={field.name}
                            label={field.label}
                            type={field.type}
                            required={field.required}
                            placeholder={field.placeholder}
                            help={field.help}
                            options={field.options}
                            error={errors[field.name]}
                            value={values[field.name]}
                            disabled={busy}
                            onChange={(value) => setValue(field.name, value)}
                        />
                    ))}
                </div>

                {submitError && (
                    <p
                        role="alert"
                        className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
                    >
                        {submitError}
                    </p>
                )}
                {successMessage && (
                    <p
                        role="status"
                        className="mt-4 rounded-md bg-success/10 px-3 py-2 text-sm text-success"
                    >
                        {successMessage}
                    </p>
                )}

                <div className="mt-5 flex items-center gap-2 border-t border-border pt-4">
                    <Button
                        type="submit"
                        variant="primary"
                        label={submitLabel}
                        busy={busy}
                        disabled={!requiredComplete}
                    />
                </div>
            </form>
        </Surface>
    );
}
