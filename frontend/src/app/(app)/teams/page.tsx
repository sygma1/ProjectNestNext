'use client';
import { ResourcePage } from '@/components/resource-page';
export default function TeamsPage() { return <ResourcePage title="Teams" description="Organize users and project ownership." endpoint="/teams" nameKey="name" fields={[{ key: 'name', label: 'Team name', required: true }, { key: 'userIds', label: 'Users', type: 'multi-select', optionsEndpoint: '/users', optionValue: 'id', optionLabel: 'email', createOnly: true, adminOnly: true, hideFromList: true }]} />; }
