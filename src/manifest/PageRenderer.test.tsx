import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const navigateMock = vi.fn();

vi.mock('react-router', async (importOriginal) => {
    const actual = await importOriginal<typeof import('react-router')>();
    return { ...actual, useNavigate: () => navigateMock };
});

vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => ({ t: (key: string) => key }),
    useLocale: () => ({ locale: 'en', changeLocale: vi.fn() }),
}));

import { MemoryRouter } from 'react-router';
import { PageRenderer, regionsFor } from './PageRenderer';
import type { LayoutType, PageSpec } from './types';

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

function renderPage(page: PageSpec) {
    return render(<PageRenderer page={page} />, { wrapper: Wrapper });
}

const STACK_PAGE: PageSpec = {
    id: 'home',
    route: '/',
    title: 'Home',
    description: 'The landing page.',
    iconName: 'Home',
    layout: {
        type: 'stack',
        regions: {
            main: [
                { type: 'section', title: 'Main section', description: 'In the main region.' },
            ],
        },
    },
};

function twoColumnPage(type: LayoutType): PageSpec {
    return {
        id: 'split',
        route: '/split',
        title: 'Split',
        iconName: 'Layers',
        layout: {
            type,
            regions: {
                left: [{ type: 'section', title: 'Left section' }],
                right: [{ type: 'section', title: 'Right section' }],
            },
        },
    };
}

describe('PageRenderer', () => {
    beforeEach(() => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(JSON.stringify({}), {
                        status: 200,
                        headers: { 'content-type': 'application/json' },
                    }),
            ),
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('renders a stack page with its header and main region', () => {
        renderPage(STACK_PAGE);

        const page = screen.getByTestId('page-home');
        expect(page).toHaveAttribute('data-layout', 'stack');
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Home');
        expect(screen.getByText('The landing page.')).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Main section');
        expect(screen.getByText('In the main region.')).toBeInTheDocument();
    });

    it('renders nothing for an empty or absent region', () => {
        renderPage({
            id: 'bare',
            route: '/bare',
            title: 'Bare',
            iconName: 'Box',
            layout: { type: 'stack', regions: { main: [] } },
        });

        expect(screen.getByTestId('page-bare')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    });

    it.each([
        'two-column-60-40',
        'two-column-50-50',
        'two-column-70-30',
    ] as const)('renders %s with a left and a right region', (type) => {
        renderPage(twoColumnPage(type));

        const page = screen.getByTestId('page-split');
        expect(page).toHaveAttribute('data-layout', type);

        const headings = screen.getAllByRole('heading', { level: 2 });
        expect(headings.map((h) => h.textContent)).toEqual(['Left section', 'Right section']);
    });

    it('renders page actions and navigates on click', async () => {
        const user = userEvent.setup();

        renderPage({
            ...STACK_PAGE,
            actions: [
                { id: 'new', label: 'New request', iconName: 'Plus', variant: 'primary', href: '/requests' },
                { id: 'noop', label: 'No link' },
            ],
        });

        const action = screen.getByRole('button', { name: 'New request' });
        expect(action).toHaveClass('bg-primary');

        await user.click(action);
        expect(navigateMock).toHaveBeenCalledWith('/requests');

        await user.click(screen.getByRole('button', { name: 'No link' }));
        expect(navigateMock).toHaveBeenCalledTimes(1);
    });

    it('renders no actions when the page declares none', () => {
        renderPage(STACK_PAGE);

        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    it('renders a registered bespoke page for component: "SettingsPage"', () => {
        renderPage({
            id: 'settings',
            route: '/settings',
            title: 'Settings',
            iconName: 'Settings',
            component: 'SettingsPage',
        });

        expect(screen.getByTestId('settings-page')).toBeInTheDocument();
        expect(screen.queryByTestId('page-settings')).not.toBeInTheDocument();
    });

    it('renders the error EmptyState for an unregistered component name', () => {
        renderPage({
            id: 'ghost',
            route: '/ghost',
            title: 'Ghost',
            iconName: 'Box',
            component: 'NotRegisteredPage',
        });

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('Unknown page component');
        expect(alert).toHaveTextContent(
            '"NotRegisteredPage" is not registered in src/manifest/bespokePages.ts.',
        );
    });

    it('renders the error EmptyState when a page has neither layout nor component', () => {
        renderPage({ id: 'empty', route: '/empty', title: 'Empty', iconName: 'Box' });

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('Page has no layout');
        expect(alert).toHaveTextContent('Page "empty" declares neither a layout nor a component.');
    });

    it('prefers the bespoke component over a layout when both are present', () => {
        renderPage({ ...STACK_PAGE, component: 'SettingsPage' });

        expect(screen.getByTestId('settings-page')).toBeInTheDocument();
        expect(screen.queryByTestId('page-home')).not.toBeInTheDocument();
    });
});

describe('regionsFor', () => {
    it('reports the single region of a stack layout', () => {
        expect(regionsFor('stack')).toEqual(['main']);
    });

    it.each(['two-column-60-40', 'two-column-50-50', 'two-column-70-30'] as const)(
        'reports both regions of %s',
        (type) => {
            expect(regionsFor(type)).toEqual(['left', 'right']);
        },
    );
});
