import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';
import { Surface } from './Surface';

export interface EmptyStateProps {
    title: string;
    description?: string;
    iconName?: string;
    tone?: 'neutral' | 'error';
    className?: string;
}

/** Icon colour per tone. The rest of the block is tone-independent. */
export const emptyStateIconVariants = cva('', {
    variants: {
        tone: {
            neutral: 'text-muted-foreground',
            error: 'text-destructive',
        },
    },
    defaultVariants: {
        tone: 'neutral',
    },
});

/**
 * Shared empty / error placeholder so no two blocks invent their own.
 *
 * No Radix here on purpose: this is static content, not a behaviour.
 */
export function EmptyState({
    title,
    description,
    iconName = 'Inbox',
    tone = 'neutral',
    className,
}: Readonly<EmptyStateProps>) {
    return (
        <Surface className={cn('p-8', className)}>
            <div
                className="flex flex-col items-center gap-2 text-center"
                role={tone === 'error' ? 'alert' : undefined}
                data-testid="empty-state"
            >
                <Icon
                    name={tone === 'error' ? 'AlertTriangle' : iconName}
                    size={22}
                    className={emptyStateIconVariants({ tone })}
                />
                <p className="text-sm font-medium text-foreground">{title}</p>
                {description && (
                    <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
                )}
            </div>
        </Surface>
    );
}
