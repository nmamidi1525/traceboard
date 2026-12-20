/** @type {import('tailwindcss').Config} */

// Mirrors apps/shell/tailwind.config.cjs in the Global Shell. The colour map,
// the HSL-variable indirection, the dark-mode selector and the disabled
// preflight are all deliberate matches: this app renders inside that shell, and
// any divergence shows up as a visual seam.
export default {
    darkMode: ['class', '[data-theme="dark"]'],
    content: [
        './index.html',
        './src/**/*.{ts,tsx}',
        './node_modules/@nmamidi1525/**/*.{js,jsx}',
        './node_modules/@gradera/**/*.{js,jsx}',
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: [
                    'Inter',
                    'ui-sans-serif',
                    'system-ui',
                    '-apple-system',
                    'BlinkMacSystemFont',
                    'sans-serif',
                ],
            },
            colors: {
                navy: {
                    DEFAULT: 'hsl(var(--navy, 214 50% 24.5%))',
                    foreground: 'hsl(var(--navy-foreground, 0 0% 98%))',
                },
                'brand-blue': {
                    DEFAULT: 'hsl(var(--brand-blue, 221 83.2% 53.3%))',
                    foreground: 'hsl(var(--brand-blue-foreground, 0 0% 98%))',
                },
                border: 'hsl(var(--border, 240 5.9% 90%))',
                input: 'hsl(var(--input, 240 5.9% 90%))',
                ring: 'hsl(var(--ring, 240 5% 64.9%))',
                background: 'hsl(var(--background, 0 0% 100%))',
                foreground: 'hsl(var(--foreground, 240 10% 3.9%))',
                primary: {
                    DEFAULT: 'hsl(var(--primary, 262.1 83.3% 57.8%))',
                    foreground: 'hsl(var(--primary-foreground, 210 20% 98%))',
                },
                secondary: {
                    DEFAULT: 'hsl(var(--secondary, 240 4.8% 95.9%))',
                    foreground: 'hsl(var(--secondary-foreground, 240 5.9% 10%))',
                },
                destructive: {
                    DEFAULT: 'hsl(var(--destructive, 0 84.2% 60.2%))',
                    foreground: 'hsl(var(--destructive-foreground, 210 20% 98%))',
                },
                success: {
                    DEFAULT: 'hsl(var(--success, 142.1 76.2% 36.3%))',
                    foreground: 'hsl(var(--success-foreground, 210 20% 98%))',
                },
                warning: {
                    DEFAULT: 'hsl(var(--warning, 32.1 94.6% 43.7%))',
                    foreground: 'hsl(var(--warning-foreground, 210 20% 98%))',
                },
                muted: {
                    DEFAULT: 'hsl(var(--muted, 240 4.8% 95.9%))',
                    foreground: 'hsl(var(--muted-foreground, 240 3.8% 46.1%))',
                },
                accent: {
                    DEFAULT: 'hsl(var(--accent, 240 4.8% 95.9%))',
                    foreground: 'hsl(var(--accent-foreground, 240 5.9% 10%))',
                },
                popover: {
                    DEFAULT: 'hsl(var(--popover, 0 0% 100%))',
                    foreground: 'hsl(var(--popover-foreground, 240 10% 3.9%))',
                },
                card: {
                    DEFAULT: 'hsl(var(--card, 0 0% 100%))',
                    foreground: 'hsl(var(--card-foreground, 240 10% 3.9%))',
                },
            },
            borderRadius: {
                lg: 'var(--radius)',
                md: 'calc(var(--radius) - 2px)',
                sm: 'calc(var(--radius) - 4px)',
            },
            keyframes: {
                'accordion-down': {
                    from: { height: '0' },
                    to: { height: 'var(--radix-accordion-content-height)' },
                },
                'accordion-up': {
                    from: { height: 'var(--radix-accordion-content-height)' },
                    to: { height: '0' },
                },
            },
            animation: {
                'accordion-down': 'accordion-down 0.2s ease-out',
                'accordion-up': 'accordion-up 0.2s ease-out',
            },
        },
    },
    plugins: [require('tailwindcss-animate')],
    // Disabled to match the shell. @gradera/platform-sdk ships its own base
    // styles for the shell chrome, and Tailwind's preflight fights them.
    // src/index.css carries the few resets this app needs instead.
    corePlugins: {
        preflight: false,
    },
};
