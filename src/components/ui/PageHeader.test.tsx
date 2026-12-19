import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
    it('renders the title as the page h1', () => {
        render(<PageHeader title="Services" />);

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Services');
    });

    it('renders the description when supplied', () => {
        render(<PageHeader title="Services" description="Every provisioned service." />);

        expect(screen.getByText('Every provisioned service.')).toBeInTheDocument();
    });

    it('renders no description paragraph when omitted', () => {
        const { container } = render(<PageHeader title="Services" />);

        expect(container.querySelector('p')).toBeNull();
    });

    it('renders no action bar when there are no actions', () => {
        const { container: none } = render(<PageHeader title="Services" />);
        expect(none.querySelectorAll('button')).toHaveLength(0);

        const { container: empty } = render(<PageHeader title="Services" actions={[]} />);
        expect(empty.querySelectorAll('button')).toHaveLength(0);
    });

    it('renders action buttons and fires their handlers', async () => {
        const user = userEvent.setup();
        const onNew = vi.fn();

        render(
            <PageHeader
                title="Services"
                actions={[
                    { id: 'new', label: 'New request', iconName: 'Plus', variant: 'primary', onClick: onNew },
                    { id: 'refresh', label: 'Refresh' },
                ]}
            />,
        );

        expect(screen.getAllByRole('button')).toHaveLength(2);

        const primary = screen.getByRole('button', { name: 'New request' });
        expect(primary).toHaveClass('bg-primary');

        await user.click(primary);
        expect(onNew).toHaveBeenCalledTimes(1);
    });

    it('defaults an action to the secondary variant', () => {
        render(<PageHeader title="Services" actions={[{ id: 'refresh', label: 'Refresh' }]} />);

        expect(screen.getByRole('button', { name: 'Refresh' })).toHaveClass('bg-card');
    });

    it('renders inside a header landmark', () => {
        const { container } = render(<PageHeader title="Services" />);

        expect(container.querySelector('header')).not.toBeNull();
    });
});
