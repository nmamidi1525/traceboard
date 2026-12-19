import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Surface } from './Surface';

function surfaceOf(node: HTMLElement): HTMLElement {
    return node.firstElementChild as HTMLElement;
}

describe('Surface', () => {
    it('renders its children', () => {
        render(
            <Surface>
                <p>panel content</p>
            </Surface>,
        );

        expect(screen.getByText('panel content')).toBeInTheDocument();
    });

    it('always carries the shared border, radius and background', () => {
        const { container } = render(<Surface>x</Surface>);

        expect(surfaceOf(container)).toHaveClass('rounded-lg', 'border', 'border-border', 'bg-card');
    });

    it('uses the flat elevation by default', () => {
        const { container } = render(<Surface>x</Surface>);

        expect(surfaceOf(container)).toHaveClass('shadow-sm');
        expect(surfaceOf(container)).not.toHaveClass('shadow');
    });

    it('uses the raised elevation for tone="raised"', () => {
        const { container } = render(<Surface tone="raised">x</Surface>);

        expect(surfaceOf(container)).toHaveClass('shadow');
        expect(surfaceOf(container)).not.toHaveClass('shadow-sm');
    });

    it('adds hover affordances only when interactive', () => {
        const { container: plain } = render(<Surface>x</Surface>);
        expect(surfaceOf(plain)).not.toHaveClass('hover:shadow-lg');

        const { container: interactive } = render(<Surface interactive>x</Surface>);
        expect(surfaceOf(interactive)).toHaveClass('transition-shadow', 'hover:shadow-lg');
    });

    it('appends a caller-supplied className last', () => {
        const { container } = render(<Surface className="p-5">x</Surface>);

        expect(surfaceOf(container)).toHaveClass('p-5');
        expect(surfaceOf(container).className.trim().endsWith('p-5')).toBe(true);
    });
});
