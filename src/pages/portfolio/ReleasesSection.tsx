import { useTranslations } from '@gradera/platform-sdk/i18n';
import { EmptyState, Surface } from '../../components/ui';
import { useApiQuery } from '../../api/useApiQuery';
import { I18N_DOMAIN } from '../../navigation';
import { releasable, type Project } from '../../portfolio/domain';

interface ProjectsResponse {
    projects: Project[];
}

/**
 * R11 — Releases: projects that are Ready to release or Deployed, each with its
 * deploy link.
 */
export function ReleasesSection() {
    const { t } = useTranslations(I18N_DOMAIN);
    const ts = (key: string) => String(t(key));
    const { data, isLoading, isError } = useApiQuery<ProjectsResponse>(
        ['projects'],
        '/api/projects.json',
    );

    if (isLoading) return <p className="text-sm text-muted-foreground">{ts('loading.label')}</p>;
    if (isError) return <EmptyState tone="error" title={ts('error.title')} />;

    const releases = releasable(data?.projects ?? []);

    if (releases.length === 0) {
        return <EmptyState title={ts('portfolio.releases.empty')} />;
    }

    return (
        <div data-testid="releases-section">
            <ul data-testid="releases-list" className="flex flex-col gap-3">
                {releases.map((project) => (
                    <li key={project.id}>
                        <Surface tone="flat" className="p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-foreground">{project.name}</span>
                                <span className="text-xs text-muted-foreground">{project.stage}</span>
                            </div>
                            {project.deployUrl ? (
                                <a
                                    href={project.deployUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                                                    className="mt-2 inline-block text-sm text-brand-blue hover:underline"
                                >
                                    {ts('portfolio.releases.deployLink')}
                                </a>
                            ) : (
                                <p className="mt-2 text-sm text-muted-foreground">
                                    {ts('portfolio.releases.readyOnly')}
                                </p>
                            )}
                        </Surface>
                    </li>
                ))}
            </ul>
        </div>
    );
}