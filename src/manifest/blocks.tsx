import { useNavigate } from 'react-router';
import { AppCard, AppForm, CardGrid, DataTable, EmptyState } from '../components/ui';
import { resolveEndpoint } from '../api/apiCatalog';
import { useApiMutation, useApiQuery } from '../api/useApiQuery';
import type {
    ActionSpec,
    Binding,
    Block,
    CardGridBlock,
    FormBlock,
    SectionBlock,
    TableBlock,
} from './types';

/**
 * Block dispatch — the only place a manifest block becomes React.
 *
 * Every branch renders a component from src/components/ui. There is no
 * className, no inline style and no layout decision in this file beyond
 * choosing which component to instantiate. That is what makes regeneration
 * idempotent: the manifest changes, the components never do.
 */

// ── helpers ──────────────────────────────────────────────────────────────────

/** Reads a dot path out of an unknown response body without throwing. */
export function selectPath(source: unknown, path?: string): unknown {
    if (!path) return source;
    return path.split('.').reduce<unknown>((acc, key) => {
        if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
            return (acc as Record<string, unknown>)[key];
        }
        return undefined;
    }, source);
}

/** Formats a bound value the same way everywhere it appears. */
export function formatBound(value: unknown, format: Binding['format'] = 'text'): string {
    if (value === undefined || value === null) return '—';
    if (format === 'count') return Array.isArray(value) ? value.length.toLocaleString('en-US') : '—';
    if (format === 'number') {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? numeric.toLocaleString('en-US') : '—';
    }
    return String(value);
}

function useActionHandlers(actions?: ActionSpec[]) {
    const navigate = useNavigate();
    return (actions ?? []).map((action) => ({
        id: action.id,
        label: action.label,
        iconName: action.iconName,
        variant: action.variant,
        onClick: action.href ? () => navigate(action.href as string) : undefined,
    }));
}

// ── cardGrid ─────────────────────────────────────────────────────────────────

function BoundCard({ card }: Readonly<{ card: CardGridBlock['cards'][number] }>) {
    const endpoint = card.binding ? resolveEndpoint(card.binding.endpoint) : undefined;
    const query = useApiQuery<unknown>(
        ['manifest-card', card.id, card.binding?.endpoint ?? 'static'],
        endpoint?.path ?? '/__unused',
        undefined,
        { enabled: Boolean(endpoint) }
    );

    const actions = useActionHandlers(card.actions);

    // Fail the same way table and form blocks do. Silently showing "—" for a
    // typo'd endpoint hides a real misconfiguration behind a plausible dash.
    if (card.binding && !endpoint) {
        return (
            <EmptyState
                tone="error"
                title="Unknown endpoint"
                description={`"${card.binding.endpoint}" is not declared in src/api/api-catalog.json.`}
            />
        );
    }

    // A bound card shows the live value; an unbound card shows its literal metric.
    let metric = card.metric;
    if (card.binding) {
        if (query.isLoading) metric = '…';
        else if (query.isError) metric = '—';
        else metric = formatBound(selectPath(query.data, card.binding.select), card.binding.format);
    }

    return (
        <AppCard
            title={card.title}
            description={card.description}
            iconName={card.iconName}
            metric={metric}
            metricLabel={card.metricLabel}
            delta={card.delta}
            trend={card.trend}
            actions={actions}
        />
    );
}

function CardGridRenderer({ block }: Readonly<{ block: CardGridBlock }>) {
    return (
        <CardGrid columns={block.columns}>
            {block.cards.map((card) => (
                <BoundCard key={card.id} card={card} />
            ))}
        </CardGrid>
    );
}

// ── table ────────────────────────────────────────────────────────────────────

function TableRenderer({ block }: Readonly<{ block: TableBlock }>) {
    const endpoint = resolveEndpoint(block.binding.endpoint);
    const query = useApiQuery<unknown>(
        ['manifest-table', block.binding.endpoint],
        endpoint?.path ?? '/__unused',
        undefined,
        { enabled: Boolean(endpoint) }
    );

    if (!endpoint) {
        return (
            <EmptyState
                tone="error"
                title="Unknown endpoint"
                description={`"${block.binding.endpoint}" is not declared in src/api/api-catalog.json.`}
            />
        );
    }

    const selected = selectPath(query.data, block.binding.select);
    const rows = Array.isArray(selected) ? (selected as Array<Record<string, unknown>>) : [];

    return (
        <DataTable
            title={block.title}
            columns={block.columns}
            rows={rows}
            loading={query.isLoading}
            error={query.isError ? query.error?.message : undefined}
            emptyMessage={block.emptyMessage}
            caption={block.title}
            defaultSort={block.defaultSort}
            pageSize={block.pageSize}
        />
    );
}

// ── form ─────────────────────────────────────────────────────────────────────

function FormRenderer({ block }: Readonly<{ block: FormBlock }>) {
    const endpoint = resolveEndpoint(block.submit.endpoint);
    const mutation = useApiMutation<unknown, Record<string, string | boolean>>(
        endpoint?.path ?? '/__unused',
        block.submit.method ?? 'POST'
    );

    if (!endpoint) {
        return (
            <EmptyState
                tone="error"
                title="Unknown endpoint"
                description={`"${block.submit.endpoint}" is not declared in src/api/api-catalog.json.`}
            />
        );
    }

    return (
        <AppForm
            title={block.title}
            description={block.description}
            columns={block.columns}
            fields={block.fields}
            submitLabel={block.submit.label}
            busy={mutation.isPending}
            submitError={mutation.isError ? mutation.error?.message : undefined}
            successMessage={mutation.isSuccess ? block.submit.successMessage : undefined}
            onSubmit={(values) => mutation.mutate(values)}
        />
    );
}

// ── section ──────────────────────────────────────────────────────────────────

function SectionRenderer({ block }: Readonly<{ block: SectionBlock }>) {
    return (
        <div>
            <h2 className="text-base font-semibold text-foreground">{block.title}</h2>
            {block.description && (
                <p className="mt-1 text-sm text-muted-foreground">{block.description}</p>
            )}
        </div>
    );
}

// ── dispatch ─────────────────────────────────────────────────────────────────

export function BlockRenderer({ block }: Readonly<{ block: Block }>) {
    switch (block.type) {
        case 'cardGrid':
            return <CardGridRenderer block={block} />;
        case 'table':
            return <TableRenderer block={block} />;
        case 'form':
            return <FormRenderer block={block} />;
        case 'section':
            return <SectionRenderer block={block} />;
        default: {
            // Exhaustiveness guard — adding a block type to types.ts without a
            // renderer branch is a compile error, not a blank page at runtime.
            const exhaustive: never = block;
            return exhaustive;
        }
    }
}
