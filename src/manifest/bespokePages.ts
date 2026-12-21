import type { ComponentType } from 'react';
import { PortfolioPage } from '../pages/portfolio/PortfolioPage';
import { TracePage } from '../pages/portfolio/TracePage';
import { SettingsPage } from '../pages/SettingsPage';

/**
 * The eject hatch.
 *
 * A page whose manifest entry sets `"component": "SettingsPage"` renders this
 * hand-written React component instead of composed blocks. Use it when a page
 * outgrows the block vocabulary — bespoke interaction, a chart, a wizard.
 *
 * The page still appears in navigation and routing through the manifest, so
 * ejecting one page never fragments the app's structure. Bespoke pages must
 * still build from src/components/ui — `pnpm ui:verify` checks that.
 */
export const BESPOKE_PAGES: Record<string, ComponentType> = {
    PortfolioPage,
    TracePage,
    SettingsPage,
};
