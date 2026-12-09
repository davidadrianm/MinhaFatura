'use client';

import { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import TopNavBar from './TopNavBar';
import BottomNavBar from './BottomNavBar';

const SIDEBAR_COLLAPSED_KEY = 'pref_sidebar_collapsed';

interface AuthenticatedShellProps {
  userName: string;
  userEmail: string;
  userAvatar?: string | null;
  initialCollapsed?: boolean;
  children: React.ReactNode;
}

export default function AuthenticatedShell({
  userName,
  userEmail,
  userAvatar,
  initialCollapsed = false,
  children,
}: AuthenticatedShellProps) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (stored !== null) {
        const isCollapsed = stored === 'true';
        setCollapsed(isCollapsed);
        document.cookie = `${SIDEBAR_COLLAPSED_KEY}=${stored}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
      }
    } catch {
      // Ignora erros de storage em ambientes restritos
    }
  }, []);

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
        document.cookie = `${SIDEBAR_COLLAPSED_KEY}=${String(next)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
      } catch {
        // Ignora erros de storage
      }
      return next;
    });
  };

  return (
    <div className="relative z-10 flex h-screen overflow-hidden text-on-background font-sans">
      {/* Sidebar de Navegação (Desktop Only) */}
      <Sidebar
        userName={userName}
        userEmail={userEmail}
        userAvatar={userAvatar}
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
      />

      {/* Conteúdo Principal */}
      <div
        className={`flex-1 flex flex-col h-screen overflow-hidden ml-0 transition-[margin] duration-300 ease-in-out ${
          collapsed ? 'lg:ml-[96px]' : 'lg:ml-[280px]'
        }`}
      >
        {/* TopNavBar */}
        <TopNavBar userName={userName} userAvatar={userAvatar} />

        {/* Scrollable Canvas */}
        <main className="flex-1 overflow-y-auto p-grid-margin pb-32 lg:pb-grid-margin">
          <div className="max-w-[1600px] mx-auto w-full animate-fade-in">
            {children}
          </div>
        </main>

        {/* BottomNavBar (Mobile Only) */}
        <BottomNavBar />
      </div>
    </div>
  );
}
