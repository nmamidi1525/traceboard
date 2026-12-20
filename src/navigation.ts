import manifest from './app.manifest.json';
import type { AppManifest, PageSpec } from './manifest/types';

/**
 * Navigation and routing are DERIVED, never hand-maintained.
 *
 * `src/app.manifest.json` is the single source of truth for what pages exist.
 * Adding a page there gives you a route (standalone and embedded) and a
 * sidebar entry in both render modes — no four-file edit, nothing to forget.
 * This is what lets the ui-composer agent add a page by writing one JSON
 * object.
 */

export const APP_MANIFEST = manifest as unknown as AppManifest;

/** Route prefix the Global Shell mounts this app under when embedded. */
export const HOST_SHELL_ROUTE = '/traceboard';

/** i18n domain for this app's message catalogs. */
export const I18N_DOMAIN = 'traceboard';

/** Sidebar section label, shared by the standalone sidebar and the host shell. */
export const NAV_GROUP_LABEL = 'Applications';

export interface NavItem {
    id: string;
    label: string;
    /** App-relative path, always starting with "/". "/" is the index route. */
    path: string;
    iconName: string;
}

export const PAGES: readonly PageSpec[] = APP_MANIFEST.pages;

export const NAV_ITEMS: readonly NavItem[] = PAGES.filter((page) => page.showInNav !== false).map(
    (page) => ({ id: page.id, label: page.title, path: page.route, iconName: page.iconName })
);

/** Looks up a page by its manifest id. */
export function pageById(id: string): PageSpec | undefined {
    return PAGES.find((page) => page.id === id);
}

/**
 * Builds the absolute href for a path.
 *
 * @param path     - App-relative path from the manifest.
 * @param embedded - true when running inside the Global Shell.
 */
export function navHref(path: string, embedded: boolean): string {
    if (!embedded) return path;
    if (path === '/') return HOST_SHELL_ROUTE;
    return `${HOST_SHELL_ROUTE}${path}`;
}

/**
 * True when `pathname` is the active route for `path`.
 *
 * The index route ("/") only matches exactly; every other route also matches
 * its own sub-paths so a nested detail page keeps the parent item highlighted.
 */
export function isNavItemActive(path: string, pathname: string, embedded: boolean): boolean {
    const href = navHref(path, embedded);
    const normalised = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
    const target = href.length > 1 ? href.replace(/\/$/, '') : href;

    if (path === '/') return normalised === target || normalised === '';
    return normalised === target || normalised.startsWith(`${target}/`);
}

/** Strips the leading slash for use as a React Router child route path. */
export function childRoutePath(route: string): string {
    return route === '/' ? '' : route.replace(/^\//, '');
}

/** Router basename when hosted under a subpath (GitHub Pages). Empty = '/'. */
const APP_BASENAME = (import.meta.env.VITE_BASENAME ?? '').replace(/\/$/, '');

/**
 * Resolves a static asset path (e.g. "/logo.svg") against the base path the app
 * is served from. On GitHub Pages the app lives under /traceboard/, so a bare
 * "/logo.svg" would resolve against the origin root and 404. Mirrors the router
 * basename so assets and deep links agree.
 */
export function assetHref(path: string): string {
    const normalised = path.startsWith('/') ? path : `/${path}`;
    return APP_BASENAME === '' ? normalised : `${APP_BASENAME}${normalised}`;
}
