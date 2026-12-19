import { createBrowserRouter } from 'react-router';
import { AppLayout } from '../layout/AppLayout';
import { NotFoundPage } from '../pages/NotFoundPage';
import { PageRenderer } from '../manifest/PageRenderer';
import { PAGES, childRoutePath } from '../navigation';

/**
 * React Router v7 browser router — STANDALONE mode only.
 *
 * Routes are generated from `src/app.manifest.json`, so the route table can
 * never drift from the navigation or from the pages that actually exist.
 * `AppLayout` is the layout route (TopBar + Sidebar). Used by
 * `bootstrap.tsx` / `AuthenticatedApp.tsx`.
 *
 * When embedded in the Global Shell, `routes/index.tsx` is used instead — the
 * shell already provides a router context and the chrome, so this file's
 * RouterProvider must never mount there (React Router v7 throws on a nested
 * RouterProvider).
 */
export const router = createBrowserRouter([
    {
        path: '/',
        element: <AppLayout />,
        children: [
            ...PAGES.map((page) =>
                page.route === '/'
                    ? { index: true as const, element: <PageRenderer page={page} /> }
                    : { path: childRoutePath(page.route), element: <PageRenderer page={page} /> }
            ),
            { path: '*', element: <NotFoundPage /> },
        ],
    },
], { basename: import.meta.env.VITE_BASENAME || '/' });
