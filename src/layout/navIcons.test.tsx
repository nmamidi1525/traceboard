import { describe, expect, it } from 'vitest';
import { isValidElement } from 'react';
import { DEFAULT_NAV_ICON, NAV_ICONS } from './navIcons';
import { NAV_ITEMS } from '../navigation';

describe('navIcons', () => {
    it('exposes a valid default icon element', () => {
        expect(isValidElement(DEFAULT_NAV_ICON)).toBe(true);
    });

    it('provides an icon for every nav item', () => {
        for (const item of NAV_ITEMS) {
            expect(NAV_ICONS[item.iconName], `missing icon: ${item.iconName}`).toBeDefined();
        }
    });

    it('maps every key to a React element', () => {
        for (const element of Object.values(NAV_ICONS)) {
            expect(isValidElement(element)).toBe(true);
        }
    });
});
