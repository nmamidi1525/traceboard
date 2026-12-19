import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, normalize } from 'node:path';

import { defineConfig, loadEnv } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

// ─────────────────────────────────────────────────────────────────────────────
// Fixture write middleware — DEV ONLY.
//
// The demo fixtures in public/ are static files, and static middleware answers
// GET/HEAD only. Without this, the provisioning form's POST returns 405 and the
// form shows an error instead of its success banner.
//
// This answers any non-GET request under /api/ with the matching fixture, after
// a short delay so the submit button's busy state is actually visible.
//
// It exists purely so the fixtures behave like an API. Point
// src/api/api-catalog.json at a real service and this never runs — it only
// handles paths that resolve to a file inside public/api/.
// ─────────────────────────────────────────────────────────────────────────────
type DevMiddleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

const FIXTURE_LATENCY_MS = 600;

// Permissive CORS for the dev server. The Global Shell runs on its own port, so
// once this app is embedded every request the browser makes into this server is
// cross-origin: remoteEntry.js, the chunks behind it, and the demo fixtures
// under /api/. Declared once and applied in two places so the two cannot drift.
// The production equivalent lives in docker/nginx.conf.
const DEV_CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
} as const;

const fixtureWriteMiddleware: DevMiddleware = (req, res, next) => {
    const method = req.method ?? 'GET';
    if (method === 'GET' || method === 'HEAD') return next();
    // OPTIONS must fall through to the CORS handler. Answering the preflight
    // here would return the fixture body without the Access-Control headers,
    // and the browser would reject the POST that follows.
    if (method === 'OPTIONS') return next();

    const pathname = (req.url ?? '').split('?')[0];
    if (!pathname.startsWith('/api/') || !pathname.endsWith('.json')) return next();

    // normalize() collapses any ../ before we touch the filesystem.
    const fixturePath = join(process.cwd(), 'public', normalize(pathname));
    if (!fixturePath.startsWith(join(process.cwd(), 'public', 'api'))) return next();
    if (!existsSync(fixturePath)) return next();

    // Drain the request body so the client sees a clean round trip.
    req.resume();
    req.on('end', () => {
        setTimeout(() => {
            res.statusCode = 200;
            // setupMiddlewares unshifts this ahead of rsbuild's own header
            // middleware and the response ends here, so `server.headers` never
            // gets a chance to run. Set them by hand or the embedded shell's
            // POST is blocked even though its preflight passed.
            for (const [name, value] of Object.entries(DEV_CORS_HEADERS)) {
                res.setHeader(name, value);
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(readFileSync(fixturePath, 'utf8'));
            console.log(`[fixtures] ${method} ${pathname} -> 200`);
        }, FIXTURE_LATENCY_MS);
    });
};

export default defineConfig(({ envMode }) => {
    const { parsed: fileEnv = {} } = loadEnv({ mode: envMode ?? 'production', cwd: process.cwd() });
    const isProd = envMode === 'production';

    // process.env wins over .env files so a Docker `ARG`/`ENV` pair and a shell
    // override (`pnpm demo`) both reach the bundle. Reading only loadEnv()
    // would silently ignore the build args set in build-deploy.yml.
    const env: Record<string, string | undefined> = { ...fileEnv, ...process.env };

    return {
        tools: {
  postcss: (opts) => {
    opts.postcssOptions = (loaderContext: { resourcePath: string }) => ({
      config: false,
      plugins: loaderContext.resourcePath.includes('node_modules')
        ? [autoprefixer()]
        : [tailwindcss(), autoprefixer()],
    });
  },
},
        plugins: [
            pluginReact(),
            // ─────────────────────────────────────────────────────────────────────
            // This is a STANDALONE SPA first — it owns a full page at
            // https://app.example.com with its own layout, router and auth.
            //
            // It ALSO publishes a Module Federation remote entry so the Platform
            // Global Shell can mount it at /traceboard without an
            // iframe. The shell discovers the remoteEntry.js URL from the Platform
            // Registry at boot — this repo's CI self-registers after every deploy.
            //
            // One codebase, two render modes:
            //   standalone → src/bootstrap.tsx  (ShellLayout owned by this app)
            //   embedded   → src/Console.tsx (shell owns the chrome)
            // ─────────────────────────────────────────────────────────────────────
            pluginModuleFederation({
                // Remote name — the host shell references this as the import prefix:
                //   const Remote = React.lazy(() => import('traceboard/Console'));
                name: 'traceboard',

                // Entry file name fetched by the host at runtime.
                filename: 'remoteEntry.js',

                exposes: {
                    // The single surface the host shell lazy-loads.
                    // Host usage:
                    //   const RemoteConsole = React.lazy(
                    //     () => import('traceboard/Console')
                    //   );
                    //   <RemoteConsole shellApi={shellApiInstance} />
                    './Console': './src/Console.tsx',
                },

                shared: {
                    // Must be singletons — only one copy of React may exist in the browser
                    // when the shell has several remotes loaded at once.
                    react: { singleton: true, requiredVersion: '^19.0.0', eager: true },
                    'react-dom': { singleton: true, requiredVersion: '^19.0.0', eager: true },
                    // Eager required: the exposed entry imports react-router at top level.
                    // Without it, MF calls loadShareSync before an async boundary exists
                    // → RUNTIME-006 blank remote.
                    'react-router': { singleton: true, requiredVersion: '^7.0.0', eager: true },
                    // @gradera/platform-sdk and its sub-paths must ALL be singletons.
                    // Sub-path imports (e.g. /i18n, /shell) are separate modules to the MF
                    // runtime — declaring only the root is not enough. /i18n carries
                    // LocalizationContext (createContext); two copies means
                    // MicroAppNamespaceProvider sees a different context object than the
                    // shell's LocalizationProvider and useLocalizationContext() is undefined.
                    '@gradera/platform-sdk': { singleton: true, requiredVersion: '^1.2.3' },
                    '@gradera/platform-sdk/i18n': { singleton: true, requiredVersion: '^1.2.3', eager: true },
                    '@gradera/platform-sdk/shell': { singleton: true, requiredVersion: '^1.2.3', eager: true },
                    // Auth0 singleton — when embedded, the shell's Auth0Provider context is
                    // reused; Auth0ShellProvider in bootstrap.tsx only runs standalone.
                    '@auth0/auth0-react': { singleton: true, requiredVersion: '^2.2.4' },
                    // TanStack Query holds a QueryClientProvider context. Sharing it as a
                    // singleton keeps one cache when embedded next to other remotes.
                    '@tanstack/react-query': { singleton: true, requiredVersion: '^5.0.0' },
                },

                // Disable type generation — avoids tsc errors from test/config files.
                dts: false,
            }),
        ],

        source: {
            entry: {
                index: './src/main.tsx',
            },
            define: {
                // Backend REST API base URL — baked in at build time.
                // Override via .env.local for local dev:  VITE_API_BASE_URL=http://localhost:4000
                'import.meta.env.VITE_API_BASE_URL': JSON.stringify(
                    env['VITE_API_BASE_URL'] ?? ''
                ),

                // Auth0 — used in standalone mode. When embedded in the shell the shell
                // owns the session and these are ignored. Client IDs and domains are
                // public values for SPAs (not secrets), so defaults are safe to bake in.
                'import.meta.env.VITE_AUTH0_DOMAIN': JSON.stringify(
                    env['VITE_AUTH0_DOMAIN'] ?? ''
                ),
                'import.meta.env.VITE_AUTH0_CLIENT_ID': JSON.stringify(
                    env['VITE_AUTH0_CLIENT_ID'] ?? ''
                ),
                'import.meta.env.VITE_AUTH0_AUDIENCE': JSON.stringify(
                    env['VITE_AUTH0_AUDIENCE'] ?? ''
                ),
                // Router basename for subpath hosting (GitHub Pages: /traceboard/).
                'import.meta.env.VITE_BASENAME': JSON.stringify(env['VITE_BASENAME'] ?? ''),
            },
        },

        output: {
            // When embedded, the shell requests chunks under /traceboard/;
            // nginx also serves this app standalone from / on its own hostname, and the
            // /traceboard/assets/ alias below covers both.
            // Local dev keeps 'auto' so chunks resolve from the dev server origin
            // (e.g. :3100).
            assetPrefix: isProd ? '/traceboard/' : 'auto',
            injectStyles: true,
            sourceMap: {
                js: 'source-map',
                css: false,
            },
            distPath: {
                js: 'assets',
                css: 'assets',
                image: 'assets',
                font: 'assets',
                media: 'assets',
            },
            target: 'web',
        },

        resolve: {
            alias: {
                // Matches tsconfig paths and components.json, so anything
                // produced by `npx shadcn@latest add ...` resolves unchanged.
                '@': './src',
            },
        },

        html: {
            template: './index.html',
        },

        dev: {
            setupMiddlewares: [
                (middlewares: { unshift: (fn: DevMiddleware) => void }) => {
                    // unshift: must run before the static handler, which would
                    // otherwise 405 the request.
                    middlewares.unshift(fixtureWriteMiddleware);
                },
            ],
        },

        server: {
            port: 3100,
            // CORS must be enabled so the host shell (different port) can load
            // remoteEntry.js, and so the OPTIONS preflight in front of a fixture
            // POST is answered 204 rather than falling through to the router.
            cors: true,
            // `cors: true` covers the origin only. The fixture writes send
            // Content-Type and Authorization, which are not simple headers, so
            // the allow-list has to be explicit.
            headers: { ...DEV_CORS_HEADERS },
            // Standalone SPA deep links (e.g. /settings) must fall back to index.html.
            historyApiFallback: true,
        },

        preview: {
            port: 3100,
        },
    };
});
