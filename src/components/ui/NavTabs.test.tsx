import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NavTabs, type NavTabItem } from './NavTabs';

const ITEMS: NavTabItem[] = [
    { id: 'home', label: 'Home', href: '/app', iconName: 'Home', active: true },
    { id: 'settings', label: 'Settings', href: '/app/settings', iconName: 'Settings' },
];

describe('NavTabs', () => {
    it('renders a labelled nav landmark with one link per item', () => {
        render(<NavTabs items={ITEMS} onNavigate={vi.fn()} ariaLabel="App pages" />);

        expect(screen.getByRole('navigation', { name: 'App pages' })).toBeInTheDocument();
        expect(screen.getAllByRole('link')).toHaveLength(2);
        expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/app');
        expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
            'href',
            '/app/settings'
        );
    });

    it('marks only the active item with aria-current', () => {
        render(<NavTabs items={ITEMS} onNavigate={vi.fn()} ariaLabel="App pages" />);

        expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'Settings' })).not.toHaveAttribute('aria-current');
    });

    it('applies the active variant class to the current item only', () => {
        render(<NavTabs items={ITEMS} onNavigate={vi.fn()} ariaLabel="App pages" />);

        expect(screen.getByRole('link', { name: 'Home' })).toHaveClass('border-primary');
        expect(screen.getByRole('link', { name: 'Settings' })).toHaveClass('border-transparent');
    });

    it('routes client-side on a plain click and suppresses the browser navigation', async () => {
        const onNavigate = vi.fn();
        const user = userEvent.setup();
        render(<NavTabs items={ITEMS} onNavigate={onNavigate} ariaLabel="App pages" />);

        await user.click(screen.getByRole('link', { name: 'Settings' }));

        expect(onNavigate).toHaveBeenCalledExactlyOnceWith('/app/settings');
    });

    it('leaves modified clicks to the browser so new-tab still works', async () => {
        const onNavigate = vi.fn();
        const user = userEvent.setup();
        render(<NavTabs items={ITEMS} onNavigate={onNavigate} ariaLabel="App pages" />);

        await user.keyboard('{Meta>}');
        await user.click(screen.getByRole('link', { name: 'Settings' }));
        await user.keyboard('{/Meta}');

        expect(onNavigate).not.toHaveBeenCalled();
    });

    it('renders nothing when there are no items', () => {
        const { container } = render(
            <NavTabs items={[]} onNavigate={vi.fn()} ariaLabel="App pages" />
        );

        expect(container).toBeEmptyDOMElement();
    });
});
