import { Navigate, Route, Routes } from 'react-router';
import { PageRenderer } from '../manifest/PageRenderer';
import { PAGES, childRoutePath } from '../navigation';

/**
 * Route tree for EMBEDDED mode — this app running inside the Global Shell.
 *
 * Generated from the same `src/app.manifest.json` as the standalone router, so
 * the two can never fall out of sync. The shell mounts this remote at
 * `/traceboard/*`, and React Router matches these paths
 * relative to that prefix.
 *
 * No layout route here: the shell already renders ShellLayout (TopBar +
 * Sidebar). Mounting AppLayout as well would nest two shells.
 *
 * Do NOT wrap in <RouterProvider> — the shell already provides a router
 * context and a second RouterProvider throws in React Router v7.
 */
export function EmbeddedRoutes() {
    return (
        <Routes>
            {PAGES.map((page) =>
                page.route === '/' ? (
                    <Route key={page.id} index element={<PageRenderer page={page} />} />
                ) : (
                    <Route
                        key={page.id}
                        path={childRoutePath(page.route)}
                        element={<PageRenderer page={page} />}
                    />
                )
            )}
            <Route path="*" element={<Navigate to="." replace />} />
        </Routes>
    );
}
