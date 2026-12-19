import { useNavigate } from 'react-router';
import { cn } from '@/lib/utils';
import { EmptyState, PageHeader } from '../components/ui';
import { BlockRenderer } from './blocks';
import { BESPOKE_PAGES } from './bespokePages';
import type { Block, LayoutType, PageSpec, RegionName } from './types';

/**
 * Turns a manifest page into React. Deterministic by construction: the same
 * manifest always produces the same tree, because every visual decision is
 * made here or inside src/components/ui — never by whatever generated the JSON.
 *
 * `pnpm ui:verify` renders every page three times and fails if the markup
 * differs, which is the guarantee we demo.
 */

// Static class strings per layout — Tailwind cannot see computed class names,
// and an explicit map is also what makes the column split reproducible.
const REGION_CLASS: Record<LayoutType, { left: string; right: string }> = {
    stack: { left: '', right: '' },
    'two-column-60-40': { left: 'lg:col-span-3', right: 'lg:col-span-2' },
    'two-column-50-50': { left: 'lg:col-span-1', right: 'lg:col-span-1' },
    'two-column-70-30': { left: 'lg:col-span-7', right: 'lg:col-span-3' },
};

const GRID_CLASS: Record<LayoutType, string> = {
    stack: '',
    'two-column-60-40': 'grid grid-cols-1 gap-6 lg:grid-cols-5',
    'two-column-50-50': 'grid grid-cols-1 gap-6 lg:grid-cols-2',
    'two-column-70-30': 'grid grid-cols-1 gap-6 lg:grid-cols-10',
};

function Region({ blocks, className }: Readonly<{ blocks?: Block[]; className?: string }>) {
    if (!blocks || blocks.length === 0) return null;
    return (
        <div className={cn('flex flex-col gap-6', className)}>
            {blocks.map((block, index) => (
                <BlockRenderer key={`${block.type}-${index}`} block={block} />
            ))}
        </div>
    );
}

export function PageRenderer({ page }: Readonly<{ page: PageSpec }>) {
    const navigate = useNavigate();

    // Eject hatch: a hand-written page still gets its route and nav entry from
    // the manifest, so structure stays in one place even when markup does not.
    if (page.component) {
        const Bespoke = BESPOKE_PAGES[page.component];
        if (!Bespoke) {
            return (
                <EmptyState
                    tone="error"
                    title="Unknown page component"
                    description={`"${page.component}" is not registered in src/manifest/bespokePages.ts.`}
                />
            );
        }
        return <Bespoke />;
    }

    const layout = page.layout;
    if (!layout) {
        return (
            <EmptyState
                tone="error"
                title="Page has no layout"
                description={`Page "${page.id}" declares neither a layout nor a component.`}
            />
        );
    }

    const actions = (page.actions ?? []).map((action) => ({
        id: action.id,
        label: action.label,
        iconName: action.iconName,
        variant: action.variant,
        onClick: action.href ? () => navigate(action.href as string) : undefined,
    }));

    const regionClass = REGION_CLASS[layout.type];

    return (
        <div className="p-6" data-testid={`page-${page.id}`} data-layout={layout.type}>
            <PageHeader title={page.title} description={page.description} actions={actions} />

            {layout.type === 'stack' ? (
                <Region blocks={layout.regions.main} />
            ) : (
                <div className={GRID_CLASS[layout.type]}>
                    <Region blocks={layout.regions.left} className={regionClass.left} />
                    <Region blocks={layout.regions.right} className={regionClass.right} />
                </div>
            )}
        </div>
    );
}

/** Region names a given layout actually renders — used by ui:verify. */
export function regionsFor(type: LayoutType): RegionName[] {
    return type === 'stack' ? ['main'] : ['left', 'right'];
}
