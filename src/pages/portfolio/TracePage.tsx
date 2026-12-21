import { useParams } from 'react-router';
import { useApiQuery } from '../../api/useApiQuery';
import { useTranslations } from '@gradera/platform-sdk/i18n';
import { useShellApi } from '../../shell-api';
import { EmptyState, PageHeader, Surface } from '../../components/ui';
import { I18N_DOMAIN } from '../../navigation';
import { type Project } from '../../portfolio/domain';

interface ProjectsResponse {
    projects: Project[];
}

/**
 * R9 — the trace page for one project: a timeline of its steps in order, each
 * with command, agent, approving person, commit, date and result. Reached from
 * the Projects card and is a distinct route (/projects/:id).
 */
export function TracePage() {
    const { id } = useParams<{ id: string }>();
    const { t } = useTranslations(I18N_DOMAIN);
    const ts = (key: string) => String(t(key));
    const shellApi = useShellApi();

    const { data, isLoading, isError } = useApiQuery<ProjectsResponse>(
        ['projects'],
        '/api/projects.json',
    );

    const back = () => shellApi.navigate('/');

    const project = data?.projects.find((p) => p.id === id);
        const steps = project ? [...project.steps].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) : [];

    return (
        <div data-testid="trace-page">
                {isLoading && <p className="text-sm text-muted-foreground">{ts('loading.label')}</p>}
                {isError && <EmptyState tone="error" title={ts('error.title')} />}
                {!isLoading && !isError && !project && <EmptyState title={ts('portfolio.trace.notFound')} />}
                {project && (
                    <>
                        <PageHeader
                            title={String(t('portfolio.trace.title', { name: project.name }))}
                            description={project.name}
                        />

                        <button
                            type="button"
                            onClick={back}
                            className="mb-4 rounded-md border px-3 py-1 text-sm text-foreground hover:bg-accent"
                        >
                            {ts('portfolio.trace.back')}
                        </button>

            {steps.length === 0 ? (
                <EmptyState title={ts('portfolio.trace.noSteps')} />
            ) : (
                <ol data-testid="trace-timeline" className="flex flex-col gap-3">
                    {steps.map((step) => (
                        <li key={step.id}>
                            <Surface tone="flat" className="p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-medium text-foreground">{step.command}</span>
                                    <span className="text-xs text-muted-foreground">{step.result}</span>
                                </div>
                                <dl className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4">
                                    <div>
                                        <dt>{ts('portfolio.trace.agent')}</dt>
                                        <dd>{step.agent}</dd>
                                    </div>
                                    <div>
                                        <dt>{ts('portfolio.trace.approvedBy')}</dt>
                                        <dd>{step.approvedBy ?? '—'}</dd>
                                    </div>
                                    <div>
                                        <dt>{ts('portfolio.trace.commit')}</dt>
                                        <dd>{step.commit}</dd>
                                    </div>
                                    <div>
                                        <dt>{ts('portfolio.trace.date')}</dt>
                                        <dd>{new Date(step.date).toISOString().slice(0, 10)}</dd>
                                    </div>
                                </dl>
                            </Surface>
                        </li>
                    ))}
                </ol>
            )}
                                </>
                            )}
        </div>
    );
}