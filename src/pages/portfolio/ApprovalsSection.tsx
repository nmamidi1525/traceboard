import { useTranslations } from '@gradera/platform-sdk/i18n';
import { EmptyState, Surface } from '../../components/ui';
import { useApiQuery } from '../../api/useApiQuery';
import { I18N_DOMAIN } from '../../navigation';
import { type Project, type Step } from '../../portfolio/domain';

interface ProjectsResponse {
    projects: Project[];
}

interface ApprovalRow {
    projectId: string;
    projectName: string;
    command: string;
    approvedBy: string | undefined;
    date: string;
    result: string;
}

function toApprovalRows(projects: readonly Project[]): ApprovalRow[] {
    return projects
        .flatMap((project) => project.steps.map((step) => ({ project, step })))
        .map(({ project, step }: { project: Project; step: Step }): ApprovalRow => ({
            projectId: project.id,
            projectName: project.name,
            command: step.command,
            approvedBy: step.approvedBy,
            date: step.date,
            result: step.result,
        }));
}

function formatActivityDate(iso: string): string {
    return new Date(iso).toISOString().slice(0, 10);
}

/**
 * R10 — Approvals: every step waiting for or already given a person's approval,
 * with who (the approver, or a pending placeholder) and when.
 */
export function ApprovalsSection() {
    const { t } = useTranslations(I18N_DOMAIN);
    const ts = (key: string) => String(t(key));
    const { data, isLoading, isError } = useApiQuery<ProjectsResponse>(
        ['projects'],
        '/api/projects.json',
    );

    if (isLoading) return <p className="text-sm text-muted-foreground">{ts('loading.label')}</p>;
    if (isError) return <EmptyState tone="error" title={ts('error.title')} />;

    const rows = toApprovalRows(data?.projects ?? []);

    if (rows.length === 0) {
        return <EmptyState title={ts('portfolio.approvals.empty')} />;
    }

    return (
        <div data-testid="approvals-section">
            <ul data-testid="approvals-list" className="flex flex-col gap-3">
                {rows.map((row) => (
                    <li key={`${row.projectId}-${row.command}-${row.date}`}>
                        <Surface tone="flat" className="p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-foreground">{row.projectName}</span>
                                <span className="text-xs text-muted-foreground">{row.command}</span>
                            </div>
                            <dl className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-3">
                                <div>
                                    <dt>{ts('portfolio.approvals.approver')}</dt>
                                    <dd>{row.approvedBy ?? ts('portfolio.approvals.pending')}</dd>
                                </div>
                                <div>
                                    <dt>{ts('portfolio.approvals.when')}</dt>
                                    <dd>{formatActivityDate(row.date)}</dd>
                                </div>
                                <div>
                                    <dt>{ts('portfolio.approvals.result')}</dt>
                                    <dd>{row.result}</dd>
                                </div>
                            </dl>
                        </Surface>
                    </li>
                ))}
            </ul>
        </div>
    );
}