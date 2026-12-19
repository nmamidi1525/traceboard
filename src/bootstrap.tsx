import React from 'react';
import ReactDOM from 'react-dom/client';
import { Auth0ShellProvider } from '@gradera/platform-sdk/auth';
import { AuthenticatedApp } from './AuthenticatedApp';
import { DemoApp } from './DemoApp';
import { ErrorBoundary } from './layout/ErrorBoundary';
import './index.css';

// ─────────────────────────────────────────────────────────────────────────────
// STANDALONE entry point.
//
// Used when this SPA owns the whole page — `pnpm dev` locally and the deployed
// standalone hostname (https://app.example.com).
//
// When the Platform Global Shell loads this app as a Module Federation remote,
// this file is NOT executed: Console.tsx is the entry and
// the shell owns auth, theme, layout and routing.
//
// Auth0ShellProvider handles the login redirect automatically; AuthenticatedApp
// feeds the real user profile into ShellApiContext for the whole tree.
// ─────────────────────────────────────────────────────────────────────────────
// Demo mode: when no Auth0 domain is configured (public demo / GitHub Pages),
// skip login and run with a fictional demo user so anyone with the link can use it.
const DEMO_MODE = !import.meta.env.VITE_AUTH0_DOMAIN;

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <ErrorBoundary label="Root">
            {DEMO_MODE ? (
                <DemoApp />
            ) : (
            <Auth0ShellProvider
                domain={import.meta.env.VITE_AUTH0_DOMAIN}
                clientId={import.meta.env.VITE_AUTH0_CLIENT_ID}
                audience={import.meta.env.VITE_AUTH0_AUDIENCE}
            >
                <AuthenticatedApp />
            </Auth0ShellProvider>
            )}
        </ErrorBoundary>
    </React.StrictMode>
);
