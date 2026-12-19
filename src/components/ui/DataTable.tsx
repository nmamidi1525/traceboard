import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { buttonVariants } from './Button';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import { Surface } from './Surface';

export interface TableColumn {
    /** Property name on each row object. */
    key: string;
    label: string;
    align?: 'left' | 'right';
    /** Renders the raw value when omitted. */
    format?: 'text' | 'number' | 'badge';
    /**
     * Turns the header into a sort control. `true` or absent: `false` is
     * deliberately not part of the contract, so a manifest has exactly one way
     * to say "not sortable" and regenerating it produces the same bytes.
     */
    sortable?: true;
}

export interface TableSort {
    key: string;
    direction: 'asc' | 'desc';
}

export interface DataTableProps {
    title?: string;
    columns: readonly TableColumn[];
    rows: ReadonlyArray<Record<string, unknown>>;
    loading?: boolean;
    error?: string;
    emptyMessage?: string;
    /** Caption for screen readers when no visible title is set. */
    caption?: string;
    /**
     * Sort applied on first render. Ignored when it names a column that does
     * not exist or has not opted in, so a stale manifest degrades to unsorted
     * rather than throwing. `pnpm ui:verify` rejects both cases at build time.
     */
    defaultSort?: TableSort;
    /**
     * Rows per page. Omit for a single un-paginated page. Client-side: the
     * whole array is already in memory, there is no second request.
     */
    pageSize?: number;
    className?: string;
}

/** Status-chip tones. Exported for pages that render a status outside a table. */
export const badgeVariants = cva('inline-flex rounded-md px-1.5 py-0.5 text-xs font-medium', {
    variants: {
        tone: {
            success: 'bg-success/10 text-success',
            warning: 'bg-warning/10 text-warning',
            neutral: 'bg-muted-foreground/10 text-muted-foreground',
            destructive: 'bg-destructive/10 text-destructive',
        },
    },
    defaultVariants: {
        tone: 'neutral',
    },
});

type BadgeTone = 'success' | 'warning' | 'neutral' | 'destructive';

const BADGE_TONE: Record<string, BadgeTone> = {
    active: 'success',
    live: 'success',
    pending: 'warning',
    scheduled: 'warning',
    inactive: 'neutral',
    failed: 'destructive',
};

/** Cell alignment, shared by the header cell and the body cell. */
const cellVariants = cva('px-4 py-2.5', {
    variants: {
        align: {
            left: 'text-left',
            right: 'text-right',
        },
        role: {
            head: 'text-xs font-semibold uppercase tracking-wide text-muted-foreground',
            body: 'text-foreground',
        },
    },
    compoundVariants: [{ align: 'right', role: 'body', class: 'tabular-nums' }],
    defaultVariants: {
        align: 'left',
        role: 'body',
    },
});

/**
 * The sort control inside a header cell.
 *
 * `font: inherit` and `color: inherit` come from the base layer in index.css,
 * so this inherits the header treatment above rather than restating it. That
 * is what keeps a sortable column pixel-identical to a plain one until the
 * user actually sorts it.
 */
const sortButtonVariants = cva(
    cn(
        'group inline-flex w-full cursor-pointer items-center gap-1 border-0 bg-transparent p-0',
        'transition-colors hover:text-foreground',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1'
    ),
    {
        variants: {
            align: {
                left: 'justify-start',
                right: 'flex-row-reverse justify-start',
            },
        },
        defaultVariants: { align: 'left' },
    }
);

type IndexedRow = { row: Record<string, unknown>; index: number };

/** Locale-stable comparison. `numeric` puts site-2 before site-10. */
const COLLATOR = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

function isBlank(value: unknown): boolean {
    return value === null || value === undefined || value === '';
}

function compareValues(a: unknown, b: unknown, format: TableColumn['format']): number {
    if (format === 'number') {
        const left = Number(a);
        const right = Number(b);
        if (Number.isFinite(left) && Number.isFinite(right)) return left - right;
        // A stray non-numeric value falls through to text rather than becoming
        // NaN and scrambling the whole column.
    }
    return COLLATOR.compare(String(a), String(b));
}

function sortRows(
    decorated: readonly IndexedRow[],
    column: TableColumn,
    direction: 'asc' | 'desc'
): IndexedRow[] {
    const factor = direction === 'asc' ? 1 : -1;
    return [...decorated].sort((a, b) => {
        const left = a.row[column.key];
        const right = b.row[column.key];
        const leftBlank = isBlank(left);
        const rightBlank = isBlank(right);
        // Blanks sink whichever way the column is sorted, so flipping the
        // direction never fills the first screen with empty cells.
        if (leftBlank || rightBlank) {
            if (leftBlank && rightBlank) return a.index - b.index;
            return leftBlank ? 1 : -1;
        }
        const delta = compareValues(left, right, column.format);
        // Ties keep the order the API returned, so the same data and the same
        // sort always put the same rows in the same seats.
        return delta !== 0 ? delta * factor : a.index - b.index;
    });
}

/** Drops a defaultSort naming a column that is missing or has not opted in. */
function normaliseSort(
    defaultSort: TableSort | undefined,
    columns: readonly TableColumn[]
): TableSort | null {
    if (!defaultSort) return null;
    const column = columns.find((candidate) => candidate.key === defaultSort.key);
    return column?.sortable ? defaultSort : null;
}

function Cell({ column, value }: Readonly<{ column: TableColumn; value: unknown }>) {
    if (column.format === 'badge') {
        const key = String(value ?? '').toLowerCase();
        return (
            <span className={badgeVariants({ tone: BADGE_TONE[key] ?? BADGE_TONE.inactive })}>
                {String(value ?? '')}
            </span>
        );
    }
    if (column.format === 'number') {
        const numeric = Number(value);
        return <>{Number.isFinite(numeric) ? numeric.toLocaleString('en-US') : String(value ?? '')}</>;
    }
    return <>{String(value ?? '')}</>;
}

/**
 * Read-only data table with opt-in sorting and pagination.
 *
 * Both are client-side over the rows already fetched, and both are opt-in from
 * the manifest (`columns[].sortable`, `defaultSort`, `pageSize`) rather than on
 * by default, so a table's behaviour stays readable from its own block. A table
 * that opts into neither renders exactly the markup it did before they existed.
 *
 * Still intentionally absent: row selection, bulk actions, CSV export,
 * filtering, column visibility, expandable rows and virtualisation. See
 * `.github/skills/ui-table/SKILL.md` for what to say when asked for those.
 *
 * No Radix here on purpose: a semantic `<table>` is already the accessible
 * primitive, and Radix ships no table.
 */
export function DataTable({
    title,
    columns,
    rows,
    loading = false,
    error,
    emptyMessage = 'No records to display',
    caption,
    defaultSort,
    pageSize,
    className,
}: Readonly<DataTableProps>) {
    const [sort, setSort] = React.useState<TableSort | null>(() =>
        normaliseSort(defaultSort, columns)
    );
    const [page, setPage] = React.useState(0);

    const decorated = React.useMemo<IndexedRow[]>(
        () => rows.map((row, index) => ({ row, index })),
        [rows]
    );

    const sortColumn = sort ? columns.find((column) => column.key === sort.key) : undefined;
    const ordered = React.useMemo(
        () =>
            sort && sortColumn?.sortable ? sortRows(decorated, sortColumn, sort.direction) : decorated,
        [decorated, sort, sortColumn]
    );

    const paginated = typeof pageSize === 'number' && pageSize > 0;
    const totalPages = paginated ? Math.max(1, Math.ceil(ordered.length / pageSize)) : 1;
    // Clamped during render, not in an effect: a refetch can shrink the array
    // under us, and an effect would paint one empty page before correcting it.
    const currentPage = Math.min(page, totalPages - 1);
    const start = paginated ? currentPage * pageSize : 0;
    const visible = paginated ? ordered.slice(start, start + pageSize) : ordered;

    function toggleSort(column: TableColumn) {
        // A new sort re-shuffles every row, so staying on page 4 would show the
        // user results they never asked to be near.
        setPage(0);
        setSort((current) =>
            current?.key === column.key
                ? { key: column.key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
                : { key: column.key, direction: 'asc' }
        );
    }

    if (error) return <EmptyState tone="error" title="Could not load data" description={error} />;

    if (loading) {
        return (
            <Surface className={cn('p-5', className)}>
                <div
                    role="status"
                    aria-live="polite"
                    className="space-y-2.5"
                    data-testid="table-loading"
                >
                    <span className="sr-only">Loading</span>
                    {[0, 1, 2, 3].map((row) => (
                        <div key={row} className="h-8 animate-pulse rounded-md bg-accent" />
                    ))}
                </div>
            </Surface>
        );
    }

    // A table with no columns cannot render meaningfully — say so rather than
    // throwing on columns[0] below.
    if (columns.length === 0) {
        return <EmptyState tone="error" title="Table has no columns" />;
    }

    if (rows.length === 0) return <EmptyState title={emptyMessage} />;

    return (
        <Surface className={cn('overflow-hidden', className)}>
            {title && (
                <div className="border-b border-border px-4 py-3">
                    <h2 className="text-sm font-semibold text-foreground">{title}</h2>
                </div>
            )}
            <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm" data-testid="data-table">
                    {caption && <caption className="sr-only">{caption}</caption>}
                    <thead>
                        <tr className="border-b border-border bg-accent">
                            {columns.map((column) => {
                                const align = column.align === 'right' ? 'right' : 'left';
                                const activeSort = sort?.key === column.key ? sort : null;
                                let ariaSort: 'ascending' | 'descending' | 'none' | undefined;
                                if (column.sortable) {
                                    if (!activeSort) ariaSort = 'none';
                                    else {
                                        ariaSort =
                                            activeSort.direction === 'asc' ? 'ascending' : 'descending';
                                    }
                                }
                                return (
                                    <th
                                        key={column.key}
                                        scope="col"
                                        aria-sort={ariaSort}
                                        className={cellVariants({ align, role: 'head' })}
                                    >
                                        {column.sortable ? (
                                            <button
                                                type="button"
                                                onClick={() => toggleSort(column)}
                                                className={sortButtonVariants({ align })}
                                            >
                                                {column.label}
                                                <Icon
                                                    name={
                                                        activeSort?.direction === 'desc'
                                                            ? 'ChevronDown'
                                                            : 'ChevronUp'
                                                    }
                                                    size={12}
                                                    className={cn(
                                                        'shrink-0 transition-opacity',
                                                        activeSort
                                                            ? 'opacity-100'
                                                            : 'opacity-0 group-hover:opacity-60'
                                                    )}
                                                />
                                            </button>
                                        ) : (
                                            column.label
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {visible.map(({ row, index }) => (
                            <tr
                                // Keyed by the row's position in the API response, not by
                                // its position on screen, so sorting and paging move the
                                // rows rather than rewriting the ones already mounted.
                                key={index}
                                className="border-b border-border last:border-0 hover:bg-accent"
                            >
                                {columns.map((column) => (
                                    <td
                                        key={column.key}
                                        className={cellVariants({
                                            align: column.align === 'right' ? 'right' : 'left',
                                            role: 'body',
                                        })}
                                    >
                                        <Cell column={column} value={row[column.key]} />
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {paginated && ordered.length > pageSize && (
                <nav
                    aria-label="Table pagination"
                    data-testid="table-pagination"
                    className="flex items-center justify-between gap-4 border-t border-border px-4 py-2.5"
                >
                    <p aria-live="polite" className="text-xs text-muted-foreground">
                        {`${start + 1}-${start + visible.length} of ${ordered.length}`}
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                            disabled={currentPage === 0}
                            onClick={() => setPage(currentPage - 1)}
                        >
                            <Icon name="ChevronLeft" size={14} />
                            Previous
                        </button>
                        <button
                            type="button"
                            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                            disabled={currentPage >= totalPages - 1}
                            onClick={() => setPage(currentPage + 1)}
                        >
                            Next
                            <Icon name="ChevronRight" size={14} />
                        </button>
                    </div>
                </nav>
            )}
        </Surface>
    );
}
