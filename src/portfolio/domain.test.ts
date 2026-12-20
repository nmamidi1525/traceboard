import { describe, expect, it } from 'vitest';
import {
    averageScore,
    deriveScore,
    deriveVerdict,
    givenApprovals,
    pendingApprovals,
        recentActivity,
    releasable,
    type Finding,
    type Gate,
    type Project,
    type Result,
    type Severity,
    type Stage,
    type Step,
} from './domain';

// ── fixture builders ─────────────────────────────────────────────────────────

function step(result: Result, approved = true): Step {
    return {
        id: 's-1',
        command: '/build',
        agent: 'Implementer',
        approvedBy: approved ? 'A. Rao' : undefined,
        commit: 'abc1234',
        date: '2026-12-10T09:00:00Z',
        result,
    };
}

function gate(passed: boolean): Gate {
    return { name: passed ? 'Typecheck' : 'Unit tests', passed };
}

function finding(severity: Severity, fixed: boolean): Finding {
    return { id: 'f-1', severity, title: 'finding', fixed };
}

function project(overrides: Partial<Project> & { stage: Stage }): Project {
    return {
        id: 'p',
        name: 'Project',
        owner: 'A. Rao',
        stack: 'React',
        steps: [step('Passed'), step('Passed'), step('Passed'), step('Passed')],
        gates: [gate(true), gate(true), gate(true), gate(true)],
        findings: [],
        changes: [],
        ...overrides,
    };
}

// ── R4: Trace score ──────────────────────────────────────────────────────────

describe('R4 deriveScore', () => {
    const base = { stage: 'Finish' as Stage };

    it('scores a fully green, fully approved project 100', () => {
        expect(deriveScore(project(base))).toBe(100);
    });

    it('scores 0 when gates, steps and the blocking bonus all fail', () => {
            const p = project({
                ...base,
                gates: [gate(false)],
                steps: [step('Failed', false)],
                findings: [finding('Blocking', false)],
            });
            expect(deriveScore(p)).toBe(0);
        });

        it('still keeps the approval bonus when only gates and blocking fail', () => {
            const p = project({
                ...base,
                gates: [gate(false)],
                findings: [finding('Blocking', false)],
            });
            // 0 gates + 30 steps + 0 blocking + 10 approval
            expect(deriveScore(p)).toBe(40);
    });

    it('withholds the 20-point blocking bonus when a Blocking finding is unfixed', () => {
        const p = project({ ...base, findings: [finding('Blocking', false)] });
        expect(deriveScore(p)).toBe(80); // 40 + 30 + 0 + 10
    });

    it('gives the 20-point bonus back when the Blocking finding is fixed', () => {
        const p = project({ ...base, findings: [finding('Blocking', true)] });
        expect(deriveScore(p)).toBe(100);
    });

    it('withholds the 10-point approval bonus when a step has no approver', () => {
        const p = project({ ...base, steps: [step('Passed'), step('Passed', false), step('Passed')] });
        // gates 40 + steps 30 + blocking 20 + approval 0
        expect(deriveScore(p)).toBe(90);
    });

    it('scales the gate term by how many gates passed', () => {
        const p = project({ ...base, gates: [gate(true), gate(true), gate(true), gate(false)] });
        // 40*(3/4=30) + 30 + 20 + 10 = 90
        expect(deriveScore(p)).toBe(90);
    });

    it('scales the step term by how many steps passed', () => {
        const p = project({ ...base, steps: [step('Passed'), step('Passed'), step('Passed'), step('Failed')] });
        // 40 + 30*(3/4=22.5) + 20 + 10 = 92.5 → 93
        expect(deriveScore(p)).toBe(93);
    });
});

// ── R3: verdict ──────────────────────────────────────────────────────────────

describe('R3 deriveVerdict', () => {
    it('Blocked when an unfixed Blocking finding exists', () => {
        expect(deriveVerdict(project({ stage: 'Finish', findings: [finding('Blocking', false)] }))).toBe(
            'Blocked',
        );
    });

    it('Blocked when a gate is red (failed)', () => {
        expect(deriveVerdict(project({ stage: 'Finish', gates: [gate(false)] }))).toBe('Blocked');
    });

    it('Needs attention when a step has result Needs rework', () => {
        expect(deriveVerdict(project({ stage: 'Finish', steps: [step('Needs rework')] }))).toBe(
            'Needs attention',
        );
    });

    it('Needs attention when a Should-fix finding is unfixed', () => {
        expect(
            deriveVerdict(project({ stage: 'Finish', findings: [finding('Should fix', false)] })),
        ).toBe('Needs attention');
    });

    it('Ready to release when clean and the stage is Finish', () => {
        expect(deriveVerdict(project({ stage: 'Finish' }))).toBe('Ready to release');
    });

    it('Ready to release when clean and the stage is Deployed', () => {
        expect(deriveVerdict(project({ stage: 'Deployed' }))).toBe('Ready to release');
    });

    it('Needs attention (not ready) when clean but the stage is still in progress', () => {
        expect(deriveVerdict(project({ stage: 'Build' }))).toBe('Needs attention');
    });

    it('ignores a fixed Blocking finding when deciding Blocked', () => {
        expect(deriveVerdict(project({ stage: 'Deployed', findings: [finding('Blocking', true)] }))).toBe(
            'Ready to release',
        );
    });
});

// ── aggregates ───────────────────────────────────────────────────────────────

describe('averageScore', () => {
    it('averages the derived scores', () => {
        const high = project({ id: 'a', stage: 'Finish' });
        const low = project({ id: 'b', stage: 'Finish', findings: [finding('Blocking', false)] });
        expect(averageScore([high, low])).toBe(90); // (100 + 80) / 2
    });

    it('returns 0 for an empty list', () => {
        expect(averageScore([])).toBe(0);
    });
});

describe('releasable', () => {
    it('includes Deployed projects and clean Finish projects', () => {
        const deployed = project({ id: 'a', stage: 'Deployed' });
        const finished = project({ id: 'b', stage: 'Finish' });
        const building = project({ id: 'c', stage: 'Build' });
        expect(releasable([deployed, finished, building]).map((p) => p.id)).toEqual(['a', 'b']);
    });
});

describe('givenApprovals and pendingApprovals', () => {
    it('givenApprovals returns only the steps that have an approver', () => {
        const p = project({ stage: 'Build', steps: [step('Passed'), step('Passed', false)] });
        expect(givenApprovals(p).map((s) => s.id)).toEqual(['s-1']);
    });

    it('pendingApprovals returns the steps still waiting for an approver', () => {
        const waiting = project({ id: 'a', stage: 'Build', steps: [step('Passed'), step('Passed', false)] });
        const all = project({ id: 'b', stage: 'Build', steps: [step('Passed')] });
        const result = pendingApprovals([waiting, all]);
        expect(result).toHaveLength(1);
        expect(result[0].project.id).toBe('a');
    });
});

        describe('recentActivity', () => {
            it('returns every step across projects, newest first', () => {
                const older = project({
                    id: 'a',
                    stage: 'Build',
                    steps: [{ ...step('Passed'), id: 's1', date: '2026-12-10T09:00:00Z' }],
                });
                const newer = project({
                    id: 'b',
                    stage: 'Build',
                    steps: [{ ...step('Passed'), id: 's2', date: '2026-12-15T09:00:00Z' }],
                });
                const result = recentActivity([older, newer]);
                expect(result.map((r) => r.step.id)).toEqual(['s2', 's1']);
            });

            it('returns an empty list when no project has steps', () => {
                expect(recentActivity([project({ id: 'a', stage: 'Build', steps: [] })])).toEqual([]);
            });
        });