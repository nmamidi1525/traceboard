import React from 'react';
import { Slot } from 'radix-ui';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

/**
 * The cva instance behind {@link Button}.
 *
 * Exported because that is what shadcn consumers reach for when they need the
 * button look on something that is not a button (`className={buttonVariants({
 * variant: 'ghost' })}`). The variant names stay `primary | secondary | ghost |
 * danger` rather than shadcn's `default | outline | …` because they are this
 * app's public API — the manifest schema and the UI agent both emit them.
 */
export const buttonVariants = cva(
    [
        'inline-flex items-center justify-center rounded-md border font-medium',
        'transition-colors disabled:pointer-events-none disabled:opacity-50',
    ],
    {
        variants: {
            variant: {
                primary: 'bg-primary text-primary-foreground border-transparent hover:bg-primary/90',
                secondary: 'bg-card text-foreground border-border hover:bg-accent hover:text-accent-foreground',
                ghost: 'bg-transparent text-muted-foreground border-transparent hover:bg-accent hover:text-accent-foreground',
                danger: 'bg-transparent text-destructive border-border hover:bg-destructive/10',
            },
            size: {
                sm: 'h-8 px-2.5 text-xs gap-1.5',
                md: 'h-9 px-3.5 text-sm gap-2',
            },
        },
        defaultVariants: {
            variant: 'secondary',
            size: 'md',
        },
    }
);

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
    label: string;
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** Key from the icon registry, rendered before the label. */
    iconName?: string;
    /** Renders a busy state and blocks interaction. */
    busy?: boolean;
    /**
     * shadcn's escape hatch: render the caller's element (a react-router
     * `<Link>`, an `<a>`) with the button's classes and props merged onto it.
     * The icon and `label` are still rendered as its content.
     */
    asChild?: boolean;
    /** The single element to render when `asChild` is set. Ignored otherwise. */
    children?: React.ReactNode;
}

/**
 * The only button in the app.
 *
 * Pages never style a button — they choose a variant. That is what keeps every
 * generated action visually identical no matter how many times the agent
 * regenerates the page.
 */
export function Button({
    label,
    variant = 'secondary',
    size = 'md',
    iconName,
    busy = false,
    disabled,
    className,
    type = 'button',
    asChild = false,
    children,
    ...rest
}: Readonly<ButtonProps>) {
    const iconSize = size === 'sm' ? 13 : 15;
    const classes = cn(buttonVariants({ variant, size }), className);

    const content = (
        <>
            {busy ? (
                <Icon name="RefreshCw" size={iconSize} className="animate-spin" />
            ) : (
                iconName && <Icon name={iconName} size={iconSize} />
            )}
            {label}
        </>
    );

    if (asChild && React.isValidElement(children)) {
        // `type` and `disabled` are deliberately not forwarded: the slotted
        // element is usually an anchor, where neither attribute is valid.
        return (
            <Slot.Root {...rest} aria-busy={busy || undefined} className={classes}>
                {React.cloneElement(children as React.ReactElement, undefined, content)}
            </Slot.Root>
        );
    }

    return (
        <button
            {...rest}
            type={type}
            disabled={disabled || busy}
            aria-busy={busy || undefined}
            className={classes}
        >
            {content}
        </button>
    );
}
