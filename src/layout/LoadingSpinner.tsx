interface LoadingSpinnerProps {
    /** Accessible label announced by screen readers. Defaults to "Loading". */
    label?: string;
    /** Fill the viewport height. Use for route-level suspense fallbacks. */
    fullPage?: boolean;
}

/**
 * Route- and panel-level loading indicator.
 *
 * `role="status"` + `aria-live="polite"` means assistive tech announces the
 * label without stealing focus; the visual spinner is aria-hidden so it isn't
 * read out twice.
 */
export function LoadingSpinner({ label = 'Loading', fullPage = false }: Readonly<LoadingSpinnerProps>) {
    return (
        <div
            role="status"
            aria-live="polite"
            data-testid="loading-spinner"
            className={`flex items-center justify-center gap-3 p-8 ${fullPage ? 'min-h-screen' : ''}`}
        >
            <span
                aria-hidden="true"
                className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
            <span className="text-sm opacity-80">{label}</span>
        </div>
    );
}
