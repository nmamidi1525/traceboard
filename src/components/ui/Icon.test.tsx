import { isValidElement, type ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ICON_NAME, ICON_NAMES, ICON_REGISTRY, Icon, iconElement } from './Icon';

function markup(node: ReactElement): string {
    const { container } = render(node);
    return container.innerHTML;
}

describe('Icon', () => {
    it('resolves a name through the registry', () => {
        const { container } = render(<Icon name="Home" />);

        const svg = container.querySelector('svg');
        expect(svg).not.toBeNull();
        // A registry hit must not be the fallback icon.
        expect(container.innerHTML).not.toBe(markup(<Icon name={DEFAULT_ICON_NAME} />));
    });

    it('falls back to LayoutGrid for an unknown name', () => {
        expect(markup(<Icon name="NotARealIcon" />)).toBe(markup(<Icon name="LayoutGrid" />));
    });

    it('falls back to LayoutGrid when no name is given', () => {
        expect(markup(<Icon />)).toBe(markup(<Icon name={DEFAULT_ICON_NAME} />));
    });

    it('is aria-hidden and unlabelled by default', () => {
        const { container } = render(<Icon name="Bell" />);

        const svg = container.querySelector('svg');
        expect(svg).toHaveAttribute('aria-hidden', 'true');
        expect(svg).not.toHaveAttribute('role');
        expect(svg).not.toHaveAttribute('aria-label');
    });

    it('becomes an announced image when a label is supplied', () => {
        const { container } = render(<Icon name="Bell" label="Notifications" />);

        const svg = container.querySelector('svg');
        expect(svg).toHaveAttribute('role', 'img');
        expect(svg).toHaveAttribute('aria-label', 'Notifications');
        expect(svg).not.toHaveAttribute('aria-hidden');
    });

    it('applies size and className', () => {
        const { container } = render(<Icon name="Bell" size={32} className="text-destructive" />);

        const svg = container.querySelector('svg');
        expect(svg).toHaveAttribute('width', '32');
        expect(svg).toHaveAttribute('height', '32');
        expect(svg).toHaveClass('text-destructive');
    });

    it('defaults to 16px', () => {
        const { container } = render(<Icon name="Bell" />);

        expect(container.querySelector('svg')).toHaveAttribute('width', '16');
    });

    it('iconElement returns a valid 16px element', () => {
        const element = iconElement('Settings');

        expect(isValidElement(element)).toBe(true);

        const { container } = render(<>{element}</>);
        expect(container.querySelector('svg')).toHaveAttribute('width', '16');
    });

    it('ICON_NAMES matches the ICON_REGISTRY keys exactly', () => {
        expect(ICON_NAMES).toEqual(Object.keys(ICON_REGISTRY));
        expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
    });

    it('includes the default icon and every registry entry is renderable', () => {
        expect(ICON_NAMES).toContain(DEFAULT_ICON_NAME);

        for (const name of ICON_NAMES) {
            const { container, unmount } = render(<Icon name={name} />);
            expect(container.querySelector('svg'), `not renderable: ${name}`).not.toBeNull();
            unmount();
        }
    });
});
