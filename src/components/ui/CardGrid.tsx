import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export type GridColumns = 1 | 2 | 3 | 4;

export interface CardGridProps {
    children: React.ReactNode;
    /**
     * Columns at the widest breakpoint. The grid always steps down
     * 1 → 2 → n as the viewport grows, so "three across" never becomes
     * three unreadable slivers on a phone.
     */
    columns?: GridColumns;
    className?: string;
}

/**
 * The cva instance behind {@link CardGrid}.
 *
 * Static class strings — Tailwind cannot see dynamically built names, so the
 * mapping is explicit. This is also what guarantees the same column count
 * renders identically every time.
 */
export const cardGridVariants = cva('grid items-stretch gap-4', {
    variants: {
        columns: {
            1: 'grid-cols-1',
            2: 'grid-cols-1 sm:grid-cols-2',
            3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
            4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
        },
    },
    defaultVariants: {
        columns: 3,
    },
});

/**
 * Equal-height card grid.
 *
 * "Two rows of three cards" is six children with `columns={3}` — rows are a
 * consequence of the column count, never a separate wrapper. That keeps the
 * gutters identical in both directions and stops the agent from inventing
 * nested flex rows.
 *
 * No Radix here on purpose: CSS grid already does the whole job.
 */
export function CardGrid({ children, columns = 3, className }: Readonly<CardGridProps>) {
    return (
        <div className={cn(cardGridVariants({ columns }), className)} data-testid="card-grid">
            {children}
        </div>
    );
}
