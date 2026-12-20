import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Surface } from './Surface';

export type SummaryTileTone = 'success' | 'warning' | 'destructive' | 'neutral';

export interface SummaryTileProps {
    /** Short qualifier under the value, e.g. "Projects". */
    label: string;
    /** The headline figure, e.g. "1284". */
    value: string;
    /** Accent colour. Verdict-coloured only for verdict tiles (R5/R6). */
    tone?: SummaryTileTone;
    className?: string;
}

/** Top accent bar per tone. `neutral` carries none, so verdict colours stay verdict-only. */
const summaryTileAccent = cva('h-1 w-full', {
    variants: {
        tone: {
            success: 'bg-success',
            warning: 'bg-warning',
            destructive: 'bg-destructive',
            neutral: 'bg-transparent',
        },
    },
    defaultVariants: {
        tone: 'neutral',
    },
});

/**
 * A summary (KPI) tile: a value over a muted label, on a raised white card.
 *
 * Built on Surface so a tile shares the rounded corners, border, shadow and
 * light/dark behaviour of every card in the app. The only colour it can add is
 * a thin accent bar, which the portfolio uses exclusively for verdict counts so
 * green/amber/red stay verdict-only (R5).
 */
export function SummaryTile({
    label,
    value,
    tone = 'neutral',
    className,
}: Readonly<SummaryTileProps>) {
    return (
        <Surface tone="raised" className={cn('flex h-full flex-col overflow-hidden', className)}>
            <span aria-hidden="true" className={summaryTileAccent({ tone })} />
            <div className="p-4">
                <p className="text-2xl font-semibold tracking-tight text-foreground">{value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{label}</p>
            </div>
        </Surface>
    );
}