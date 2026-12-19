import React from 'react';
import {
    Activity, AlertTriangle, BarChart2, Bell, Box, Calendar, Check, CheckCircle2,
    ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Database, FileText,
    Filter, Gauge, Globe, Home, Inbox, LayoutGrid, Layers, ListChecks, Mail,
    MonitorPlay, Package, PlayCircle, Plus, RefreshCw, Search, Settings, Shield,
    Signal, Star, Trash2, TrendingUp, Users, Wifi, Workflow,
    type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * The single icon registry for TraceBoard.
 *
 * Every `iconName` used anywhere — nav items, cards, buttons, the manifest —
 * resolves through this map. One registry means one size, one stroke, one
 * accessibility treatment. Add an icon here before referencing it.
 *
 * `Check` and `ChevronDown` are the glyphs the Radix primitives in Field need
 * (checkbox indicator, select chevron); `ChevronUp`, `ChevronLeft` and
 * `ChevronRight` are DataTable's sort indicator and pager arrows. They are
 * registered here rather than imported ad hoc so the "one registry" rule still
 * holds. They are deliberately absent from the icon list in the skills and
 * TechDocs: they are component internals, not names the manifest should use.
 */
export const ICON_REGISTRY: Record<string, LucideIcon> = {
    Activity, AlertTriangle, BarChart2, Bell, Box, Calendar, Check, CheckCircle2,
    ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Database, FileText,
    Filter, Gauge, Globe, Home, Inbox, LayoutGrid, Layers, ListChecks, Mail,
    MonitorPlay, Package, PlayCircle, Plus, RefreshCw, Search, Settings, Shield,
    Signal, Star, Trash2, TrendingUp, Users, Wifi, Workflow,
};

export type IconName = keyof typeof ICON_REGISTRY;

/** Names available to the manifest — used by `pnpm ui:verify` to reject typos. */
export const ICON_NAMES = Object.keys(ICON_REGISTRY);

export const DEFAULT_ICON_NAME = 'LayoutGrid';

interface IconProps {
    /** Key from {@link ICON_REGISTRY}. Unknown names fall back to LayoutGrid. */
    name?: string;
    /** Pixel size. Defaults to 16 — the one size used across nav and cards. */
    size?: number;
    className?: string;
    /** Provide only when the icon carries meaning on its own. */
    label?: string;
}

/**
 * Renders a registry icon. Decorative by default (`aria-hidden`), announced
 * only when `label` is supplied — so icons never double-read alongside a
 * visible text label.
 */
export function Icon({ name, size = 16, className, label }: Readonly<IconProps>) {
    const Component = ICON_REGISTRY[name ?? DEFAULT_ICON_NAME] ?? ICON_REGISTRY[DEFAULT_ICON_NAME];
    return (
        <Component
            size={size}
            className={cn(className) || undefined}
            aria-hidden={label ? undefined : true}
            aria-label={label}
            role={label ? 'img' : undefined}
        />
    );
}

/** Pre-rendered 16px element, for APIs that take a ReactNode (ShellLayout nav). */
export const iconElement = (name: string): React.ReactNode =>
    React.createElement(Icon, { name, size: 16 });
