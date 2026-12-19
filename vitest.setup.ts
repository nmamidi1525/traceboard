import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

// Newer Node versions (22+) ship an experimental `globalThis.localStorage`
// accessor that resolves to `undefined` unless --localstorage-file is given.
// In a jsdom test environment that accessor (Node's, not jsdom's) shadows the
// storage the tests rely on, so `localStorage.getItem` throws "Cannot read
// properties of undefined". Because `window === globalThis` here, patching the
// global fixes every bare `localStorage` call in tests and in the modules under
// test. Install a small in-memory implementation to stand in for the one Node
// suppressed.
const storage = (() => {
    const data = new Map<string, string>();
    return {
        get length() {
            return data.size;
        },
        clear() {
            data.clear();
        },
        getItem(key: string) {
            return data.has(key) ? (data.get(key) as string) : null;
        },
        key(index: number) {
            return Array.from(data.keys())[index] ?? null;
        },
        removeItem(key: string) {
            data.delete(key);
        },
        setItem(key: string, value: string) {
            data.set(key, String(value));
        },
    };
})();

if (typeof globalThis.localStorage === 'undefined') {
    Object.defineProperty(globalThis, 'localStorage', {
        value: storage,
        writable: true,
        configurable: true,
    });
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

beforeEach(() => {
    globalThis.localStorage.clear();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

// jsdom implements none of the layout/pointer APIs the Radix primitives in
// src/components/ui/Field.tsx reach for. Without these, Radix Checkbox throws
// on mount (`useSize` builds a ResizeObserver in a layout effect) and Radix
// Select throws on open (`scrollIntoView`, pointer capture). Each stub is
// guarded so a real implementation always wins.
if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
}

if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = function scrollIntoView() {};
}

if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
}

// jsdom does not implement matchMedia — provide a minimal stub so any code
// that calls window.matchMedia('(prefers-color-scheme: dark)') doesn't throw.
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    }),
});
