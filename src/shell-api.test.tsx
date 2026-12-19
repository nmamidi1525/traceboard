import type { ReactNode } from 'react';
import type { ShellApi } from '@gradera/platform-sdk/shell';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellApiContext, createShellApiStub, useShellApi } from './shell-api';

const THEME_KEY = 'traceboard-theme';

describe('shell-api', () => {
    beforeEach(() => {
        localStorage.clear();
        globalThis.history.replaceState(null, '', '/');
        Object.defineProperty(globalThis, 'matchMedia', {
            writable: true,
            value: vi.fn(),
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('resolves theme from localStorage before matchMedia', () => {
        localStorage.setItem(THEME_KEY, 'dark');
        const matchMediaSpy = vi.mocked(globalThis.matchMedia);

        const shellApi = createShellApiStub();

        expect(shellApi.theme).toBe('dark');
        expect(matchMediaSpy).not.toHaveBeenCalled();
    });

    it('reads an explicit light preference from localStorage', () => {
        localStorage.setItem(THEME_KEY, 'light');
        expect(createShellApiStub().theme).toBe('light');
    });

    it('falls back to matchMedia and updates localStorage and history', () => {
        vi.mocked(globalThis.matchMedia).mockReturnValue({
            matches: false,
            media: '(prefers-color-scheme: dark)',
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        });

        const shellApi = createShellApiStub();

        expect(shellApi.theme).toBe('light');

        shellApi.setTheme('dark');
        shellApi.navigate('/settings');

        expect(localStorage.getItem(THEME_KEY)).toBe('dark');
        expect(globalThis.location.pathname).toBe('/settings');
        expect(shellApi.profile).toBeUndefined();
    });

    it('reports dark when the OS prefers dark and nothing is stored', () => {
        vi.mocked(globalThis.matchMedia).mockReturnValue({
            matches: true,
            media: '(prefers-color-scheme: dark)',
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        });

        expect(createShellApiStub().theme).toBe('dark');
    });

    it('exposes the supplied profile and no-op shell hooks', () => {
        const shellApi = createShellApiStub({ name: 'Ada Lovelace', email: 'ada@example.com' });

        expect(shellApi.profile?.name).toBe('Ada Lovelace');
        expect(() => shellApi.registerNavGroups('traceboard', [])).not.toThrow();
        expect(() => shellApi.setNotificationCount('traceboard', 3)).not.toThrow();
    });

    it('returns the provided shell api from context', () => {
        const providedShellApi: ShellApi = {
            theme: 'light',
            setTheme: vi.fn(),
            navigate: vi.fn(),
            profile: undefined,
            registerNavGroups: vi.fn(),
            setNotificationCount: vi.fn(),
        };

        const wrapper = ({ children }: { children: ReactNode }) => (
            <ShellApiContext.Provider value={providedShellApi}>{children}</ShellApiContext.Provider>
        );

        const { result } = renderHook(() => useShellApi(), { wrapper });

        expect(result.current).toBe(providedShellApi);
    });

    it('falls back to a stub when no provider is present', () => {
        vi.mocked(globalThis.matchMedia).mockReturnValue({
            matches: false,
            media: '(prefers-color-scheme: dark)',
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        });

        const { result } = renderHook(() => useShellApi());

        expect(result.current.profile).toBeUndefined();
        expect(typeof result.current.navigate).toBe('function');
    });
});
