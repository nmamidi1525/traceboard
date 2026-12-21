import { useEffect, useState } from 'react';
import { useTranslations } from '@gradera/platform-sdk/i18n';
import { EmptyState, NavTabs, PageHeader } from '../../components/ui';
import { I18N_DOMAIN } from '../../navigation';
import { OverviewSection } from './OverviewSection';
import { ProjectsSection } from './ProjectsSection';

/** The four portfolio sections, rendered across the top of the main area (R1). */
export const PORTFOLIO_TABS = ['overview', 'projects', 'approvals', 'releases'] as const;
export type PortfolioTab = (typeof PORTFOLIO_TABS)[number];

function readTabFromHash(hash: string): PortfolioTab {
    const tab = hash.replace(/^#/, '');
    return (PORTFOLIO_TABS as readonly string[]).includes(tab)
        ? (tab as PortfolioTab)
        : 'overview';
}

/**
 * TraceBoard portfolio — the index page.
 *
 * Renders the four tabs (Overview, Projects, Approvals, Releases) across the
 * top of the main content area (R1). The active tab is kept in the URL hash so
 * a tab is deep-linkable and survives a reload; the active section is rendered
 * below the bar. This is a bespoke page because the tab interaction does not
 * fit the block vocabulary, but it builds only from src/components/ui and the
 * design tokens (R13).
 */
export function PortfolioPage() {
    const { t } = useTranslations(I18N_DOMAIN);
    // The SDK returns ReactNode; these are plain message lookups, so coerce to
    // the string the UI-kit props are typed as.
    const ts = (key: string) => String(t(key));
    const [active, setActive] = useState<PortfolioTab>(() =>
        typeof window === 'undefined' ? 'overview' : readTabFromHash(window.location.hash),
    );

    useEffect(() => {
        const onHash = () => setActive(readTabFromHash(window.location.hash));
        window.addEventListener('hashchange', onHash);
        return () => window.removeEventListener('hashchange', onHash);
    }, []);

    const activate = (href: string) => {
        const tab = href.replace(/^#/, '') as PortfolioTab;
        if ((PORTFOLIO_TABS as readonly string[]).includes(tab)) setActive(tab);
    };

    return (
        <div data-testid="portfolio-page">
            <PageHeader title={ts('app.title')} description={ts('app.subtitle')} />

            <NavTabs
                ariaLabel={ts('portfolio.tabs.label')}
                onNavigate={activate}
                items={PORTFOLIO_TABS.map((tab) => ({
                    id: tab,
                    label: ts(`portfolio.${tab}.tab`),
                    href: `#${tab}`,
                    active: active === tab,
                }))}
            />

            <div className="px-6 py-6">
                                        {active === 'overview' && <OverviewSection />}
                                        {active === 'projects' && <ProjectsSection />}
                                        {active !== 'overview' && active !== 'projects' && (
                                <EmptyState
                                    title={ts(`portfolio.${active}.tab`)}
                                    description={ts('portfolio.section.comingSoon')}
                                />
                            )}
            </div>
        </div>
    );
}