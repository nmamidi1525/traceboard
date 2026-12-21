import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export interface SurfaceProps {
    children: React.ReactNode;
    /** `raised` adds elevation; `flat` is a bordered panel only. */
    tone?: 'flat' | 'raised';
    /** Interactive surfaces get hover and focus affordances. */
    interactive?: boolean;
    /** Fires on click. When set, the surface becomes keyboard-activatable. */
    onClick?: () => void;
    role?: string;
    tabIndex?: number;
    onKeyDown?: React.KeyboardEventHandler;
    className?: string;
}

/** The cva instance behind {@link Surface}, for shadcn-style composition. */
export const surfaceVariants = cva('rounded-lg border border-border bg-card', {
    variants: {
        tone: {
            flat: 'shadow-sm',
            raised: 'shadow',
        },
        interactive: {
            true: 'transition-shadow hover:shadow-lg',
            false: '',
        },
    },
    defaultVariants: {
        tone: 'flat',
        interactive: false,
    },
});

/**
 * The base panel every boxed component is built on — cards, tables, form
 * shells. Owning border, radius, background and elevation in one place is what
 * makes a card and a table look like siblings rather than cousins.
 *
 * No Radix here on purpose: a Surface is a styled `<div>` with no behaviour,
 * so a primitive would add a dependency and buy nothing.
 */
export function Surface({
    children,
    tone = 'flat',
    interactive = false,
    onClick,
    role,
    tabIndex,
    onKeyDown,
    className,
}: Readonly<SurfaceProps>) {
    return (
        <div
            className={cn(surfaceVariants({ tone, interactive }), className)}
            onClick={onClick}
            role={role}
            tabIndex={tabIndex}
            onKeyDown={onKeyDown}
        >
            {children}
        </div>
    );
}
