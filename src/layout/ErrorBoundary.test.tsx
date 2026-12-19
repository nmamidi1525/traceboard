import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function Boom({ shouldThrow }: Readonly<{ shouldThrow: boolean }>) {
    if (shouldThrow) throw new Error('kaboom');
    return <div>recovered</div>;
}

describe('ErrorBoundary', () => {
    it('renders children when nothing throws', () => {
        render(
            <ErrorBoundary label="Test">
                <div>safe content</div>
            </ErrorBoundary>,
        );

        expect(screen.getByText('safe content')).toBeInTheDocument();
    });

    it('renders the default fallback and recovers on reset', async () => {
        const user = userEvent.setup();

        function Harness() {
            return (
                <ErrorBoundary label="Test">
                    <Boom shouldThrow />
                </ErrorBoundary>
            );
        }

        const { rerender } = render(<Harness />);

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('kaboom');

        await user.click(screen.getByRole('button', { name: 'Try again' }));

        rerender(
            <ErrorBoundary label="Test">
                <Boom shouldThrow={false} />
            </ErrorBoundary>,
        );

        expect(screen.queryByTestId('error-boundary-fallback')).not.toBeInTheDocument();
    });

    it('renders a custom fallback when provided', () => {
        const fallback = vi.fn((error: Error) => <div>custom: {error.message}</div>);

        render(
            <ErrorBoundary label="Test" fallback={fallback}>
                <Boom shouldThrow />
            </ErrorBoundary>,
        );

        expect(screen.getByText('custom: kaboom')).toBeInTheDocument();
        expect(fallback).toHaveBeenCalled();
    });
});
