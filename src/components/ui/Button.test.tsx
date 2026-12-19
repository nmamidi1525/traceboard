import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
    it('renders the label and defaults to type="button"', () => {
        render(<Button label="Save" />);

        const button = screen.getByRole('button', { name: 'Save' });
        expect(button).toHaveAttribute('type', 'button');
        expect(button).toBeEnabled();
        expect(button).not.toHaveAttribute('aria-busy');
    });

    it('honours an explicit type', () => {
        render(<Button label="Submit" type="submit" />);

        expect(screen.getByRole('button', { name: 'Submit' })).toHaveAttribute('type', 'submit');
    });

    it.each([
        ['primary', 'bg-primary'],
        ['secondary', 'bg-card'],
        ['ghost', 'bg-transparent'],
        ['danger', 'text-destructive'],
    ] as const)('applies the %s variant class', (variant, expectedClass) => {
        render(<Button label="Go" variant={variant} />);

        expect(screen.getByRole('button', { name: 'Go' })).toHaveClass(expectedClass);
    });

    it('defaults to the secondary variant', () => {
        render(<Button label="Go" />);

        expect(screen.getByRole('button', { name: 'Go' })).toHaveClass('bg-card');
    });

    it.each([
        ['sm', 'h-8'],
        ['md', 'h-9'],
    ] as const)('applies the %s size class', (size, expectedClass) => {
        render(<Button label="Go" size={size} />);

        expect(screen.getByRole('button', { name: 'Go' })).toHaveClass(expectedClass);
    });

    it('defaults to the md size', () => {
        render(<Button label="Go" />);

        expect(screen.getByRole('button', { name: 'Go' })).toHaveClass('h-9');
    });

    it('renders a decorative icon before the label', () => {
        render(<Button label="Add" iconName="Plus" />);

        const icon = screen.getByRole('button', { name: 'Add' }).querySelector('svg');
        expect(icon).not.toBeNull();
        expect(icon).toHaveAttribute('aria-hidden', 'true');
    });

    it('renders no icon when iconName is omitted', () => {
        render(<Button label="Plain" />);

        expect(screen.getByRole('button', { name: 'Plain' }).querySelector('svg')).toBeNull();
    });

    it('shows a spinner, sets aria-busy and disables while busy', () => {
        render(<Button label="Saving" busy iconName="Plus" />);

        const button = screen.getByRole('button', { name: 'Saving' });
        expect(button).toHaveAttribute('aria-busy', 'true');
        expect(button).toBeDisabled();
        expect(button.querySelector('svg')).toHaveClass('animate-spin');
        // The spinner replaces the icon rather than sitting beside it.
        expect(button.querySelectorAll('svg')).toHaveLength(1);
    });

    it('is disabled when disabled is set', () => {
        render(<Button label="Nope" disabled />);

        const button = screen.getByRole('button', { name: 'Nope' });
        expect(button).toBeDisabled();
        expect(button).not.toHaveAttribute('aria-busy');
    });

    it('calls onClick when clicked', async () => {
        const user = userEvent.setup();
        const onClick = vi.fn();
        render(<Button label="Click me" onClick={onClick} />);

        await user.click(screen.getByRole('button', { name: 'Click me' }));

        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('does not call onClick while busy', async () => {
        const user = userEvent.setup();
        const onClick = vi.fn();
        render(<Button label="Busy" busy onClick={onClick} />);

        await user.click(screen.getByRole('button', { name: 'Busy' }));

        expect(onClick).not.toHaveBeenCalled();
    });

    it('appends a caller-supplied className and forwards native props', () => {
        render(<Button label="Extra" className="custom-class" aria-pressed data-testid="extra" />);

        const button = screen.getByTestId('extra');
        expect(button).toHaveClass('custom-class');
        expect(button).toHaveAttribute('aria-pressed', 'true');
    });
});
