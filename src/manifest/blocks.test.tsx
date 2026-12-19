import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BlockRenderer, formatBound, selectPath } from './blocks';
import type { Block, CardGridBlock, FormBlock, SectionBlock, TableBlock } from './types';

// ── unit: the two pure helpers every binding goes through ────────────────────

describe('selectPath', () => {
    it('returns the whole source when no path is given', () => {
        const source = { a: 1 };
        expect(selectPath(source)).toBe(source);
        expect(selectPath(source, '')).toBe(source);
    });

    it('reads a top-level key', () => {
        expect(selectPath({ total: 7 }, 'total')).toBe(7);
    });

    it('reads a nested path', () => {
        expect(selectPath({ summary: { activeServices: 1284 } }, 'summary.activeServices')).toBe(1284);
    });

    it('returns undefined for a missing key', () => {
        expect(selectPath({ summary: {} }, 'summary.nope')).toBeUndefined();
    });

    it('returns undefined for a missing intermediate segment without throwing', () => {
        expect(selectPath({ a: 1 }, 'nope.deeper.still')).toBeUndefined();
    });

    it('returns undefined when the source is null or a primitive', () => {
        expect(selectPath(null, 'a')).toBeUndefined();
        expect(selectPath(42, 'a')).toBeUndefined();
        expect(selectPath(undefined, 'a')).toBeUndefined();
    });

    it('returns a null leaf as null', () => {
        expect(selectPath({ a: null }, 'a')).toBeNull();
    });

    it('reads through an array by index', () => {
        expect(selectPath({ items: ['x', 'y'] }, 'items.1')).toBe('y');
    });

    it('returns the array itself for an array-valued path', () => {
        expect(selectPath({ services: [{ id: 'a' }] }, 'services')).toEqual([{ id: 'a' }]);
    });
});

describe('formatBound', () => {
    it('renders an em dash for undefined and null', () => {
        expect(formatBound(undefined)).toBe('—');
        expect(formatBound(null)).toBe('—');
        expect(formatBound(undefined, 'number')).toBe('—');
        expect(formatBound(null, 'count')).toBe('—');
    });

    it('stringifies by default', () => {
        expect(formatBound('99.97')).toBe('99.97');
        expect(formatBound(42)).toBe('42');
        expect(formatBound(false)).toBe('false');
        expect(formatBound(0)).toBe('0');
    });

    it('stringifies explicitly for the text format', () => {
        expect(formatBound(99.97, 'text')).toBe('99.97');
    });

    it('locale-formats numbers', () => {
        expect(formatBound(1284, 'number')).toBe('1,284');
        expect(formatBound('9417', 'number')).toBe('9,417');
        expect(formatBound(0, 'number')).toBe('0');
    });

    it('renders an em dash for a non-numeric value in the number format', () => {
        expect(formatBound('not a number', 'number')).toBe('—');
        expect(formatBound({}, 'number')).toBe('—');
    });

    it('counts array members', () => {
        expect(formatBound([1, 2, 3], 'count')).toBe('3');
        expect(formatBound([], 'count')).toBe('0');
    });

    it('renders an em dash when counting a non-array', () => {
        expect(formatBound({ a: 1 }, 'count')).toBe('—');
        expect(formatBound('nope', 'count')).toBe('—');
    });
});

// ── integration: blocks rendered through the dispatcher ──────────────────────

const DASHBOARD = {
    summary: { activeServices: 1284, activeSessions: 9417, uptimePercent: 99.97 },
};

const SERVICES = {
    services: [
        { id: 'SVC-1042', name: 'Cedar Ridge', status: 'Live', subscribers: 214 },
        { id: 'SVC-1051', name: 'Magnolia Court', status: 'Failed', subscribers: 0 },
    ],
};

function jsonResponse(body: unknown) {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
    });
}

/** Throwaway client per render so no test can observe another test's cache. */
function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return (
        <MemoryRouter>
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        </MemoryRouter>
    );
}

function renderBlock(block: Block) {
    return render(<BlockRenderer block={block} />, { wrapper: Wrapper });
}

describe('BlockRenderer', () => {
    beforeEach(() => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: RequestInfo | URL) => {
                const url = String(input);
                if (url.includes('dashboard-summary')) return jsonResponse(DASHBOARD);
                if (url.includes('services')) return jsonResponse(SERVICES);
                return jsonResponse({ status: 'accepted' });
            }),
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('renders a cardGrid and resolves a bound metric from the endpoint', async () => {
        const block: CardGridBlock = {
            type: 'cardGrid',
            columns: 2,
            cards: [
                {
                    id: 'active-services',
                    title: 'Active services',
                    iconName: 'Signal',
                    metricLabel: 'services live',
                    binding: {
                        endpoint: 'dashboard-summary',
                        select: 'summary.activeServices',
                        format: 'number',
                    },
                },
                { id: 'static', title: 'Static card', metric: '7' },
            ],
        };

        renderBlock(block);

        expect(screen.getByTestId('card-grid')).toHaveClass('sm:grid-cols-2');
        expect(screen.getByText('Active services')).toBeInTheDocument();
        expect(screen.getByText('7')).toBeInTheDocument();

        await waitFor(() => expect(screen.getByText('1,284')).toBeInTheDocument());
        expect(screen.getByText('services live')).toBeInTheDocument();
    });

    it('renders the error EmptyState for a card bound to an unknown endpoint', async () => {
        const block: CardGridBlock = {
            type: 'cardGrid',
            columns: 1,
            cards: [
                {
                    id: 'broken',
                    title: 'Broken card',
                    binding: { endpoint: 'not-in-the-catalog', select: 'a.b' },
                },
            ],
        };

        renderBlock(block);

        await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
        expect(screen.getByRole('alert')).toHaveTextContent('Unknown endpoint');
        expect(screen.getByRole('alert')).toHaveTextContent(
            '"not-in-the-catalog" is not declared in src/api/api-catalog.json.',
        );
    });

    it('renders card actions as buttons', () => {
        const block: CardGridBlock = {
            type: 'cardGrid',
            columns: 1,
            cards: [
                {
                    id: 'with-action',
                    title: 'With action',
                    metric: '1',
                    actions: [{ id: 'view', label: 'View all', iconName: 'Layers', href: '/services' }],
                },
            ],
        };

        renderBlock(block);

        expect(screen.getByRole('button', { name: 'View all' })).toBeInTheDocument();
    });

    it('renders a table and maps the selected rows onto the columns', async () => {
        const block: TableBlock = {
            type: 'table',
            title: 'Provisioned services',
            binding: { endpoint: 'service-catalog', select: 'services' },
            columns: [
                { key: 'id', label: 'Service ID' },
                { key: 'name', label: 'Account' },
                { key: 'status', label: 'Status', format: 'badge' },
                { key: 'subscribers', label: 'Subscribers', align: 'right', format: 'number' },
            ],
            emptyMessage: 'No services provisioned yet',
        };

        renderBlock(block);

        await waitFor(() => expect(screen.getByTestId('data-table')).toBeInTheDocument());

        expect(screen.getByText('SVC-1042')).toBeInTheDocument();
        expect(screen.getByText('Cedar Ridge')).toBeInTheDocument();
        expect(screen.getByText('Magnolia Court')).toBeInTheDocument();
        expect(screen.getByText('Live')).toBeInTheDocument();
        expect(screen.getByText('214')).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Provisioned services');
    });

    it('renders the error EmptyState for a table bound to an unknown endpoint', () => {
        const block: TableBlock = {
            type: 'table',
            binding: { endpoint: 'not-in-the-catalog' },
            columns: [{ key: 'id', label: 'ID' }],
        };

        renderBlock(block);

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('Unknown endpoint');
        expect(alert).toHaveTextContent('"not-in-the-catalog" is not declared in src/api/api-catalog.json.');
        expect(screen.queryByTestId('data-table')).not.toBeInTheDocument();
    });

    it('shows the empty message when the bound selection is not an array', async () => {
        const block: TableBlock = {
            type: 'table',
            binding: { endpoint: 'dashboard-summary', select: 'summary' },
            columns: [{ key: 'id', label: 'ID' }],
            emptyMessage: 'Nothing to show',
        };

        renderBlock(block);

        await waitFor(() => expect(screen.getByText('Nothing to show')).toBeInTheDocument());
    });

    it('renders a form from its field specs', async () => {
        const block: FormBlock = {
            type: 'form',
            title: 'New provisioning request',
            description: 'Submitted to the provisioning queue.',
            columns: 2,
            fields: [
                { name: 'siteName', label: 'Site name', type: 'text', required: true },
                { name: 'contactEmail', label: 'Site contact email', type: 'email', required: true },
                {
                    name: 'plan',
                    label: 'Plan',
                    type: 'select',
                    options: [{ value: 'fiber-1g', label: 'Fiber 1G' }],
                },
            ],
            submit: {
                endpoint: 'provisioning-requests',
                method: 'POST',
                label: 'Submit request',
                successMessage: 'Request submitted.',
            },
        };

        renderBlock(block);

        expect(screen.getByTestId('app-form')).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('New provisioning request');
        expect(screen.getByLabelText(/Site name/)).toBeInTheDocument();
        // The select field is a Radix trigger button, still label-associated
        // through the same htmlFor/id pair a native <select> used.
        expect(screen.getByLabelText('Plan')).toHaveAttribute('role', 'combobox');
        expect(screen.getByRole('button', { name: 'Submit request' })).toBeDisabled();
    });

    it('renders the error EmptyState for a form bound to an unknown endpoint', () => {
        const block: FormBlock = {
            type: 'form',
            title: 'Broken form',
            fields: [{ name: 'a', label: 'A', type: 'text' }],
            submit: { endpoint: 'not-in-the-catalog', label: 'Send' },
        };

        renderBlock(block);

        expect(screen.getByRole('alert')).toHaveTextContent('Unknown endpoint');
        expect(screen.queryByTestId('app-form')).not.toBeInTheDocument();
    });

    it('renders a section heading with its description', () => {
        const block: SectionBlock = {
            type: 'section',
            title: 'Queue status',
            description: 'Live counters from the provisioning service.',
        };

        renderBlock(block);

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Queue status');
        expect(screen.getByText('Live counters from the provisioning service.')).toBeInTheDocument();
    });

    it('renders a section without a description', () => {
        renderBlock({ type: 'section', title: 'Queue status' });

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Queue status');
        expect(document.querySelectorAll('p')).toHaveLength(0);
    });
});
