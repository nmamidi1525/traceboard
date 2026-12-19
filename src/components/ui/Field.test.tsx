import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Field, type FieldProps, type FieldType } from './Field';

/** Controlled wrapper so typing behaves the way it does inside AppForm. */
function FieldHarness(props: Readonly<Omit<FieldProps, 'value' | 'onChange'>> & {
    initialValue?: string | boolean;
    onChangeSpy?: (value: string | boolean) => void;
}) {
    const { initialValue = '', onChangeSpy, ...rest } = props;
    const [value, setValue] = React.useState<string | boolean>(initialValue);

    return (
        <Field
            {...rest}
            value={value}
            onChange={(next) => {
                setValue(next);
                onChangeSpy?.(next);
            }}
        />
    );
}

const INPUT_TYPES: FieldType[] = ['text', 'email', 'password', 'number', 'tel', 'date'];

/*
 * DOM shape note. `select` and `checkbox` are Radix primitives now, so the
 * markup differs from the native controls these tests used to query:
 *
 *   select   -> <button role="combobox" id={name}> plus a portalled listbox of
 *               <div role="option"> items, mounted only while the select is
 *               open. There is no native <select> to `selectOptions` against,
 *               so the interaction is click-the-trigger then click-the-item.
 *   checkbox -> <button role="checkbox" aria-checked> — `toBeChecked()` still
 *               works, `toHaveAttribute('type', 'checkbox')` does not.
 *
 * Everything the accessibility assertions cover — label association through
 * htmlFor/id, aria-invalid, aria-describedby, role="alert" — is unchanged and
 * still asserted on every branch, because Field wires those by hand.
 */

describe('Field', () => {
    it.each(INPUT_TYPES)('renders an <input type="%s">', (type) => {
        const { container } = render(<FieldHarness name="value" label="Value" type={type} />);

        const input = container.querySelector('input');
        expect(input).not.toBeNull();
        expect(input).toHaveAttribute('type', type);
        expect(container.querySelector('textarea')).toBeNull();
        expect(container.querySelector('select')).toBeNull();
    });

    it('defaults to a text input', () => {
        const { container } = render(<FieldHarness name="value" label="Value" />);

        expect(container.querySelector('input')).toHaveAttribute('type', 'text');
    });

    it('renders a textarea', () => {
        const { container } = render(<FieldHarness name="notes" label="Notes" type="textarea" />);

        const textarea = container.querySelector('textarea');
        expect(textarea).not.toBeNull();
        expect(textarea).toHaveAttribute('rows', '4');
        expect(container.querySelector('input')).toBeNull();
    });

    it('renders a labelled select trigger showing its placeholder', () => {
        render(
            <FieldHarness
                name="plan"
                label="Plan"
                type="select"
                placeholder="Choose a plan"
                options={[
                    { value: 'fiber-1g', label: 'Fiber 1G' },
                    { value: 'fiber-2g', label: 'Fiber 2G' },
                ]}
            />,
        );

        const trigger = screen.getByLabelText('Plan');
        expect(trigger.tagName).toBe('BUTTON');
        expect(trigger).toHaveAttribute('role', 'combobox');
        expect(trigger).toHaveAttribute('id', 'plan');
        expect(trigger).toHaveTextContent('Choose a plan');

        // The listbox is portalled and only exists while the select is open.
        expect(screen.queryAllByRole('option')).toHaveLength(0);
    });

    it('lists the supplied options when the trigger is opened', async () => {
        const user = userEvent.setup();

        render(
            <FieldHarness
                name="plan"
                label="Plan"
                type="select"
                placeholder="Choose a plan"
                options={[
                    { value: 'fiber-1g', label: 'Fiber 1G' },
                    { value: 'fiber-2g', label: 'Fiber 2G' },
                ]}
            />,
        );

        await user.click(screen.getByLabelText('Plan'));

        const options = await screen.findAllByRole('option');
        // The optional select renders a clearable placeholder option before
        // the two supplied ones.
        expect(options).toHaveLength(3);
        expect(options[0]).toHaveTextContent('Choose a plan');
        expect(options[1]).toHaveTextContent('Fiber 1G');
        expect(options[2]).toHaveTextContent('Fiber 2G');
    });

    it('falls back to an em dash for the select placeholder', () => {
        render(<FieldHarness name="plan" label="Plan" type="select" options={[]} />);

        expect(screen.getByLabelText('Plan')).toHaveTextContent('—');
    });

    it('emits the selected value and shows it on the trigger', async () => {
        const user = userEvent.setup();
        const onChangeSpy = vi.fn();

        render(
            <FieldHarness
                name="plan"
                label="Plan"
                type="select"
                placeholder="Choose a plan"
                onChangeSpy={onChangeSpy}
                options={[{ value: 'fiber-1g', label: 'Fiber 1G' }]}
            />,
        );

        await user.click(screen.getByLabelText('Plan'));
        await user.click(await screen.findByRole('option', { name: 'Fiber 1G' }));

        expect(onChangeSpy).toHaveBeenCalledWith('fiber-1g');
        await waitFor(() =>
            expect(screen.getByLabelText('Plan')).toHaveTextContent('Fiber 1G'),
        );
    });

    it('renders a checkbox that uses checked and emits a boolean', async () => {
        const user = userEvent.setup();
        const onChangeSpy = vi.fn();

        render(
            <FieldHarness
                name="expedite"
                label="Expedite this request"
                type="checkbox"
                initialValue={false}
                onChangeSpy={onChangeSpy}
            />,
        );

        const checkbox = screen.getByLabelText('Expedite this request');
        expect(checkbox).toHaveAttribute('role', 'checkbox');
        expect(checkbox).not.toBeChecked();

        await user.click(checkbox);

        expect(onChangeSpy).toHaveBeenCalledWith(true);
        expect(checkbox).toBeChecked();

        await user.click(checkbox);

        expect(onChangeSpy).toHaveBeenLastCalledWith(false);
    });

    it('reflects a truthy checkbox value as checked', () => {
        render(
            <FieldHarness name="expedite" label="Expedite" type="checkbox" initialValue={true} />,
        );

        expect(screen.getByLabelText('Expedite')).toBeChecked();
    });

    it('associates the label with the control through htmlFor/id', () => {
        const { container } = render(<FieldHarness name="siteName" label="Site name" />);

        const label = container.querySelector('label');
        expect(label).toHaveAttribute('for', 'siteName');
        expect(screen.getByLabelText('Site name')).toHaveAttribute('id', 'siteName');
    });

    it('associates the checkbox label with the control too', () => {
        const { container } = render(
            <FieldHarness name="expedite" label="Expedite" type="checkbox" />,
        );

        expect(container.querySelector('label')).toHaveAttribute('for', 'expedite');
    });

    it('marks required fields with an asterisk', () => {
        const { container } = render(<FieldHarness name="siteName" label="Site name" required />);

        const label = container.querySelector('label');
        expect(label).toHaveTextContent('Site name*');
        expect(label?.querySelector('span')).toHaveTextContent('*');
    });

    it('omits the asterisk when not required', () => {
        const { container } = render(<FieldHarness name="siteName" label="Site name" />);

        expect(container.querySelector('label')?.querySelector('span')).toBeNull();
    });

    it('marks the required checkbox label too', () => {
        const { container } = render(
            <FieldHarness name="terms" label="Accept terms" type="checkbox" required />,
        );

        expect(container.querySelector('label')).toHaveTextContent('Accept terms*');
    });

    it('leaves aria-invalid and aria-describedby unset when there is no error or help', () => {
        render(<FieldHarness name="siteName" label="Site name" />);

        const input = screen.getByLabelText('Site name');
        expect(input).not.toHaveAttribute('aria-invalid');
        expect(input).not.toHaveAttribute('aria-describedby');
    });

    it('wires help text through aria-describedby', () => {
        render(<FieldHarness name="notes" label="Notes" help="Anything useful" />);

        const input = screen.getByLabelText('Notes');
        expect(input).toHaveAttribute('aria-describedby', 'notes-help');
        expect(document.getElementById('notes-help')).toHaveTextContent('Anything useful');
    });

    it('wires an error through aria-invalid and aria-describedby', () => {
        render(<FieldHarness name="siteName" label="Site name" error="Site name is required" />);

        const input = screen.getByLabelText('Site name');
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(input).toHaveAttribute('aria-describedby', 'siteName-error');
        expect(screen.getByRole('alert')).toHaveTextContent('Site name is required');
    });

    it('describes the control by both error and help, error first', () => {
        render(
            <FieldHarness name="siteName" label="Site name" error="Required" help="The site" />,
        );

        expect(screen.getByLabelText('Site name')).toHaveAttribute(
            'aria-describedby',
            'siteName-error siteName-help',
        );
    });

    it('wires error and help on a textarea and a select', () => {
        const { container: textareaContainer } = render(
            <FieldHarness name="notes" label="Notes" type="textarea" error="Too short" />,
        );
        expect(textareaContainer.querySelector('textarea')).toHaveAttribute(
            'aria-describedby',
            'notes-error',
        );
        expect(textareaContainer.querySelector('textarea')).toHaveAttribute('aria-invalid', 'true');

        // Radix does not wire either attribute for us — Field puts them on the
        // select trigger by hand, exactly as it does on the native controls.
        const { container: selectContainer } = render(
            <FieldHarness name="plan" label="Plan" type="select" options={[]} help="Pick one" />,
        );
        expect(selectContainer.querySelector('#plan')).toHaveAttribute('role', 'combobox');
        expect(selectContainer.querySelector('#plan')).toHaveAttribute(
            'aria-describedby',
            'plan-help',
        );

        const { container: invalidSelectContainer } = render(
            <FieldHarness name="tier" label="Tier" type="select" options={[]} error="Pick a tier" />,
        );
        expect(invalidSelectContainer.querySelector('#tier')).toHaveAttribute(
            'aria-describedby',
            'tier-error',
        );
        expect(invalidSelectContainer.querySelector('#tier')).toHaveAttribute(
            'aria-invalid',
            'true',
        );
    });

    it('wires error and help on a checkbox', () => {
        render(
            <FieldHarness
                name="terms"
                label="Accept terms"
                type="checkbox"
                error="Accept terms is required"
                help="Required to continue"
            />,
        );

        const checkbox = screen.getByLabelText('Accept terms');
        expect(checkbox).toHaveAttribute('aria-invalid', 'true');
        expect(checkbox).toHaveAttribute('aria-describedby', 'terms-error terms-help');
        expect(document.getElementById('terms-error')).toHaveTextContent('Accept terms is required');
        expect(document.getElementById('terms-help')).toHaveTextContent('Required to continue');
    });

    it('applies the destructive border only when there is an error', () => {
        const { container: erroring } = render(
            <FieldHarness name="a" label="A" error="Nope" />,
        );
        expect(erroring.querySelector('input')).toHaveClass('border-destructive');

        const { container: clean } = render(<FieldHarness name="b" label="B" />);
        expect(clean.querySelector('input')).toHaveClass('border-border');
        expect(clean.querySelector('input')).not.toHaveClass('border-destructive');
    });

    it('disables every control type', () => {
        const { container } = render(
            <>
                <FieldHarness name="a" label="A" disabled />
                <FieldHarness name="b" label="B" type="textarea" disabled />
                <FieldHarness name="c" label="C" type="select" options={[]} disabled />
                <FieldHarness name="d" label="D" type="checkbox" disabled />
            </>,
        );

        expect(container.querySelector('#a')).toBeDisabled();
        expect(container.querySelector('#b')).toBeDisabled();
        // #c and #d are the Radix select trigger and checkbox — disabled
        // buttons, not disabled native controls, but disabled all the same.
        expect(container.querySelector('#c')).toBeDisabled();
        expect(container.querySelector('#d')).toBeDisabled();
    });

    it('renders the placeholder on inputs and textareas', () => {
        const { container } = render(
            <>
                <FieldHarness name="siteName" label="Site name" placeholder="Cedar Ridge" />
                <FieldHarness name="notes" label="Notes" type="textarea" placeholder="Anything" />
            </>,
        );

        expect(container.querySelector('#siteName')).toHaveAttribute('placeholder', 'Cedar Ridge');
        expect(container.querySelector('#notes')).toHaveAttribute('placeholder', 'Anything');
    });

    it('emits typed text', async () => {
        const user = userEvent.setup();
        const onChangeSpy = vi.fn();

        render(<FieldHarness name="siteName" label="Site name" onChangeSpy={onChangeSpy} />);

        await user.type(screen.getByLabelText('Site name'), 'Cedar');

        expect(onChangeSpy).toHaveBeenLastCalledWith('Cedar');
        expect(screen.getByLabelText('Site name')).toHaveValue('Cedar');
    });
});
