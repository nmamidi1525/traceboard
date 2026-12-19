import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
    it('renders a neutral placeholder with no alert role', () => {
        render(<EmptyState title="Nothing here yet" />);

        const placeholder = screen.getByTestId('empty-state');
        expect(placeholder).toHaveTextContent('Nothing here yet');
        expect(placeholder).not.toHaveAttribute('role');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('renders the description when supplied', () => {
        render(<EmptyState title="Nothing here yet" description="Add a service to get started." />);

        expect(screen.getByText('Add a service to get started.')).toBeInTheDocument();
    });

    it('omits the description when not supplied', () => {
        const { container } = render(<EmptyState title="Nothing here yet" />);

        expect(container.querySelectorAll('p')).toHaveLength(1);
    });

    it('becomes an alert in the error tone', () => {
        render(<EmptyState tone="error" title="Could not load data" description="[api] 500" />);

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('Could not load data');
        expect(alert).toHaveTextContent('[api] 500');
    });

    it('swaps the icon and its colour for the error tone', () => {
        const { container: neutral } = render(<EmptyState title="Neutral" iconName="Search" />);
        const { container: error } = render(<EmptyState tone="error" title="Error" />);

        expect(neutral.querySelector('svg')).toHaveClass('text-muted-foreground');
        expect(error.querySelector('svg')).toHaveClass('text-destructive');
        // The error tone always uses AlertTriangle, never the supplied icon.
        expect(error.querySelector('svg')?.outerHTML).not.toBe(
            neutral.querySelector('svg')?.outerHTML,
        );
    });

    it('renders a decorative icon', () => {
        const { container } = render(<EmptyState title="Nothing here yet" />);

        expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    });
});
