import { cn } from '@/lib/utils';
import { Button, type ButtonProps } from './Button';

export interface PageHeaderAction {
    id: string;
    label: string;
    variant?: ButtonProps['variant'];
    iconName?: string;
    onClick?: () => void;
}

export interface PageHeaderProps {
    title: string;
    description?: string;
    actions?: readonly PageHeaderAction[];
    className?: string;
}

/**
 * Standard page title block. One per page, always in the same position.
 *
 * No Radix here on purpose: a heading, a paragraph and a row of Buttons.
 */
export function PageHeader({
    title,
    description,
    actions,
    className,
}: Readonly<PageHeaderProps>) {
    return (
        <header
            className={cn(
                'mb-6 flex flex-wrap items-start justify-between gap-4',
                className
            )}
        >
            <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold text-foreground">{title}</h1>
                {description && (
                    <p className="mt-1 text-sm text-muted-foreground">{description}</p>
                )}
            </div>
            {actions && actions.length > 0 && (
                <div className="flex shrink-0 items-center gap-2">
                    {actions.map((action) => (
                        <Button
                            key={action.id}
                            label={action.label}
                            variant={action.variant ?? 'secondary'}
                            iconName={action.iconName}
                            onClick={action.onClick}
                        />
                    ))}
                </div>
            )}
        </header>
    );
}
