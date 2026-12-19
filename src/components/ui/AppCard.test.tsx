import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppCard } from './AppCard';

function deltaClassFor(trend: 'up' | 'down' | 'flat'): string {
    const { unmount } = render(<AppCard title="T" metric="42" delta="+1%" trend={trend} />);
    const className = screen.getByText('+1%').className;
    unmount();
    return className;
}

describe('AppCard', () => {
    it('renders a title-only card', () => {
        const { container } = render(<AppCard title="Active services" />);

        expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Active services');
        expect(container.querySelectorAll('button')).toHaveLength(0);
        expect(container.querySelector('svg')).toBeNull();
    });

    it('renders the description when supplied', () => {
        render(<AppCard title="Active services" description="Provisioned and delivering" />);

        expect(screen.getByText('Provisioned and delivering')).toBeInTheDocument();
    });

    it('renders the header icon when iconName is supplied', () => {
        const { container } = render(<AppCard title="Active services" iconName="Signal" />);

        expect(container.querySelector('svg')).not.toBeNull();
    });

    it('renders the metric and its label', () => {
        render(<AppCard title="Sessions" metric="9,417" metricLabel="sessions now" />);

        expect(screen.getByText('9,417')).toBeInTheDocument();
        expect(screen.getByText('sessions now')).toBeInTheDocument();
    });

    it('omits the metric label when there is no metric and no children', () => {
        render(<AppCard title="Sessions" metricLabel="sessions now" />);

        expect(screen.queryByText('sessions now')).not.toBeInTheDocument();
    });

    it('renders a delta only alongside a metric', () => {
        render(<AppCard title="Sessions" delta="+12.4%" trend="up" />);

        expect(screen.queryByText('+12.4%')).not.toBeInTheDocument();
    });

    it.each([
        ['up', 'text-success'],
        ['down', 'text-destructive'],
        ['flat', 'text-muted-foreground'],
    ] as const)('colours the %s delta with %s', (trend, expectedClass) => {
        render(<AppCard title="Sessions" metric="42" delta="+1%" trend={trend} />);

        expect(screen.getByText('+1%')).toHaveClass(expectedClass);
    });

    it('gives up, down and flat visually distinct trend classes', () => {
        const up = deltaClassFor('up');
        const down = deltaClassFor('down');
        const flat = deltaClassFor('flat');

        expect(up).not.toBe(down);
        expect(up).not.toBe(flat);
        expect(down).not.toBe(flat);
    });

    it('defaults an unspecified trend to flat', () => {
        render(<AppCard title="Sessions" metric="42" delta="0" />);

        expect(screen.getByText('0')).toHaveClass('text-muted-foreground');
    });

    it('renders actions as buttons and fires their handlers', async () => {
        const user = userEvent.setup();
        const onView = vi.fn();
        const onArchive = vi.fn();

        render(
            <AppCard
                title="Active services"
                actions={[
                    { id: 'view', label: 'View all', iconName: 'Layers', onClick: onView },
                    { id: 'archive', label: 'Archive', variant: 'danger', onClick: onArchive },
                ]}
            />,
        );

        const buttons = screen.getAllByRole('button');
        expect(buttons).toHaveLength(2);

        await user.click(screen.getByRole('button', { name: 'View all' }));
        await user.click(screen.getByRole('button', { name: 'Archive' }));

        expect(onView).toHaveBeenCalledTimes(1);
        expect(onArchive).toHaveBeenCalledTimes(1);
    });

    it('renders no footer when there are no actions', () => {
        const { container: withNone } = render(<AppCard title="A" actions={[]} />);
        expect(withNone.querySelectorAll('button')).toHaveLength(0);

        const { container: withUndefined } = render(<AppCard title="B" />);
        expect(withUndefined.querySelectorAll('button')).toHaveLength(0);
    });

    it('renders children in the body', () => {
        render(
            <AppCard title="Custom">
                <p>bespoke body</p>
            </AppCard>,
        );

        expect(screen.getByText('bespoke body')).toBeInTheDocument();
    });
});
