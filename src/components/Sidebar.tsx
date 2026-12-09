'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

interface SidebarProps {
  userName: string;
  userEmail: string;
  userAvatar?: string | null;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export default function Sidebar({
  userName,
  userEmail,
  userAvatar,
  collapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const menuItems = [
    { name: 'Resumo', href: '/dashboard', icon: 'dashboard' },
    { name: 'Cartões', href: '/cards', icon: 'credit_card' },
    { name: 'Transações', href: '/transactions', icon: 'payments' },
    { name: 'Faturas', href: '/invoices', icon: 'calendar_month' },
    { name: 'Categorias', href: '/categories', icon: 'category' },
    { name: 'Gastos Compartilhados', href: '/debtors', icon: 'group' },
  ];

  const handleLogout = async () => {
    const res = await fetch('/api/auth/logout', { method: 'POST' });
    if (res.ok) {
      router.push('/');
      router.refresh();
    }
  };

  const isActive = (href: string) => {
    if (href === '/dashboard' && pathname === '/dashboard') return true;
    if (href !== '/dashboard' && pathname.startsWith(href)) return true;
    return false;
  };

  const userInitials = userName
    ? userName
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()
    : 'US';

  return (
    <aside
      className={`fixed left-0 top-0 h-screen hidden lg:flex flex-col justify-between py-lg z-50 transition-[width,padding] duration-300 ease-in-out ${
        collapsed ? 'w-[96px] pl-md pr-xs' : 'w-[280px] px-md'
      }`}
    >
      {/* Painel de vidro flutuante */}
      <div className="absolute inset-3 right-0 rounded-[28px] glass shadow-card" aria-hidden="true" />

      {/* Botão flutuante para recolher / expandir o menu lateral */}
      {onToggleCollapse && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="absolute -right-3.5 top-9 z-20 w-7 h-7 rounded-full bg-surface-container-lowest border border-outline-variant/50 shadow-md flex items-center justify-center text-on-surface-variant hover:text-secondary hover:border-secondary/40 hover:scale-105 active:scale-95 transition-all cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">
            {collapsed ? 'chevron_right' : 'chevron_left'}
          </span>
        </button>
      )}

      <div className={`relative pt-xs ${collapsed ? 'px-0' : 'px-xs'}`}>
        {/* Brand/Logo Header */}
        <div
          className={`flex items-center mb-xl ${
            collapsed ? 'justify-center px-0' : 'gap-sm px-sm'
          }`}
          title={collapsed ? 'MinhaFatura' : undefined}
        >
          <div className="w-11 h-11 rounded-2xl bg-brand-gradient shadow-glow flex items-center justify-center text-white shrink-0">
            <span className="material-symbols-outlined icon-fill text-[24px]">credit_card_heart</span>
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <h1 className="text-headline-sm font-extrabold tracking-tight text-on-surface leading-tight">
                Minha<span className="text-brand-gradient">Fatura</span>
              </h1>
              <p className="text-[11px] font-medium text-on-surface-variant truncate">Seu melhor gestor de cartão.</p>
            </div>
          )}
        </div>

        {!collapsed ? (
          <p className="px-sm mb-xs text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-variant/70">Menu</p>
        ) : (
          <div className="mx-auto w-8 h-px bg-outline-variant/30 mb-sm" aria-hidden="true" />
        )}

        {/* Navigation Menu */}
        <ul className="flex flex-col gap-1">
          {menuItems.map((item) => {
            const active = isActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  title={collapsed ? item.name : undefined}
                  aria-label={item.name}
                  className={`group flex items-center rounded-xl transition-all duration-200 active:scale-[0.98] ${
                    collapsed
                      ? 'justify-center mx-auto w-11 h-11 p-0'
                      : 'gap-sm px-sm py-[10px]'
                  } ${
                    active
                      ? 'nav-active font-semibold'
                      : `text-on-surface-variant hover:text-on-surface hover:bg-secondary/8 ${collapsed ? '' : 'hover:translate-x-0.5'}`
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[22px] transition-transform duration-200 ${active ? '' : 'group-hover:scale-110 group-hover:text-secondary'}`}
                    style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  >
                    {item.icon}
                  </span>
                  {!collapsed && (
                    <>
                      <span className="text-label-md font-label-md truncate">{item.name}</span>
                      {active && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-white/90 shadow-[0_0_8px_rgba(255,255,255,0.9)]" />}
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {/* User Actions & Session Info */}
      <div className={`relative pb-xs ${collapsed ? 'px-0 flex flex-col items-center' : 'px-xs'}`}>
        {/* Profile Details */}
        <Link
          href="/profile"
          className={`flex items-center rounded-2xl bg-surface-container-low/70 border border-outline-variant/30 hover:border-secondary/40 hover:bg-secondary/5 transition-all cursor-pointer group ${
            collapsed ? 'p-1 justify-center' : 'p-sm gap-sm'
          }`}
          title={collapsed ? `${userName || 'Usuário'} — Ver perfil` : 'Ver perfil'}
        >
          <div className="relative w-10 h-10 rounded-full p-[2px] bg-brand-gradient shrink-0">
            <div className="w-full h-full rounded-full bg-surface-container-lowest text-secondary flex items-center justify-center font-bold text-sm select-none overflow-hidden">
              {userAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={userAvatar}
                  alt={userName}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                userInitials
              )}
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-surface-container-lowest" />
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 min-w-0">
                <p className="text-label-md text-on-surface truncate group-hover:text-secondary transition-colors font-semibold">{userName || 'Usuário'}</p>
                <p className="text-[11px] text-on-surface-variant truncate">{userEmail || 'email@email.com'}</p>
              </div>
              <span className="material-symbols-outlined text-[18px] text-on-surface-variant group-hover:text-secondary group-hover:translate-x-0.5 transition-all">chevron_right</span>
            </>
          )}
        </Link>

        <button
          onClick={handleLogout}
          title={collapsed ? 'Sair da Conta' : undefined}
          aria-label="Sair da Conta"
          className={`mt-xs flex items-center rounded-xl text-on-surface-variant hover:bg-error/10 hover:text-error transition-colors active:scale-[0.98] cursor-pointer ${
            collapsed ? 'justify-center w-11 h-11 p-0' : 'w-full gap-sm px-sm py-[10px]'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">logout</span>
          {!collapsed && <span className="text-label-md font-label-md">Sair da Conta</span>}
        </button>
      </div>
    </aside>
  );
}
