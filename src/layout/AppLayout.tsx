import React from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { ShellLayout, mapShellNavGroupsToSidebar } from '@gradera/platform-sdk/shell';
import '@gradera/platform-sdk/shell/styles.css';

import { NAV_GROUP_LABEL, NAV_ITEMS, assetHref, isNavItemActive, navHref } from '../navigation';
import { DEFAULT_NAV_ICON, NAV_ICONS } from './navIcons';
import { useShellApi } from '../shell-api';

/**
 * Standalone application chrome.
 *
 * Renders the same TopBar + Sidebar the Platform Global Shell uses (via
 * `ShellLayout` from `@gradera/platform-sdk/shell`) so this SPA looks identical
 * whether a user opens it on its own hostname or inside the shell.
 *
 * The sidebar is built from `src/app.manifest.json` by way of `NAV_ITEMS`, so
 * a page added to the manifest appears here with no edit to this file.
 *
 * IMPORTANT: this component is rendered ONLY in standalone mode. When the shell
 * loads this app as a Module Federation remote, the shell already renders
 * ShellLayout — mounting a second one would nest two TopBars and fight over the
 * `data-theme` attribute on <html>.
 */
export function AppLayout() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const shellApi = useShellApi();

    const navGroups = React.useMemo(
        () => [
            {
                id: 'traceboard-main',
                label: NAV_GROUP_LABEL,
                items: NAV_ITEMS.map((item) => ({
                    id: item.id,
                    label: item.label,
                    href: navHref(item.path, false),
                    iconName: item.iconName,
                    active: isNavItemActive(item.path, pathname, false),
                })),
            },
        ],
        [pathname]
    );

    const sidebarGroups = mapShellNavGroupsToSidebar(navGroups, NAV_ICONS, {
        defaultIcon: DEFAULT_NAV_ICON,
    });

    const profileName = shellApi.profile?.name ?? shellApi.profile?.email ?? 'User';

    return (
        <ShellLayout
            defaultSidebarOpen
            topBar={{
                logo: {
                    src: assetHref('/logo.svg'),
                    alt: 'TraceBoard',
                    renderImage: ({ src }: { src: string }) => (
                        <div className="flex items-center gap-2">
                            <img src={src} alt="" aria-hidden="true" width={28} height={28} />
                            <span className="whitespace-nowrap text-[15px] font-semibold">
                                TraceBoard
                            </span>
                        </div>
                    ),
                },
                showThemeToggle: true,
                profile: {
                    name: profileName,
                    menuItems: [
                        { id: 'settings', label: 'Settings', onClick: () => navigate('/settings') },
                    ],
                },
            }}
            sidebar={{
                groups: sidebarGroups,
                navIconById: NAV_ICONS,
                defaultNavIcon: DEFAULT_NAV_ICON,
            }}
        >
            {/* Renders the matched manifest page. */}
            <Outlet />
        </ShellLayout>
    );
}
