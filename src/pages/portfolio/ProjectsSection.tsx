import { useNavigate } from 'react-router';
import { useTranslations } from '@gradera/platform-sdk/i18n';
import { AppCard, CardGrid, EmptyState, VerdictBadge } from '../../components/ui';
import { useApiQuery } from '../../api/useApiQuery';
import { I18N_DOMAIN } from '../../navigation';
import { deriveScore, deriveVerdict, type Project, type Verdict } from '../../portfolio/domain';

interface ProjectsResponse {
    projects: Project[];
}

/** Verdict → i18n key for the badge label (R5). */
const VERDICT_KEY: Record<Verdict, string> = {
    'Ready to release': 'portfolio.verdict.ready',
    'Needs attention': 'portfolio.verdict.needsAttention',
    Blocked: 'portfolio.verdict.blocked',
};

/**
 * R8 — Projects: a grid of project cards. Each card shows the Trace score, the
 * stage and the verdict badge; clicking a card opens that project's trace page.
 */
export function ProjectsSection() {
    const { t } = useTranslations(I18N_DOMAIN);
    const ts = (key: string) => String(t(key));
    const navigate = useNavigate();
    const { data, isLoading, isError } = useApiQuery<ProjectsResponse>(
        ['projects'],
        '/api/projects.json',
    );

    if (isLoading) return <p className="text-sm text-muted-foreground">{ts('loading.label')}</p>;
    if (isError) return <EmptyState tone="error" title={ts('error.title')} />;

    const projects = data?.projects ?? [];

    if (projects.length === 0) {
        return <EmptyState title={ts('portfolio.projects.empty')} />;
    }

    return (
        <div data-testid="projects-section">
            <CardGrid columns={3}>
                {projects.map((project) => {
                    const verdict = deriveVerdict(project);
                    return (
                        <AppCard
                            key={project.id}
                            title={project.name}
                            description={`${project.owner} · ${project.stack}`}
                            metric={String(deriveScore(project))}
                            metricLabel={ts('portfolio.projects.scoreLabel')}
                            onClick={() => navigate(`/projects/${project.id}`)}
                        >
                            <div
                                data-testid={`project-verdict-${project.id}`}
                                className="mt-3 flex items-center gap-2"
                            >
                                <VerdictBadge verdict={verdict} label={ts(VERDICT_KEY[verdict])} />
                                <span className="text-xs text-muted-foreground">{project.stage}</span>
                            </div>
                        </AppCard>
                    );
                })}
            </CardGrid>
        </div>
    );
}