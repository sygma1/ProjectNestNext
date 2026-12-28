'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
import type { AuthUser, Role } from './types';

interface AuthContextValue {
    user: AuthUser | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    register: (email: string, password: string) => Promise<void>;
    logout: () => void;
    refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(() => {
        if (typeof window === 'undefined') return null;
        const cached = localStorage.getItem('cloudops.user');
        if (!cached) return null;
        try { return JSON.parse(cached) as AuthUser; } catch { localStorage.removeItem('cloudops.user'); return null; }
    });
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    const refresh = async () => {
        const token = localStorage.getItem('cloudops.token');
        if (!token) { setUser(null); setLoading(false); return; }
        try {
            const profile = await api<AuthUser>('/users/me');
            setUser(profile);
            localStorage.setItem('cloudops.user', JSON.stringify(profile));
        } catch {
            localStorage.removeItem('cloudops.token');
            localStorage.removeItem('cloudops.user');
            setUser(null);
        } finally { setLoading(false); }
    };

    useEffect(() => {
        const timer = window.setTimeout(() => { void refresh(); }, 0);
        const handleLogout = () => { setUser(null); router.replace('/login'); };
        window.addEventListener('cloudops:logout', handleLogout);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener('cloudops:logout', handleLogout);
        };
    }, [router]);

    const login = async (email: string, password: string) => {
        const result = await api<{ accessToken: string; user: AuthUser }>('/auth/login', {
            method: 'POST', body: JSON.stringify({ email, password }),
        });
        localStorage.setItem('cloudops.token', result.accessToken);
        localStorage.setItem('cloudops.user', JSON.stringify(result.user));
        setUser(result.user);
    };

    const register = async (email: string, password: string) => {
        await api<AuthUser>('/auth/register', {
            method: 'POST', body: JSON.stringify({ email, password }),
        });
    };

    const logout = () => {
        localStorage.removeItem('cloudops.token');
        localStorage.removeItem('cloudops.user');
        setUser(null);
        router.replace('/login');
    };

    return <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within AuthProvider');
    return context;
}

export function canManage(role: Role | undefined) {
    return role === 'Admin' || role === 'DevOps';
}

export function isAdmin(role: Role | undefined) {
    return role === 'Admin';
}
