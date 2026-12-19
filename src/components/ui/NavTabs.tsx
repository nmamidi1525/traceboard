import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

export interface NavTabItem {
    id: string;
    label: string;
    /** Absolute href. Rendered on the anchor so middle-click and hover work. */
    href: string;
    iconName?: string;
    active?: boolean;
}

export interface NavTabsProps {
    items: readonly NavTabItem[];
    /** Client-side navigation. Called instead of a full page load. */
    onNavigate: (href: string) => void;
    /** Accessible name for the nav landmark. */
    ariaLabel: string;
    className?: string;
}

export const navTabVariants = cva(
    cn(
        'inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-1 pb-2.5 pt-3',
        'text-sm font-medium transition-colors'
    ),
    {
        variants: {
            active: {
                true: 'border-primary text-foreground',
                false: 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
            },
        },
        defaultVariants: { active: false },
    }
);

/**
 * In-app page navigation for EMBEDDED mode.
 *
 * The Global Shell gives each registered app exactly ONE sidebar entry: its
 * `shellApi.registerNavGroups` is a no-op and `buildNavGroups` maps one item
 * per registry entry. So an embedded app with more than one page has to
 * provide its own way to move between them.
 *
 * Standalone mode does not render this. There, `layout/AppLayout.tsx` owns a
 * real sidebar built from the same `NAV_ITEMS`, so a second nav would be
 * redundant.
 *
 * Anchors carry a real `href` so middle-click, hover preview and copy-link all
 * behave, but plain clicks are intercepted and routed client-side.
 */
export function NavTabs({ items, onNavigate, ariaLabel, className }: Readonly<NavTabsProps>) {
    if (items.length === 0) return null;

    return (
        <nav
            aria-label={ariaLabel}
            data-testid="nav-tabs"
            className={cn('border-b border-border bg-background px-6', className)}
        >
            <ul className="flex list-none items-center gap-6 p-0">
                {items.map((item) => (
                    <li key={item.id}>
                        <a
                            href={item.href}
                            aria-current={item.active ? 'page' : undefined}
                            className={navTabVariants({ active: Boolean(item.active) })}
                            onClick={(event) => {
                                // Leave modified clicks to the browser: cmd/ctrl-click
                                // opens a new tab, shift-click a new window.
                                if (
                                    event.defaultPrevented ||
                                    event.button !== 0 ||
                                    event.metaKey ||
                                    event.ctrlKey ||
                                    event.shiftKey ||
                                    event.altKey
                                ) {
                                    return;
                                }
                                event.preventDefault();
                                onNavigate(item.href);
                            }}
                        >
                            {item.iconName && <Icon name={item.iconName} size={14} />}
                            {item.label}
                        </a>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
