import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppForm, validate, type FormFieldSpec } from './AppForm';

const SITE: FormFieldSpec = { name: 'siteName', label: 'Site name', type: 'text', required: true };
const EMAIL: FormFieldSpec = { name: 'email', label: 'Email', type: 'email', required: true };
const TERMS: FormFieldSpec = { name: 'terms', label: 'Accept terms', type: 'checkbox', required: true };

describe('validate', () => {
    it('returns no errors for a valid set of values', () => {
        expect(validate([SITE], { siteName: 'Cedar Ridge' })).toEqual({});
    });

    it('flags a missing required text value', () => {
        expect(validate([SITE], { siteName: '' })).toEqual({ siteName: 'Site name is required' });
    });

    it('treats whitespace as empty', () => {
        expect(validate([SITE], { siteName: '   ' })).toEqual({ siteName: 'Site name is required' });
    });

    it('treats a missing key as empty', () => {
        expect(validate([SITE], {})).toEqual({ siteName: 'Site name is required' });
    });

    it('ignores an empty optional field', () => {
        const optional: FormFieldSpec = { name: 'notes', label: 'Notes', type: 'text', minLength: 5 };
        expect(validate([optional], { notes: '' })).toEqual({});
    });

    it('rejects a malformed email and accepts a well-formed one', () => {
        expect(validate([EMAIL], { email: 'not-an-email' })).toEqual({
            email: 'Enter a valid email address',
        });
        expect(validate([EMAIL], { email: 'ops@example.com' })).toEqual({});
    });

    it('enforces minLength', () => {
        const field: FormFieldSpec = { name: 'code', label: 'Code', type: 'text', minLength: 4 };

        expect(validate([field], { code: 'abc' })).toEqual({
            code: 'Code must be at least 4 characters',
        });
        expect(validate([field], { code: 'abcd' })).toEqual({});
    });

    it('enforces a pattern', () => {
        const field: FormFieldSpec = { name: 'ref', label: 'Ref', type: 'text', pattern: '^SVC-\\d+$' };

        expect(validate([field], { ref: 'nope' })).toEqual({
            ref: 'Ref is not in the expected format',
        });
        expect(validate([field], { ref: 'SVC-1042' })).toEqual({});
    });

    it('requires a checked checkbox when the checkbox is required', () => {
        expect(validate([TERMS], { terms: false })).toEqual({
            terms: 'Accept terms is required',
        });
        expect(validate([TERMS], { terms: true })).toEqual({});
    });

    it('does not run string validators against a boolean value', () => {
        const field: FormFieldSpec = { name: 'flag', label: 'Flag', type: 'checkbox', minLength: 5 };
        expect(validate([field], { flag: true })).toEqual({});
    });

    it('reports the first failing rule per field and collects every field', () => {
        const errors = validate([SITE, EMAIL], { siteName: '', email: 'bad' });

        expect(errors).toEqual({
            siteName: 'Site name is required',
            email: 'Enter a valid email address',
        });
    });
});

describe('AppForm', () => {
    it('renders the title, description and fields', () => {
        render(
            <AppForm
                title="New request"
                description="Goes to the provisioning queue."
                fields={[SITE]}
                onSubmit={vi.fn()}
            />,
        );

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('New request');
        expect(screen.getByText('Goes to the provisioning queue.')).toBeInTheDocument();
        expect(screen.getByLabelText(/Site name/)).toBeInTheDocument();
    });

    it('keeps submit disabled until every required field is complete', async () => {
        const user = userEvent.setup();
        render(<AppForm fields={[SITE, TERMS]} onSubmit={vi.fn()} />);

        const submit = screen.getByRole('button', { name: 'Submit' });
        expect(submit).toBeDisabled();

        await user.type(screen.getByLabelText(/Site name/), 'Cedar Ridge');
        expect(submit).toBeDisabled();

        // The checkbox is a Radix <button role="checkbox">; it is still reached
        // through its label and still toggles on click.
        const terms = screen.getByLabelText(/Accept terms/);
        expect(terms).toHaveAttribute('role', 'checkbox');
        await user.click(terms);
        expect(terms).toBeChecked();
        expect(submit).toBeEnabled();
    });

    it('enables submit immediately when nothing is required', () => {
        render(
            <AppForm
                fields={[{ name: 'notes', label: 'Notes', type: 'textarea' }]}
                onSubmit={vi.fn()}
            />,
        );

        expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
    });

    it('shows errors and does not submit when the values are invalid', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();
        render(<AppForm fields={[EMAIL]} onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText(/Email/), 'not-an-email');
        await user.click(screen.getByRole('button', { name: 'Submit' }));

        expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
        expect(screen.getByLabelText(/Email/)).toHaveAttribute('aria-invalid', 'true');
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('submits the collected values when valid', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();

        render(
            <AppForm
                fields={[
                    SITE,
                    EMAIL,
                    { name: 'expedite', label: 'Expedite', type: 'checkbox' },
                ]}
                submitLabel="Submit request"
                onSubmit={onSubmit}
            />,
        );

        await user.type(screen.getByLabelText(/Site name/), 'Cedar Ridge');
        await user.type(screen.getByLabelText(/Email/), 'ops@example.com');
        await user.click(screen.getByLabelText('Expedite'));
        await user.click(screen.getByRole('button', { name: 'Submit request' }));

        expect(onSubmit).toHaveBeenCalledTimes(1);
        expect(onSubmit).toHaveBeenCalledWith({
            siteName: 'Cedar Ridge',
            email: 'ops@example.com',
            expedite: true,
        });
    });

    it('seeds values from defaultValue', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();

        render(
            <AppForm
                fields={[
                    { ...SITE, defaultValue: 'Preset site' },
                    { name: 'expedite', label: 'Expedite', type: 'checkbox', defaultValue: true },
                ]}
                onSubmit={onSubmit}
            />,
        );

        expect(screen.getByLabelText(/Site name/)).toHaveValue('Preset site');

        await user.click(screen.getByRole('button', { name: 'Submit' }));

        expect(onSubmit).toHaveBeenCalledWith({ siteName: 'Preset site', expedite: true });
    });

    it('re-validates an errored field as soon as it changes', async () => {
        const user = userEvent.setup();
        render(<AppForm fields={[EMAIL]} onSubmit={vi.fn()} />);

        await user.type(screen.getByLabelText(/Email/), 'bad');
        await user.click(screen.getByRole('button', { name: 'Submit' }));
        expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();

        await user.clear(screen.getByLabelText(/Email/));
        await user.type(screen.getByLabelText(/Email/), 'ops@example.com');

        expect(screen.queryByText('Enter a valid email address')).not.toBeInTheDocument();
    });

    it('renders a submit error as an alert', () => {
        render(<AppForm fields={[SITE]} submitError="Endpoint rejected the request" onSubmit={vi.fn()} />);

        expect(screen.getByRole('alert')).toHaveTextContent('Endpoint rejected the request');
    });

    it('renders a success message as a status', () => {
        render(<AppForm fields={[SITE]} successMessage="Request submitted." onSubmit={vi.fn()} />);

        expect(screen.getByRole('status')).toHaveTextContent('Request submitted.');
    });

    it('renders neither banner by default', () => {
        render(<AppForm fields={[SITE]} onSubmit={vi.fn()} />);

        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('disables the submit button and the fields while busy', () => {
        render(
            <AppForm
                fields={[{ name: 'notes', label: 'Notes', type: 'textarea' }]}
                busy
                onSubmit={vi.fn()}
            />,
        );

        const submit = screen.getByRole('button', { name: 'Submit' });
        expect(submit).toBeDisabled();
        expect(submit).toHaveAttribute('aria-busy', 'true');
        expect(screen.getByLabelText('Notes')).toBeDisabled();
    });

    it('lays out two columns when asked', () => {
        render(<AppForm fields={[SITE]} columns={2} onSubmit={vi.fn()} />);

        const grid = screen.getByTestId('app-form').querySelector('div');
        expect(grid).toHaveClass('md:grid-cols-2');
    });

    it('lays out one column by default', () => {
        render(<AppForm fields={[SITE]} onSubmit={vi.fn()} />);

        const grid = screen.getByTestId('app-form').querySelector('div');
        expect(grid).toHaveClass('grid-cols-1');
        expect(grid).not.toHaveClass('md:grid-cols-2');
    });

    it('awaits an async onSubmit', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);

        render(<AppForm fields={[SITE]} onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText(/Site name/), 'Cedar Ridge');
        await user.click(screen.getByRole('button', { name: 'Submit' }));

        expect(onSubmit).toHaveBeenCalledWith({ siteName: 'Cedar Ridge' });
    });
});
