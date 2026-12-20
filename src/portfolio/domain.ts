/**
 * TraceBoard domain rules.
 *
 * These are the pure business rules for the portfolio — the readiness verdict
 * and the Trace score. They are intentionally free of React and data-fetching:
 * the widgets, the sections and the tests all share one source of truth.
 */

/** A single IES command run in a project's trace. */
export interface Step {
    id: string;
    command: string;
    agent: string;
    approvedBy?: string;
    commit: string;
    date: string;
    result: Result;
}

export type Result = 'Passed' | 'Failed' | 'Needs rework';
export type Stage =
    | 'Spec'
    | 'Build'
    | 'Review'
    | 'Change'
    | 'Finish'
    | 'Deployed';
export type Severity = 'Blocking' | 'Should fix' | 'Nice to have';

export interface Gate {
    name: string;
    passed: boolean;
}

export interface Finding {
    id: string;
    severity: Severity;
    title: string;
    fixed: boolean;
}

export interface Change {
    id: string;
    summary: string;
    date: string;
    reopenedCheckpoints?: string[];
}

export interface Project {
    id: string;
    name: string;
    owner: string;
    stack: string;
    repoUrl?: string;
    deployUrl?: string;
    stage: Stage;
    steps: Step[];
    gates: Gate[];
    findings: Finding[];
    changes: Change[];
}

export type Verdict = 'Ready to release' | 'Needs attention' | 'Blocked';

/**
 * R3 — the readiness verdict.
 *
 * Blocked if any unfixed Blocking finding or any red gate; Needs attention if
 * any unfixed Should-fix finding or a step Needs rework; otherwise readied when
 * the stage is Finish or Deployed (cleanest reading of the domain rule).
 */
export function deriveVerdict(project: Project): Verdict {
    const anyUnfixedBlocking = project.findings.some(
        (f) => f.severity === 'Blocking' && !f.fixed,
    );
    if (anyUnfixedBlocking) return 'Blocked';

    const anyRedGate = project.gates.some((g) => !g.passed);
    if (anyRedGate) return 'Blocked';

    const anyUnfixedShouldFix = project.findings.some(
        (f) => f.severity === 'Should fix' && !f.fixed,
    );
    const anyNeedsRework = project.steps.some((s) => s.result === 'Needs rework');
    if (anyUnfixedShouldFix || anyNeedsRework) return 'Needs attention';

    if (project.stage === 'Finish' || project.stage === 'Deployed') return 'Ready to release';
    return 'Needs attention';
}

/**
 * R4 — the 0–100 Trace score.
 *
 *   40 × (gates passed / gates total)
 * + 30 × (steps Passed / steps total)
 * + 20 if no unfixed Blocking finding, else 0
 * + 10 if every step has an approvedBy, else 0
 */
export function deriveScore(project: Project): number {
    const gateRatio = project.gates.length
        ? project.gates.filter((g) => g.passed).length / project.gates.length
        : 0;
    const stepRatio = project.steps.length
        ? project.steps.filter((s) => s.result === 'Passed').length / project.steps.length
        : 0;

    const blockingBonus =
        project.findings.some((f) => f.severity === 'Blocking' && !f.fixed) ? 0 : 20;
    const approvalBonus =
        project.steps.length > 0 && project.steps.every((s) => s.approvedBy) ? 10 : 0;

    return Math.round(40 * gateRatio + 30 * stepRatio + blockingBonus + approvalBonus);
}

/** Mean of derived scores; 0 for an empty portfolio. */
export function averageScore(projects: readonly Project[]): number {
    if (projects.length === 0) return 0;
    return Math.round(
        projects.reduce((sum, p) => sum + deriveScore(p), 0) / projects.length,
    );
}

/** Projects that are dry / deployed and therefore releasable. */
export function releasable(projects: readonly Project[]): Project[] {
    return projects.filter(
        (p) => p.stage === 'Deployed' || deriveVerdict(p) === 'Ready to release',
    );
}

/** Steps that have already been approved by a person. */
export function givenApprovals(project: Project): Step[] {
    return project.steps.filter((s) => s.approvedBy);
}

/** Steps still waiting for an approver, across projects. */
export function pendingApprovals(
    projects: readonly Project[],
): Array<{ project: Project; step: Step }> {
    return projects.flatMap((project) =>
        project.steps
            .filter((s) => !s.approvedBy)
            .map((step) => ({ project, step })),
    );
}

export interface RecentActivityItem {
    project: Project;
    step: Step;
}

/** Every step across the portfolio, newest first — drives the recent-activity list (R7). */
export function recentActivity(projects: readonly Project[]): RecentActivityItem[] {
    return projects
        .flatMap((project) => project.steps.map((step) => ({ project, step })))
        .sort((a, b) => {
            if (a.step.date < b.step.date) return 1;
            if (a.step.date > b.step.date) return -1;
            return 0;
        });
}