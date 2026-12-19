/**
 * Nav icons resolve through the one UI-kit icon registry.
 *
 * Kept as a separate module because ShellLayout wants pre-rendered elements
 * keyed by name, but the registry itself lives in src/components/ui/Icon.tsx
 * so cards, buttons and nav can never drift onto different icon sets.
 */
import { DEFAULT_ICON_NAME, ICON_NAMES, iconElement } from '../components/ui';
import type { ReactNode } from 'react';

export const DEFAULT_NAV_ICON: ReactNode = iconElement(DEFAULT_ICON_NAME);

export const NAV_ICONS: Record<string, ReactNode> = Object.fromEntries(
    ICON_NAMES.map((name) => [name, iconElement(name)])
);
