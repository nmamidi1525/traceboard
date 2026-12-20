import { useTranslations } from '@gradera/platform-sdk/i18n';
import { CardGrid, EmptyState, SummaryTile } from '../../components/ui';
import { useApiQuery } from '../../api/useApiQuery';
import { I18N_DOMAIN } from '../../navigation';
import {
    averageScore,
    deriveVerdict,
    recentActivity,
    type Project,
} from '../../portfolio/domain';

interface ProjectsResponse {
    projects: Project[];
}

function formatActivityDate(iso: string): string {
    return new Date(iso).toISOString().slice(0, 10);
}

/**
 * R7 — Overview: five summary tiles (projects, ready, needs attention, blocked,
 * average Trace score) followed by a recent-activity list of the latest steps
 * across projects, newest first.
 *
 * The three verdict tiles carry a verdict colour; everything else stays neutral,
 * so green/amber/red appear only where a verdict is being counted (R5).
 */
export function OverviewSection() {
    const { t } = useTranslations(I18N_DOMAIN);
    const ts = (key: string) => String(t(key));
    const { data, isLoading, isError } = useApiQuery<ProjectsResponse>(
        ['projects'],
        '/api/projects.json',
    );

    if (isLoading) return <p className="text-sm text-muted-foreground">{ts('loading.label')}</p>;
    if (isError) return <EmptyState tone="error" title={ts('error.title')} />;

    const projects = data?.projects ?? [];
    const ready = projects.filter((p) => deriveVerdict(p) === 'Ready to release').length;
    const needs = projects.filter((p) => deriveVerdict(p) === 'Needs attention').length;
    const blocked = projects.filter((p) => deriveVerdict(p) === 'Blocked').length;
    const recent = recentActivity(projects);

    return (
        <div data-testid="overview-section">
            <SummaryTileGrid
                projects={projects.length}
                ready={ready}
                needs={needs}
                blocked={blocked}
                average={averageScore(projects)}
                t={ts}
            />

            <div className="mt-6" data-testid="recent-activity">
                <h2 className="text-base font-semibold text-foreground">{ts('portfolio.recent.title')}</h2>
                {recent.length === 0 ? (
                    <EmptyState title={ts('portfolio.recent.empty')} />
                ) : (
                    <ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                        {recent.map(({ project, step }) => (
                            <li
                                key={`${project.id}-${step.id}`}
                                className="flex items-center justify-between gap-4 px-4 py-3"
                            >
                                <div className="min-w-0">
                                    <span className="font-medium text-foreground">{project.name}</span>
                                    <span className="ml-2 text-sm text-muted-foreground">{step.command}</span>
                                </div>
                                <div className="shrink-0 text-right text-xs text-muted-foreground">
                                    <p>{step.approvedBy ?? '—'}</p>
                                    <p>{formatActivityDate(step.date)}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

function SummaryTileGrid({
    projects,
    ready,
    needs,
    blocked,
    average,
    t,
}: Readonly<{
    projects: number;
    ready: number;
    needs: number;
    blocked: number;
    average: number;
    t: (key: string) => string;
}>) {
    return (
        <CardGrid columns={3}>
            <SummaryTile label={t('portfolio.tiles.projects')} value={String(projects)} />
            <SummaryTile label={t('portfolio.tiles.ready')} value={String(ready)} tone="success" />
            <SummaryTile label={t('portfolio.tiles.needsAttention')} value={String(needs)} tone="warning" />
            <SummaryTile label={t('portfolio.tiles.blocked')} value={String(blocked)} tone="destructive" />
            <SummaryTile label={t('portfolio.tiles.avgScore')} value={String(average)} />
                </CardGrid>
    );
}