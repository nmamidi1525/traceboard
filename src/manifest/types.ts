/**
 * TypeScript mirror of src/manifest/schema/app.schema.json.
 *
 * The JSON Schema is the contract the agent is validated against; these types
 * are the contract the renderer is compiled against. Keep them in step — the
 * `manifest types match schema` test in ui-verify fails the build if a block
 * type exists in one and not the other.
 */

export type LayoutType =
    | 'stack'
    | 'two-column-60-40'
    | 'two-column-50-50'
    | 'two-column-70-30';

export type RegionName = 'main' | 'left' | 'right';

export type BindingFormat = 'text' | 'number' | 'count';

export interface Binding {
    /** Endpoint id declared in src/api/api-catalog.json. */
    endpoint: string;
    /** Dot path into the response body, e.g. "summary.activeSessions". */
    select?: string;
    format?: BindingFormat;
}

export interface ActionSpec {
    id: string;
    label: string;
    iconName?: string;
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    href?: string;
}

export interface CardSpec {
    id: string;
    title: string;
    description?: string;
    iconName?: string;
    metric?: string;
    metricLabel?: string;
    delta?: string;
    trend?: 'up' | 'down' | 'flat';
    binding?: Binding;
    actions?: ActionSpec[];
}

export interface CardGridBlock {
    type: 'cardGrid';
    columns: 1 | 2 | 3 | 4;
    cards: CardSpec[];
}

export interface SectionBlock {
    type: 'section';
    title: string;
    description?: string;
}

export interface TableColumnSpec {
    key: string;
    label: string;
    align?: 'left' | 'right';
    format?: 'text' | 'number' | 'badge';
    /** `true` or absent. `false` is deliberately not expressible. */
    sortable?: true;
}

export interface TableSortSpec {
    key: string;
    direction: 'asc' | 'desc';
}

/** Rows per page. A closed set, so a manifest cannot encode an arbitrary number. */
export type TablePageSize = 5 | 10 | 25 | 50 | 100;

export interface TableBlock {
    type: 'table';
    title?: string;
    columns: TableColumnSpec[];
    binding: Binding;
    defaultSort?: TableSortSpec;
    pageSize?: TablePageSize;
    emptyMessage?: string;
}

export interface FormFieldSpecJson {
    name: string;
    label: string;
    type: 'text' | 'email' | 'password' | 'number' | 'tel' | 'date' | 'textarea' | 'select' | 'checkbox';
    required?: boolean;
    placeholder?: string;
    help?: string;
    minLength?: number;
    pattern?: string;
    options?: Array<{ value: string; label: string }>;
}

export interface FormBlock {
    type: 'form';
    title: string;
    description?: string;
    columns?: 1 | 2;
    fields: FormFieldSpecJson[];
    submit: {
        endpoint: string;
        method?: 'POST' | 'PUT' | 'PATCH';
        label: string;
        successMessage?: string;
    };
}

export type Block = CardGridBlock | SectionBlock | TableBlock | FormBlock;

/** Every block type the renderer knows how to draw. Used by the parity test. */
export const BLOCK_TYPES = ['cardGrid', 'section', 'table', 'form'] as const;

export interface PageLayout {
    type: LayoutType;
    regions: Partial<Record<RegionName, Block[]>>;
}

export interface PageSpec {
    id: string;
    route: string;
    title: string;
    description?: string;
    iconName: string;
    showInNav?: boolean;
    actions?: ActionSpec[];
    /** Composed page. Mutually exclusive with `component`. */
    layout?: PageLayout;
    /** Escape hatch to a hand-written page registered in bespokePages.ts. */
    component?: string;
}

export interface AppManifest {
    $schema?: string;
    pages: PageSpec[];
}
