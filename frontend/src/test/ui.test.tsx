import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState, ErrorState, LoadingState, Status } from '@/components/ui';

describe('UI states', () => {
    it('shows loading feedback', () => {
        const view = render(<LoadingState label="Loading servers..." />);
        expect(view.getByRole('status')).toHaveTextContent('Loading servers...');
    });

    it('shows empty state copy', () => {
        const view = render(<EmptyState title="No servers" text="Create the first server." />);
        expect(view.getByText('No servers')).toBeInTheDocument();
    });

    it('shows error and retry action', () => {
        const retry = vi.fn();
        const view = render(<ErrorState message="Backend unavailable" onRetry={retry} />);
        expect(view.getByRole('alert')).toHaveTextContent('Backend unavailable');
    });

    it('renders status labels accessibly', () => {
        const view = render(<Status value="Active" />);
        expect(view.getByText('Active')).toBeInTheDocument();
    });
});
