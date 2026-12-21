import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Button, type ButtonProps } from './Button';
import { Icon } from './Icon';
import { Surface } from './Surface';

export interface CardAction {
    id: string;
    label: string;
    variant?: ButtonProps['variant'];
    iconName?: string;
    onClick?: () => void;
}

export interface AppCardProps {
    /** Required. Every card has a title — enforced by the manifest schema. */
    title: string;
    description?: string;
    /** Key from the icon registry, shown in the card header. */
    iconName?: string;
    /** Headline figure, e.g. "1,284". Rendered in the card body. */
    metric?: string;
    /** Short qualifier under the metric, e.g. "active sessions". */
    metricLabel?: string;
    /** Signed change indicator, e.g. "+12.4%". Coloured by `trend`. */
    delta?: string;
    trend?: 'up' | 'down' | 'flat';
    /** Footer buttons. The manifest requires at least one. */
    actions?: readonly CardAction[];
    /** Fires when the whole card is clicked (e.g. navigate to a detail route). */
    onClick?: () => void;
    /** Arbitrary body content — used by bespoke pages, not by the agent. */
    children?: React.ReactNode;
    className?: string;
}

/** Delta chip colour per trend. */
export const cardDeltaVariants = cva('inline-flex items-center gap-1 text-xs font-medium', {
    variants: {
        trend: {
            up: 'text-success',
            down: 'text-destructive',
            flat: 'text-muted-foreground',
        },
    },
    defaultVariants: {
        trend: 'flat',
    },
});

const TREND_ICON: Record<NonNullable<AppCardProps['trend']>, string> = {
    up: 'TrendingUp',
    down: 'TrendingUp',
    flat: 'Activity',
};

/**
 * The card. There is exactly one.
 *
 * Header (icon + title), body (metric or children), footer (actions) — the
 * three regions are always in the same order at the same spacing, so a page of
 * six cards reads as one grid rather than six decisions. The agent supplies
 * data; it never supplies styling.
 *
 * No Radix here on purpose: shadcn's own Card is plain divs too.
 */
export function AppCard({
    title,
    description,
    iconName,
    metric,
    metricLabel,
    delta,
    trend = 'flat',
    actions,
    onClick,
    children,
    className,
}: Readonly<AppCardProps>) {
    const clickable = onClick !== undefined;
    return (
        <Surface
            tone="raised"
            interactive
            className={cn('flex h-full flex-col p-4', clickable && 'cursor-pointer', className)}
            onClick={onClick}
            role={clickable ? 'button' : undefined}
            tabIndex={clickable ? 0 : undefined}
            onKeyDown={
                clickable
                    ? (event: React.KeyboardEvent) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onClick();
                          }
                      }
                    : undefined
            }
        >
            <div className="flex items-start gap-2.5">
                {iconName && (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Icon name={iconName} size={15} />
                    </span>
                )}
                <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-foreground">{title}</h3>
                    {description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                            {description}
                        </p>
                    )}
                </div>
            </div>

            {(metric || metricLabel || children) && (
                <div className="mt-4 flex-1">
                    {metric && (
                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-semibold tracking-tight text-foreground">
                                {metric}
                            </span>
                            {delta && (
                                <span className={cardDeltaVariants({ trend })}>
                                    <Icon
                                        name={TREND_ICON[trend]}
                                        size={12}
                                        className={cn(trend === 'down' && 'rotate-180')}
                                    />
                                    {delta}
                                </span>
                            )}
                        </div>
                    )}
                    {metric && metricLabel && (
                        <p className="mt-0.5 text-xs text-muted-foreground">{metricLabel}</p>
                    )}
                    {children}
                </div>
            )}

            {actions && actions.length > 0 && (
                <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                    {actions.map((action) => (
                        <Button
                            key={action.id}
                            size="sm"
                            label={action.label}
                            variant={action.variant ?? 'ghost'}
                            iconName={action.iconName}
                            onClick={action.onClick}
                        />
                    ))}
                </div>
            )}
        </Surface>
    );
}
