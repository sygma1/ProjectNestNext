'use client';
import { ResourcePage } from '@/components/resource-page';
export default function ProjectsPage() { return <ResourcePage title="Projects" description="Browse projects, environments, and team assignments." endpoint="/projects" nameKey="name" fields={[{ key: 'name', label: 'Project name', required: true }, { key: 'environment', label: 'Environment', required: true }, { key: 'teamId', label: 'Team', type: 'select', required: true, optionsEndpoint: '/teams', optionValue: 'id', optionLabel: 'name', relationKey: 'team', relationLabel: 'name' }]} />; }
