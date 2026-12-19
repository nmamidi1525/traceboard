import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoadingSpinner } from './LoadingSpinner';

describe('LoadingSpinner', () => {
    it('renders a polite status region with the default label', () => {
        render(<LoadingSpinner />);

        const status = screen.getByRole('status');
        expect(status).toHaveAttribute('aria-live', 'polite');
        expect(status).toHaveTextContent('Loading');
        expect(status.className).not.toContain('min-h-screen');
    });

    it('supports a custom label and full-page mode', () => {
        render(<LoadingSpinner label="Cargando" fullPage />);

        const status = screen.getByRole('status');
        expect(status).toHaveTextContent('Cargando');
        expect(status.className).toContain('min-h-screen');
    });
});
