import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardGrid, type GridColumns } from './CardGrid';

// Mirrors the `columns` variant of the `cardGridVariants` cva in CardGrid.tsx.
// Deliberately duplicated as literals rather than imported: these strings are
// static on purpose (Tailwind cannot see computed class names) and pinning them
// here is what stops "three across" from silently becoming something else.
// Importing the cva would make the assertion tautological.
const COLUMN_CLASS: Record<GridColumns, string> = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

describe('CardGrid', () => {
    it('renders its children', () => {
        render(
            <CardGrid>
                <div>first</div>
                <div>second</div>
            </CardGrid>,
        );

        expect(screen.getByText('first')).toBeInTheDocument();
        expect(screen.getByText('second')).toBeInTheDocument();
        expect(screen.getByTestId('card-grid').children).toHaveLength(2);
    });

    it.each([1, 2, 3, 4] as const)('uses the exact static column class for %i', (columns) => {
        render(
            <CardGrid columns={columns}>
                <div>child</div>
            </CardGrid>,
        );

        expect(screen.getByTestId('card-grid')).toHaveAttribute(
            'class',
            `grid items-stretch gap-4 ${COLUMN_CLASS[columns]}`,
        );
    });

    it('defaults to three columns', () => {
        render(
            <CardGrid>
                <div>child</div>
            </CardGrid>,
        );

        expect(screen.getByTestId('card-grid')).toHaveAttribute(
            'class',
            `grid items-stretch gap-4 ${COLUMN_CLASS[3]}`,
        );
    });

    it('expresses "two rows of three" as six children in one three-column grid', () => {
        const { container } = render(
            <CardGrid columns={3}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n}>card {n}</div>
                ))}
            </CardGrid>,
        );

        const grid = screen.getByTestId('card-grid');

        // Rows are implied by the column count — six children, never a row wrapper.
        expect(grid.children).toHaveLength(6);
        expect(container.querySelectorAll('[data-testid="card-grid"]')).toHaveLength(1);
        expect(grid.querySelector('[data-testid="card-grid"]')).toBeNull();
        expect(grid).toHaveClass('lg:grid-cols-3');
    });
});
