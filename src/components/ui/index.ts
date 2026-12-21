/**
 * The TraceBoard UI kit.
 *
 * Rule SPA-K: pages and manifest blocks import from here and nowhere else.
 * Styling lives in these components and in src/styles/tokens.css — never in a
 * page, never in agent output. `pnpm ui:verify` enforces it.
 *
 * Built on shadcn conventions: every component composes its classes through
 * `cn()` and every variant axis is a `cva` instance. The `*Variants` exports
 * are additive — they are what a shadcn consumer reaches for when it needs the
 * look without the component. The component names, props and defaults below
 * are the stable contract and have not changed.
 */
export { AppCard, cardDeltaVariants, type AppCardProps, type CardAction } from './AppCard';
export { AppForm, validate, type AppFormProps, type FormFieldSpec } from './AppForm';
export { Button, buttonVariants, type ButtonProps, type ButtonVariant } from './Button';
export { CardGrid, cardGridVariants, type CardGridProps, type GridColumns } from './CardGrid';
export {
    DataTable,
    badgeVariants,
    type DataTableProps,
    type TableColumn,
    type TableSort,
} from './DataTable';
export { EmptyState, emptyStateIconVariants, type EmptyStateProps } from './EmptyState';
export {
    Field,
    fieldControlVariants,
    fieldCheckboxVariants,
    type FieldProps,
    type FieldType,
    type FieldOption,
} from './Field';
export { Icon, iconElement, ICON_NAMES, ICON_REGISTRY, DEFAULT_ICON_NAME, type IconName } from './Icon';
export { NavTabs, navTabVariants, type NavTabsProps, type NavTabItem } from './NavTabs';
export { PageHeader, type PageHeaderProps, type PageHeaderAction } from './PageHeader';
export { Surface, surfaceVariants, type SurfaceProps } from './Surface';
export { SummaryTile, type SummaryTileProps, type SummaryTileTone } from './SummaryTile';
export { VerdictBadge, type VerdictBadgeProps, type VerdictBadgeTone } from './VerdictBadge';
