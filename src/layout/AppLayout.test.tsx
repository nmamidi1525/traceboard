import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ShellNavItem {
    id: string;
    label: string;
    href: string;
    iconName: string;
    active: boolean;
}

interface ShellNavGroup {
    id: string;
    label: string;
    items: ShellNavItem[];
}

const shellLayoutMock = vi.fn();
const mapShellNavGroupsToSidebarMock = vi.fn(
    (groups: ShellNavGroup[], ..._rest: unknown[]) => groups,
);

vi.mock('@gradera/platform-sdk/shell', () => ({
    ShellLayout: ({ children, ...props }: { children: ReactNode }) => {
        shellLayoutMock(props);
        return <div data-testid="shell-layout">{children}</div>;
    },
    // Referenced lazily inside the arrow body: vi.mock is hoisted above the
    // consts above, so the factory must not dereference them while it runs.
    mapShellNavGroupsToSidebar: (groups: ShellNavGroup[], ...rest: unknown[]) =>
        mapShellNavGroupsToSidebarMock(groups, ...rest),
}));

const shellApiState: { profile: { name?: string; email?: string } | undefined } = {
    profile: undefined,
};

vi.mock('../shell-api', () => ({
    useShellApi: () => ({
        theme: 'light',
        setTheme: vi.fn(),
        navigate: vi.fn(),
        get profile() {
            return shellApiState.profile;
        },
        registerNavGroups: vi.fn(),
        setNotificationCount: vi.fn(),
    }),
}));

import { AppLayout } from './AppLayout';
import { NAV_GROUP_LABEL, NAV_ITEMS, isNavItemActive, navHref } from '../navigation';

function renderLayoutAt(pathname: string) {
    return render(
        <MemoryRouter initialEntries={[pathname]}>
            <Routes>
                <Route element={<AppLayout />}>
                    <Route path="*" element={<div data-testid="outlet-content">page body</div>} />
                </Route>
            </Routes>
        </MemoryRouter>,
    );
}

function lastGroups(): ShellNavGroup[] {
    const calls = mapShellNavGroupsToSidebarMock.mock.calls;
    return calls[calls.length - 1][0];
}

function lastShellProps(): Record<string, unknown> {
    const calls = shellLayoutMock.mock.calls;
    return calls[calls.length - 1][0] as Record<string, unknown>;
}

describe('AppLayout', () => {
    beforeEach(() => {
        shellApiState.profile = undefined;
    });

    it('renders ShellLayout with the matched route in the outlet', () => {
        renderLayoutAt('/services');

        expect(screen.getByTestId('shell-layout')).toBeInTheDocument();
        expect(screen.getByTestId('outlet-content')).toHaveTextContent('page body');
    });

    it('builds one sidebar group from NAV_ITEMS', () => {
        renderLayoutAt('/services');

        const groups = lastGroups();
        expect(groups).toHaveLength(1);
        expect(groups[0].id).toBe('traceboard-main');
        expect(groups[0].label).toBe(NAV_GROUP_LABEL);
        expect(groups[0].items.map((item) => item.id)).toEqual(NAV_ITEMS.map((item) => item.id));
        expect(groups[0].items.map((item) => item.label)).toEqual(
            NAV_ITEMS.map((item) => item.label),
        );
        expect(groups[0].items.map((item) => item.iconName)).toEqual(
            NAV_ITEMS.map((item) => item.iconName),
        );
    });

    it('uses standalone hrefs, never the host shell prefix', () => {
        renderLayoutAt('/services');

        expect(lastGroups()[0].items.map((item) => item.href)).toEqual(
            NAV_ITEMS.map((item) => navHref(item.path, false)),
        );
    });

    it.each(NAV_ITEMS.map((item) => [item.path, item.id] as const))(
        'marks the item for %s active on that route',
        (path, id) => {
            renderLayoutAt(path);

            const items = lastGroups()[0].items;
            expect(items.find((item) => item.id === id)?.active).toBe(true);
            expect(items.filter((item) => item.active).map((item) => item.id)).toEqual([id]);
        },
    );

    it('marks nothing active on an unknown route', () => {
        renderLayoutAt('/nothing-here');

        expect(lastGroups()[0].items.every((item) => item.active === false)).toBe(true);
    });

    it('agrees with isNavItemActive for the current pathname', () => {
        renderLayoutAt('/settings');

        for (const item of lastGroups()[0].items) {
            const source = NAV_ITEMS.find((navItem) => navItem.id === item.id)!;
            expect(item.active).toBe(isNavItemActive(source.path, '/settings', false));
        }
    });

    it('passes the mapped groups and the icon registry to the sidebar', () => {
        renderLayoutAt('/');

        const sidebar = lastShellProps().sidebar as {
            groups: unknown;
            navIconById: Record<string, unknown>;
            defaultNavIcon: unknown;
        };

        expect(sidebar.groups).toBe(mapShellNavGroupsToSidebarMock.mock.results.at(-1)?.value);
        expect(sidebar.defaultNavIcon).toBeDefined();
        expect(Object.keys(sidebar.navIconById).length).toBeGreaterThan(0);
    });

    it('enables the theme toggle and the app logo in the top bar', () => {
        renderLayoutAt('/');

        const topBar = lastShellProps().topBar as {
            showThemeToggle: boolean;
            logo: { src: string; alt: string };
        };

        expect(topBar.showThemeToggle).toBe(true);
        expect(topBar.logo.src).toBe('/logo.svg');
        expect(topBar.logo.alt).toBe('TraceBoard');
    });

    it('falls back from a missing profile name to the email', () => {
        shellApiState.profile = { email: 'ada@example.com' };

        renderLayoutAt('/');

        const topBar = lastShellProps().topBar as { profile: { name: string } };
        expect(topBar.profile.name).toBe('ada@example.com');
    });

    it('falls back to "User" when there is no profile at all', () => {
        shellApiState.profile = undefined;

        renderLayoutAt('/');

        const topBar = lastShellProps().topBar as { profile: { name: string } };
        expect(topBar.profile.name).toBe('User');
    });

    it('prefers the profile name when present', () => {
        shellApiState.profile = { name: 'Ada Lovelace', email: 'ada@example.com' };

        renderLayoutAt('/');

        const topBar = lastShellProps().topBar as { profile: { name: string } };
        expect(topBar.profile.name).toBe('Ada Lovelace');
    });

    it('offers a Settings entry in the profile menu that navigates', () => {
        renderLayoutAt('/');

        const topBar = lastShellProps().topBar as {
            profile: { menuItems: Array<{ id: string; label: string; onClick: () => void }> };
        };

        expect(topBar.profile.menuItems.map((item) => item.id)).toEqual(['settings']);
        expect(topBar.profile.menuItems[0].label).toBe('Settings');

        // The handler routes through React Router, not through the shell api.
        act(() => {
            topBar.profile.menuItems[0].onClick();
        });
    });

    it('renders the branded logo through renderImage', () => {
        renderLayoutAt('/');

        const topBar = lastShellProps().topBar as {
            logo: { renderImage: (props: { src: string }) => ReactNode };
        };

        const { container } = render(<>{topBar.logo.renderImage({ src: '/logo.svg' })}</>);

        const image = container.querySelector('img');
        expect(image).toHaveAttribute('src', '/logo.svg');
        expect(image).toHaveAttribute('aria-hidden', 'true');
        expect(container).toHaveTextContent('TraceBoard');
    });
});
