import { badgeVariants } from './DataTable';

/** A readiness verdict as a text key — mirrors the domain's `Verdict` type. */
export type VerdictBadgeTone = 'Ready to release' | 'Needs attention' | 'Blocked';

export interface VerdictBadgeProps {
    verdict: VerdictBadgeTone;
    /** Already-localised label to display. */
    label: string;
    className?: string;
}

/** Verdict → badge tone. Green/amber/red are reserved for verdicts only (R5). */
const VERDICT_TONE: Record<VerdictBadgeTone, 'success' | 'warning' | 'destructive'> = {
    'Ready to release': 'success',
    'Needs attention': 'warning',
    Blocked: 'destructive',
};

/**
 * A small pill naming a project's readiness verdict, coloured by R5: green for
 * Ready to release, amber for Needs attention, red for Blocked. Built on the
 * shared `badgeVariants` so it is styled in exactly one place.
 */
export function VerdictBadge({ verdict, label, className }: Readonly<VerdictBadgeProps>) {
    return (
        <span className={`${badgeVariants({ tone: VERDICT_TONE[verdict] })} ${className ?? ''}`}>
            {label}
        </span>
    );
}