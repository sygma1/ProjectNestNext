import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from '@/app/(app)/dashboard/page';
import type { DashboardSummary } from '@/lib/types';

const summaryWithoutMetrics: DashboardSummary = {
    counts: {
        users: 0,
        teams: 0,
        projects: 0,
        servers: 0,
        activeServers: 0,
        applications: 0,
    },
    metrics: {
        samples: 0,
        averageCpu: null,
        averageRam: null,
        availabilityPercent: null,
        from: '',
        to: '',
    },
    alerts: {
        total: 0,
        enabled: 0,
        incidents: { total: 0, open: 0, resolved: 0, bySeverity: {} },
    },
};

describe('DashboardPage', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('renders without crashing when the API has no metric samples', async () => {
        vi.stubGlobal('fetch', vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
            const data = String(input).includes('/dashboard/summary')
                ? summaryWithoutMetrics
                : { data: [] };
            return new Response(JSON.stringify(data), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        }));

        render(<DashboardPage />);

        expect(await screen.findByText('No metric data')).toBeInTheDocument();
        expect(screen.getAllByText('—')).toHaveLength(2);
    });
});
