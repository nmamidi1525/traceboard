import React from 'react';

interface ErrorBoundaryProps {
    /** Short label included in the console error, e.g. "Root" or "Settings". */
    label: string;
    children: React.ReactNode;
    /** Optional custom fallback. Receives the error and a reset callback. */
    fallback?: (error: Error, reset: () => void) => React.ReactNode;
}

interface ErrorBoundaryState {
    error: Error | null;
}

/**
 * Catches render-time errors anywhere below it and shows a recoverable fallback
 * instead of unmounting the whole tree to a blank page.
 *
 * Mounted twice on purpose:
 *   - bootstrap.tsx wraps the standalone root.
 *   - Console.tsx wraps the embedded surface, so a crash in
 *     this app degrades to a panel inside the shell rather than taking the
 *     entire shell down with it.
 *
 * Class component by necessity — React has no hook equivalent of
 * componentDidCatch / getDerivedStateFromError.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = { error: null };
        this.reset = this.reset.bind(this);
    }

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { error };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo): void {
        console.error(`[${this.props.label}] render error:`, error, info.componentStack);
    }

    reset(): void {
        this.setState({ error: null });
    }

    render(): React.ReactNode {
        const { error } = this.state;
        if (!error) return this.props.children;

        if (this.props.fallback) return this.props.fallback(error, this.reset);

        return (
            <div
                role="alert"
                data-testid="error-boundary-fallback"
                className="flex flex-col items-center justify-center gap-3 p-8 text-center"
            >
                <h2 className="text-lg font-semibold">Something went wrong</h2>
                <p className="max-w-md text-sm opacity-80">{error.message}</p>
                <button
                    type="button"
                    onClick={this.reset}
                    className="rounded-md border px-3 py-1.5 text-sm font-medium"
                >
                    Try again
                </button>
            </div>
        );
    }
}
