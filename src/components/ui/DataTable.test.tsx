import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DataTable, type TableColumn } from './DataTable';

const COLUMNS: TableColumn[] = [
    { key: 'id', label: 'Service ID' },
    { key: 'name', label: 'Account' },
    { key: 'status', label: 'Status', format: 'badge' },
    { key: 'subscribers', label: 'Subscribers', align: 'right', format: 'number' },
];

const ROWS = [
    { id: 'SVC-1042', name: 'Cedar Ridge', status: 'Live', subscribers: 1840 },
    { id: 'SVC-1051', name: 'Magnolia Court', status: 'Failed', subscribers: 0 },
];

describe('DataTable', () => {
    it('renders a polite loading skeleton', () => {
        render(<DataTable columns={COLUMNS} rows={[]} loading />);

        const status = screen.getByRole('status');
        expect(status).toHaveAttribute('aria-live', 'polite');
        expect(status).toHaveTextContent('Loading');
        expect(screen.queryByTestId('data-table')).not.toBeInTheDocument();
        expect(screen.queryByTestId('empty-state')).not.toBeInTheDocument();
    });

    it('renders an error state that takes precedence over loading', () => {
        render(<DataTable columns={COLUMNS} rows={[]} loading error="[api] 500 Server Error" />);

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('Could not load data');
        expect(alert).toHaveTextContent('[api] 500 Server Error');
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('renders the default empty message', () => {
        render(<DataTable columns={COLUMNS} rows={[]} />);

        expect(screen.getByText('No records to display')).toBeInTheDocument();
        expect(screen.queryByTestId('data-table')).not.toBeInTheDocument();
    });

    it('renders a custom empty message', () => {
        render(<DataTable columns={COLUMNS} rows={[]} emptyMessage="No services provisioned yet" />);

        expect(screen.getByTestId('empty-state')).toHaveTextContent('No services provisioned yet');
    });

    it('renders a header row and one row per record', () => {
        render(<DataTable columns={COLUMNS} rows={ROWS} />);

        const table = screen.getByTestId('data-table');
        expect(within(table).getAllByRole('columnheader')).toHaveLength(4);
        expect(within(table).getAllByRole('row')).toHaveLength(3); // header + 2 rows
        expect(screen.getByText('Cedar Ridge')).toBeInTheDocument();
        expect(screen.getByText('Magnolia Court')).toBeInTheDocument();
    });

    it('locale-formats number columns', () => {
        render(<DataTable columns={COLUMNS} rows={ROWS} />);

        expect(screen.getByText('1,840')).toBeInTheDocument();
        expect(screen.getByText('0')).toBeInTheDocument();
    });

    it('falls back to the raw value for a non-numeric number cell', () => {
        render(
            <DataTable
                columns={[{ key: 'count', label: 'Count', format: 'number' }]}
                rows={[{ count: 'n/a' }]}
            />,
        );

        expect(screen.getByText('n/a')).toBeInTheDocument();
    });

    it('renders badges with a tone per status and a fallback tone', () => {
        render(
            <DataTable
                columns={[{ key: 'status', label: 'Status', format: 'badge' }]}
                rows={[{ status: 'Live' }, { status: 'Failed' }, { status: 'Provisioning' }]}
            />,
        );

        expect(screen.getByText('Live')).toHaveClass('text-success');
        expect(screen.getByText('Failed')).toHaveClass('text-destructive');
        // Unknown statuses fall back to the neutral tone rather than going unstyled.
        expect(screen.getByText('Provisioning')).toHaveClass('text-muted-foreground');
    });

    it('right-aligns the columns that ask for it and left-aligns the rest', () => {
        render(<DataTable columns={COLUMNS} rows={ROWS} />);

        const table = screen.getByTestId('data-table');
        const headers = within(table).getAllByRole('columnheader');
        expect(headers[0]).toHaveClass('text-left');
        expect(headers[3]).toHaveClass('text-right');

        const firstRow = within(table).getAllByRole('row')[1];
        const cells = within(firstRow).getAllByRole('cell');
        expect(cells[0]).toHaveClass('text-left');
        expect(cells[3]).toHaveClass('text-right');
        expect(cells[3]).toHaveClass('tabular-nums');
    });

    it('renders a screen-reader caption', () => {
        const { container } = render(
            <DataTable columns={COLUMNS} rows={ROWS} caption="Provisioned services" />,
        );

        const caption = container.querySelector('caption');
        expect(caption).toHaveTextContent('Provisioned services');
        expect(caption).toHaveClass('sr-only');
    });

    it('omits the caption when none is given', () => {
        const { container } = render(<DataTable columns={COLUMNS} rows={ROWS} />);

        expect(container.querySelector('caption')).toBeNull();
    });

    it('renders the visible title when supplied', () => {
        render(<DataTable title="Provisioned services" columns={COLUMNS} rows={ROWS} />);

        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Provisioned services');
    });

    it('renders an empty string for a null or missing cell value', () => {
        render(
            <DataTable
                columns={[
                    { key: 'a', label: 'A' },
                    { key: 'b', label: 'B', format: 'badge' },
                ]}
                rows={[{ a: null }]}
            />,
        );

        const cells = screen.getAllByRole('cell');
        expect(cells[0].textContent).toBe('');
        expect(cells[1].textContent).toBe('');
    });
});

// ── sorting ──────────────────────────────────────────────────────────────────

const SORTABLE: TableColumn[] = [
    { key: 'id', label: 'Service ID', sortable: true },
    { key: 'name', label: 'Account', sortable: true },
    { key: 'plan', label: 'Plan' },
    { key: 'subscribers', label: 'Subscribers', align: 'right', format: 'number', sortable: true },
];

const SORT_ROWS = [
    { id: 'SVC-9', name: 'Cedar Ridge', plan: 'Fiber 1G', subscribers: 120 },
    { id: 'SVC-10', name: 'Aspen Grove', plan: 'Fiber 500M', subscribers: 9 },
    { id: 'SVC-2', name: 'Birch Point', plan: 'Fiber 1G', subscribers: 1840 },
];

/** Visible cell text for one column, top to bottom. */
function columnText(columnIndex: number): string[] {
    const table = screen.getByTestId('data-table');
    return within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[columnIndex].textContent ?? '');
}

describe('DataTable sorting', () => {
    it('renders a sort control only on the columns that opt in', () => {
        render(<DataTable columns={SORTABLE} rows={SORT_ROWS} />);

        expect(screen.getByRole('button', { name: 'Service ID' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Plan' })).not.toBeInTheDocument();
    });

    it('marks sortable headers aria-sort="none" until one is used', () => {
        render(<DataTable columns={SORTABLE} rows={SORT_ROWS} />);

        const headers = within(screen.getByTestId('data-table')).getAllByRole('columnheader');
        expect(headers[0]).toHaveAttribute('aria-sort', 'none');
        // A column that did not opt in carries no aria-sort at all, rather than
        // announcing itself as sortable-but-unsorted.
        expect(headers[2]).not.toHaveAttribute('aria-sort');
    });

    it('leaves rows in API order until a sort is applied', () => {
        render(<DataTable columns={SORTABLE} rows={SORT_ROWS} />);

        expect(columnText(1)).toEqual(['Cedar Ridge', 'Aspen Grove', 'Birch Point']);
    });

    it('sorts ascending on the first click and flips on the second', async () => {
        const user = userEvent.setup();
        render(<DataTable columns={SORTABLE} rows={SORT_ROWS} />);

        await user.click(screen.getByRole('button', { name: 'Account' }));
        expect(columnText(1)).toEqual(['Aspen Grove', 'Birch Point', 'Cedar Ridge']);
        expect(within(screen.getByTestId('data-table')).getAllByRole('columnheader')[1]).toHaveAttribute(
            'aria-sort',
            'ascending',
        );

        await user.click(screen.getByRole('button', { name: 'Account' }));
        expect(columnText(1)).toEqual(['Cedar Ridge', 'Birch Point', 'Aspen Grove']);
        expect(within(screen.getByTestId('data-table')).getAllByRole('columnheader')[1]).toHaveAttribute(
            'aria-sort',
            'descending',
        );
    });

    it('starts a newly chosen column at ascending and releases the previous one', async () => {
        const user = userEvent.setup();
        render(<DataTable columns={SORTABLE} rows={SORT_ROWS} />);

        await user.click(screen.getByRole('button', { name: 'Account' }));
        await user.click(screen.getByRole('button', { name: 'Account' })); // now descending
        await user.click(screen.getByRole('button', { name: 'Subscribers' }));

        const headers = within(screen.getByTestId('data-table')).getAllByRole('columnheader');
        expect(headers[1]).toHaveAttribute('aria-sort', 'none');
        expect(headers[3]).toHaveAttribute('aria-sort', 'ascending');
    });

    it('sorts a number column numerically, not lexically', async () => {
        const user = userEvent.setup();
        render(<DataTable columns={SORTABLE} rows={SORT_ROWS} />);

        await user.click(screen.getByRole('button', { name: 'Subscribers' }));

        // Lexically this would be 120, 1840, 9.
        expect(columnText(3)).toEqual(['9', '120', '1,840']);
    });

    it('sorts text naturally, so id-2 comes before id-10', async () => {
        const user = userEvent.setup();
        render(<DataTable columns={SORTABLE} rows={SORT_ROWS} />);

        await user.click(screen.getByRole('button', { name: 'Service ID' }));

        expect(columnText(0)).toEqual(['SVC-2', 'SVC-9', 'SVC-10']);
    });

    it('sinks blank cells to the bottom in both directions', async () => {
        const user = userEvent.setup();
        const columns: TableColumn[] = [{ key: 'name', label: 'Account', sortable: true }];
        render(
            <DataTable
                columns={columns}
                rows={[{ name: 'Cedar' }, { name: null }, { name: 'Aspen' }, { name: '' }]}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'Account' }));
        expect(columnText(0)).toEqual(['Aspen', 'Cedar', '', '']);

        await user.click(screen.getByRole('button', { name: 'Account' }));
        expect(columnText(0)).toEqual(['Cedar', 'Aspen', '', '']);
    });

    it('keeps API order between ties, so the sort is stable', async () => {
        const user = userEvent.setup();
        const columns: TableColumn[] = [
            { key: 'plan', label: 'Plan', sortable: true },
            { key: 'name', label: 'Account' },
        ];
        render(
            <DataTable
                columns={columns}
                rows={[
                    { plan: 'Fiber 1G', name: 'Cedar' },
                    { plan: 'Fiber 1G', name: 'Aspen' },
                    { plan: 'Fiber 1G', name: 'Birch' },
                ]}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'Plan' }));

        expect(columnText(1)).toEqual(['Cedar', 'Aspen', 'Birch']);
    });

    it('applies defaultSort on first render', () => {
        render(
            <DataTable
                columns={SORTABLE}
                rows={SORT_ROWS}
                defaultSort={{ key: 'subscribers', direction: 'desc' }}
            />,
        );

        expect(columnText(3)).toEqual(['1,840', '120', '9']);
        expect(within(screen.getByTestId('data-table')).getAllByRole('columnheader')[3]).toHaveAttribute(
            'aria-sort',
            'descending',
        );
    });

    it('ignores a defaultSort naming a column that did not opt in', () => {
        render(
            <DataTable columns={SORTABLE} rows={SORT_ROWS} defaultSort={{ key: 'plan', direction: 'asc' }} />,
        );

        expect(columnText(1)).toEqual(['Cedar Ridge', 'Aspen Grove', 'Birch Point']);
    });

    it('ignores a defaultSort naming a column that does not exist', () => {
        render(
            <DataTable
                columns={SORTABLE}
                rows={SORT_ROWS}
                defaultSort={{ key: 'nope', direction: 'asc' }}
            />,
        );

        expect(columnText(1)).toEqual(['Cedar Ridge', 'Aspen Grove', 'Birch Point']);
    });
});

// ── pagination ───────────────────────────────────────────────────────────────

const PAGE_COLUMNS: TableColumn[] = [
    { key: 'id', label: 'Service ID' },
    { key: 'n', label: 'Order', align: 'right', format: 'number', sortable: true },
];

/** 7 rows, ids SVC-01..SVC-07, `n` counting down so sorting visibly reorders. */
const PAGE_ROWS = Array.from({ length: 7 }, (_, i) => ({
    id: `SVC-0${i + 1}`,
    n: 7 - i,
}));

describe('DataTable pagination', () => {
    it('renders no pager when the rows fit one page', () => {
        render(<DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS} pageSize={10} />);

        expect(screen.queryByTestId('table-pagination')).not.toBeInTheDocument();
        expect(columnText(0)).toHaveLength(7);
    });

    it('renders every row when pageSize is omitted', () => {
        render(<DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS} />);

        expect(screen.queryByTestId('table-pagination')).not.toBeInTheDocument();
        expect(columnText(0)).toHaveLength(7);
    });

    it('shows one page of rows and a polite range', () => {
        render(<DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS} pageSize={3} />);

        expect(columnText(0)).toEqual(['SVC-01', 'SVC-02', 'SVC-03']);
        const pager = screen.getByTestId('table-pagination');
        expect(within(pager).getByText('1-3 of 7')).toHaveAttribute('aria-live', 'polite');
    });

    it('walks forward and back, and reports a short last page correctly', async () => {
        const user = userEvent.setup();
        render(<DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS} pageSize={3} />);

        await user.click(screen.getByRole('button', { name: /next/i }));
        expect(columnText(0)).toEqual(['SVC-04', 'SVC-05', 'SVC-06']);
        expect(screen.getByText('4-6 of 7')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /next/i }));
        expect(columnText(0)).toEqual(['SVC-07']);
        expect(screen.getByText('7-7 of 7')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /previous/i }));
        expect(screen.getByText('4-6 of 7')).toBeInTheDocument();
    });

    it('disables the pager buttons at each end', async () => {
        const user = userEvent.setup();
        render(<DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS} pageSize={3} />);

        expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled();
        expect(screen.getByRole('button', { name: /next/i })).toBeEnabled();

        await user.click(screen.getByRole('button', { name: /next/i }));
        await user.click(screen.getByRole('button', { name: /next/i }));

        expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
        expect(screen.getByRole('button', { name: /previous/i })).toBeEnabled();
    });

    it('paginates the sorted order, not the API order', async () => {
        const user = userEvent.setup();
        render(<DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS} pageSize={3} />);

        await user.click(screen.getByRole('button', { name: 'Order' }));

        // n ascending is 1..7, which is the ids reversed.
        expect(columnText(0)).toEqual(['SVC-07', 'SVC-06', 'SVC-05']);
    });

    it('returns to the first page when the sort changes', async () => {
        const user = userEvent.setup();
        render(<DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS} pageSize={3} />);

        await user.click(screen.getByRole('button', { name: /next/i }));
        expect(screen.getByText('4-6 of 7')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Order' }));

        expect(screen.getByText('1-3 of 7')).toBeInTheDocument();
    });

    it('clamps onto the last page when a refetch shrinks the rows', async () => {
        const user = userEvent.setup();
        const { rerender } = render(
            <DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS} pageSize={3} />,
        );

        await user.click(screen.getByRole('button', { name: /next/i }));
        await user.click(screen.getByRole('button', { name: /next/i }));
        expect(screen.getByText('7-7 of 7')).toBeInTheDocument();

        rerender(<DataTable columns={PAGE_COLUMNS} rows={PAGE_ROWS.slice(0, 4)} pageSize={3} />);

        // Not a blank page: the view falls back to the last page that exists.
        expect(screen.getByText('4-4 of 4')).toBeInTheDocument();
        expect(columnText(0)).toEqual(['SVC-04']);
    });
});

describe('DataTable opt-in guarantee', () => {
    it('adds no chrome when a table opts into neither sorting nor pagination', () => {
        const { container } = render(<DataTable title="Provisioned services" columns={COLUMNS} rows={ROWS} />);

        // The point of making both features opt-in: an existing table's markup
        // must not change just because the component learned new tricks.
        expect(container.querySelector('button')).toBeNull();
        expect(container.querySelector('[aria-sort]')).toBeNull();
        expect(container.querySelector('nav')).toBeNull();

        const header = within(screen.getByTestId('data-table')).getAllByRole('columnheader')[0];
        expect(header.children).toHaveLength(0);
        expect(header.textContent).toBe('Service ID');
    });
});
