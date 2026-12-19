import { Link } from 'react-router';
import { EmptyState } from '../components/ui';

/**
 * 404 for unmatched STANDALONE routes.
 *
 * When embedded in the Global Shell the catch-all redirects to the app index
 * instead (see `routes/index.tsx`) — the shell owns the page-level 404.
 */
export function NotFoundPage() {
    return (
        <div className="p-6" data-testid="not-found-page">
            <EmptyState
                iconName="Search"
                title="Page not found"
                description="The page you requested does not exist."
            />
            <div className="mt-4 flex justify-center">
                <Link
                    to="/"
                    className="text-sm font-medium text-primary underline underline-offset-4"
                >
                    Back to home
                </Link>
            </div>
        </div>
    );
}
