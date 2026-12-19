import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': path.join(__dirname, 'src'),
            // Stub SDK shell CSS in tests — the published package may not expose this subpath
            // in `exports` (or Vite resolves it before mocks). Do not use a blanket `/\.css$/`
            // test alias: stripping `.css` turns this import into `.../shell/styles`, which
            // fails exports map resolution with "Missing ./shell/styles specifier".
            '@gradera/platform-sdk/shell/styles.css': path.join(__dirname, 'test/styleMock.ts'),
        },
    },
    // Replace VITE_* env vars with test-safe defaults so modules that read
    // import.meta.env at module-evaluation time (e.g. httpClient.ts, fgaClient.ts)
    // don't throw when no .env file is present during test runs.
    define: {
        'import.meta.env.VITE_API_BASE_URL': JSON.stringify('http://api.test'),
        'import.meta.env.VITE_PERMISSIONS_API_URL': JSON.stringify('http://permissions.test'),
    },
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['./vitest.setup.ts'],
        include: ['src/**/*.{test,spec}.{ts,tsx}'],
        // Disable CSS processing — jsdom has no CSS engine.
        css: false,
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov'],
            include: ['src/**'],
            exclude: [
                'src/main.tsx',
                'src/bootstrap.tsx',
                'src/AuthenticatedApp.tsx',
                'src/Console.tsx',
                'src/manifest/schema/**',
                'src/manifest/bespokePages.ts',
                'src/**/*.d.ts',
                'src/**/*.test.ts',
                'src/**/*.test.tsx',
                'src/**/*.spec.ts',
                'src/**/*.spec.tsx',
            ],
            thresholds: {
                lines: 80,
                functions: 80,
                branches: 75,
                statements: 80,
            },
        },
    },
});
