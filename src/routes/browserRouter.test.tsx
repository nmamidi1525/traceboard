import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@gradera/platform-sdk/shell', () => ({
    ShellLayout: ({ children }: { children: ReactNode }) => (
        <div data-testid="shell-layout">{children}</div>
    ),
    mapShellNavGroupsToSidebar: (groups: unknown) => groups,
}));

vi.mock('@gradera/platform-sdk/i18n', () => ({
    useTranslations: () => ({ t: (key: string) => key }),
    useLocale: () => ({ locale: 'en', changeLocale: vi.fn() }),
}));

import { router } from './browserRouter';
import { AppLayout } from '../layout/AppLayout';
import { NotFoundPage } from '../pages/NotFoundPage';
import { PageRenderer } from '../manifest/PageRenderer';
import { PAGES, childRoutePath } from '../navigation';

type RouteObject = (typeof router)['routes'][number];

const rootRoute = router.routes[0];
const children = (rootRoute.children ?? []) as RouteObject[];

function elementOf(route: RouteObject): ReactElement {
    return route.element as ReactElement;
}

describe('browserRouter', () => {
    it('mounts a single "/" layout route rendering AppLayout', () => {
        expect(router.routes).toHaveLength(1);
        expect(rootRoute.path).toBe('/');
        expect(elementOf(rootRoute).type).toBe(AppLayout);
    });

    it('derives one child route from every manifest page, plus a catch-all', () => {
        expect(children).toHaveLength(PAGES.length + 1);
    });

    it('maps the "/" page onto the index route', () => {
        const indexPage = PAGES.find((page) => page.route === '/');
        expect(indexPage).toBeDefined();

        const indexRoutes = children.filter((child) => child.index === true);
        expect(indexRoutes).toHaveLength(1);
        expect(indexRoutes[0].path).toBeUndefined();

        const element = elementOf(indexRoutes[0]);
        expect(element.type).toBe(PageRenderer);
        expect((element.props as { page: unknown }).page).toBe(indexPage);
    });

    it.each(PAGES.filter((page) => page.route !== '/').map((page) => [page.route, page] as const))(
        'registers a child route for %s',
        (route, page) => {
            const child = children.find((candidate) => candidate.path === childRoutePath(route));

            expect(child, `no route for ${route}`).toBeDefined();
            expect(child!.index).toBeUndefined();

            const element = elementOf(child!);
            expect(element.type).toBe(PageRenderer);
            expect((element.props as { page: unknown }).page).toBe(page);
        },
    );

    it('registers child paths without a leading slash', () => {
        for (const child of children) {
            if (child.path === undefined) continue;
            expect(child.path.startsWith('/')).toBe(false);
        }
    });

    it('renders the standalone NotFound page from the catch-all, and puts it last', () => {
        const catchAll = children.at(-1)!;

        expect(catchAll.path).toBe('*');
        expect(elementOf(catchAll).type).toBe(NotFoundPage);
        expect(children.filter((child) => child.path === '*')).toHaveLength(1);
    });

    it('does not redirect the catch-all — standalone owns its own 404', () => {
        const catchAll = children.at(-1)!;

        // In embedded mode routes/index.tsx redirects instead; the two modes
        // deliberately differ, so assert the standalone table really renders a page.
        expect(elementOf(catchAll).type).not.toBe(PageRenderer);
        expect(elementOf(catchAll).type).toBe(NotFoundPage);
    });

    it('registers no duplicate child paths', () => {
        const paths = children.map((child) => child.path ?? '<index>');

        expect(new Set(paths).size).toBe(paths.length);
    });
});
