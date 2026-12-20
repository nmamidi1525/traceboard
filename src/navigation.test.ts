import { describe, expect, it } from 'vitest';
import {
    APP_MANIFEST,
    HOST_SHELL_ROUTE,
    I18N_DOMAIN,
    NAV_GROUP_LABEL,
    NAV_ITEMS,
    PAGES,
    assetHref,
    childRoutePath,
    isNavItemActive,
    navHref,
    pageById,
} from './navigation';
import { ICON_NAMES } from './components/ui';

describe('manifest-derived constants', () => {
    it('exposes the manifest pages as PAGES', () => {
        expect(PAGES).toBe(APP_MANIFEST.pages);
        expect(PAGES.length).toBeGreaterThan(0);
    });

    it('exposes the skeleton substitutions untouched', () => {
        expect(HOST_SHELL_ROUTE).toBe('/traceboard');
        expect(I18N_DOMAIN).toBe('traceboard');
        expect(NAV_GROUP_LABEL).toBe('Applications');
    });
});

describe('NAV_ITEMS', () => {
    it('derives one entry per page from the manifest', () => {
        expect(NAV_ITEMS.map((item) => item.id)).toEqual(
            PAGES.filter((page) => page.showInNav !== false).map((page) => page.id),
        );
    });

    it('copies the label, path and icon straight off the page', () => {
        for (const item of NAV_ITEMS) {
            const page = pageById(item.id);
            expect(page).toBeDefined();
            expect(item.label).toBe(page?.title);
            expect(item.path).toBe(page?.route);
            expect(item.iconName).toBe(page?.iconName);
        }
    });

    it('excludes any page that opts out with showInNav: false', () => {
        const hidden = PAGES.filter((page) => page.showInNav === false).map((page) => page.id);

        for (const id of hidden) {
            expect(NAV_ITEMS.map((item) => item.id)).not.toContain(id);
        }
        expect(NAV_ITEMS).toHaveLength(PAGES.length - hidden.length);
    });

    it('uses an icon that exists in the UI-kit registry', () => {
        for (const item of NAV_ITEMS) {
            expect(ICON_NAMES, `unknown icon: ${item.iconName}`).toContain(item.iconName);
        }
    });

    it('has a unique id and a unique route per page', () => {
        const ids = PAGES.map((page) => page.id);
        const routes = PAGES.map((page) => page.route);

        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(routes).size).toBe(routes.length);
    });

    it('gives every path a leading slash', () => {
        for (const item of NAV_ITEMS) {
            expect(item.path.startsWith('/')).toBe(true);
        }
    });

    it('contains exactly one index route', () => {
        expect(PAGES.filter((page) => page.route === '/')).toHaveLength(1);
    });
});

describe('pageById', () => {
    it('finds a page declared in the manifest', () => {
        const first = PAGES[0];

        expect(pageById(first.id)).toBe(first);
    });

    it('returns undefined for an unknown id', () => {
        expect(pageById('no-such-page')).toBeUndefined();
    });
});

describe('navHref', () => {
    it('returns the app-relative path when standalone', () => {
        expect(navHref('/', false)).toBe('/');
        expect(navHref('/services', false)).toBe('/services');
    });

    it('maps the index route onto the host shell prefix when embedded', () => {
        expect(navHref('/', true)).toBe(HOST_SHELL_ROUTE);
    });

    it('prefixes every other route with the host shell route when embedded', () => {
        expect(navHref('/services', true)).toBe(`${HOST_SHELL_ROUTE}/services`);
        expect(navHref('/settings', true)).toBe(`${HOST_SHELL_ROUTE}/settings`);
    });
});

describe('isNavItemActive', () => {
    it('matches the index route only exactly', () => {
        expect(isNavItemActive('/', '/', false)).toBe(true);
        expect(isNavItemActive('/', '', false)).toBe(true);
        expect(isNavItemActive('/', '/services', false)).toBe(false);
        expect(isNavItemActive('/', '/services/SVC-1042', false)).toBe(false);
    });

    it('matches a route exactly', () => {
        expect(isNavItemActive('/services', '/services', false)).toBe(true);
    });

    it('matches a sub-path so a detail page keeps the parent highlighted', () => {
        expect(isNavItemActive('/services', '/services/SVC-1042', false)).toBe(true);
        expect(isNavItemActive('/services', '/services/SVC-1042/edit', false)).toBe(true);
    });

    it('does not match a sibling route that merely shares a prefix', () => {
        expect(isNavItemActive('/services', '/services-archive', false)).toBe(false);
        expect(isNavItemActive('/settings', '/services', false)).toBe(false);
    });

    it('ignores a trailing slash on the pathname', () => {
        expect(isNavItemActive('/services', '/services/', false)).toBe(true);
        expect(isNavItemActive('/', '/', false)).toBe(true);
    });

    it('matches against the host shell prefix when embedded', () => {
        expect(isNavItemActive('/services', `${HOST_SHELL_ROUTE}/services`, true)).toBe(true);
        expect(isNavItemActive('/services', `${HOST_SHELL_ROUTE}/services/SVC-1042`, true)).toBe(
            true,
        );
        expect(isNavItemActive('/services', '/services', true)).toBe(false);
    });

    it('matches the embedded index route on the bare prefix only', () => {
        expect(isNavItemActive('/', HOST_SHELL_ROUTE, true)).toBe(true);
        expect(isNavItemActive('/', `${HOST_SHELL_ROUTE}/services`, true)).toBe(false);
    });

    it('marks at most one manifest nav item active for a given pathname', () => {
        for (const item of NAV_ITEMS) {
            const active = NAV_ITEMS.filter((candidate) =>
                isNavItemActive(candidate.path, item.path, false),
            );
            expect(active.map((a) => a.id)).toEqual([item.id]);
        }
    });
});

describe('childRoutePath', () => {
    it('turns the index route into an empty path', () => {
        expect(childRoutePath('/')).toBe('');
    });

    it('strips the leading slash from every other route', () => {
        expect(childRoutePath('/services')).toBe('services');
        expect(childRoutePath('/settings')).toBe('settings');
    });

    it('strips only the leading slash of a nested route', () => {
        expect(childRoutePath('/services/detail')).toBe('services/detail');
    });

    it('produces a usable child path for every manifest route', () => {
        for (const page of PAGES) {
            expect(childRoutePath(page.route).startsWith('/')).toBe(false);
        }
    });
});

describe('assetHref', () => {
    it('returns the path unchanged when there is no base path', () => {
        // VITE_BASENAME is undefined in the test environment, so the asset base
        // is '' and the app is served from the origin root.
        expect(assetHref('/logo.svg')).toBe('/logo.svg');
    });

    it('normalises a leading slash so concatenation never double-slashes', () => {
        expect(assetHref('logo.svg')).toBe('/logo.svg');
    });
});
