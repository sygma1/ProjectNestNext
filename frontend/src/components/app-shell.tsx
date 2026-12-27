'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, AppWindow, BellRing, Boxes, Gauge, LayoutDashboard, LogOut, Menu, Server, Settings, ShieldCheck, Users, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth, isAdmin } from '@/lib/auth';

const items = [
    { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { href: '/projects', label: 'Projects', icon: Boxes },
    { href: '/teams', label: 'Teams', icon: Users },
    { href: '/servers', label: 'Servers', icon: Server },
    { href: '/applications', label: 'Applications', icon: AppWindow },
    { href: '/monitoring', label: 'Monitoring', icon: Activity },
    { href: '/alerts', label: 'Alerts', icon: BellRing },
    { href: '/profile', label: 'Profile', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const { user, logout } = useAuth();
    const [open, setOpen] = useState(false);
    const navItems = isAdmin(user?.role) ? [...items, { href: '/users', label: 'Users', icon: ShieldCheck }] : items;

    return <div className="app-shell">
        <aside className={open ? 'sidebar open' : 'sidebar'}>
            <div className="brand"><div className="brand-mark"><Gauge size={21} /></div><div><strong>CloudOps</strong><span>Manager</span></div><button className="icon-button sidebar-close" onClick={() => setOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
            <nav aria-label="Primary navigation">
                {navItems.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={pathname.startsWith(href) ? 'nav-link active' : 'nav-link'} onClick={() => setOpen(false)}><Icon size={18} /><span>{label}</span></Link>)}
            </nav>
            <div className="sidebar-user"><div className="avatar">{(user?.displayName || user?.email || 'U').charAt(0).toUpperCase()}</div><div><strong>{user?.displayName || user?.email?.split('@')[0]}</strong><span>{user?.role}</span></div><button className="icon-button" onClick={() => logout()} aria-label="Log out"><LogOut size={17} /></button></div>
        </aside>
        {open && <button className="backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
        <main className="main-panel">
            <header className="topbar"><button className="icon-button menu-button" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={20} /></button><div className="topbar-context"><span>Cloud operations</span><strong>{navItems.find(i => pathname.startsWith(i.href))?.label || 'Workspace'}</strong></div><div className="topbar-status"><i />API session active</div></header>
            <div className="content">{children}</div>
        </main>
    </div>;
}
