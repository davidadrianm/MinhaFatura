'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { AppNotification, NotificationCategory } from '@/lib/notifications';

const READ_STORAGE_KEY = 'pref_read_notifications';

const CATEGORY_PREF_KEY: Record<NotificationCategory, string> = {
  invoice_due: 'pref_notify_invoice_due',
  debtor_pending: 'pref_notify_debtors',
  invoice_closing: 'pref_notify_invoice_close',
  limit_exceeded: 'pref_notify_limit_exceeded',
};

function isCategoryEnabled(category: NotificationCategory): boolean {
  try {
    const val = localStorage.getItem(CATEGORY_PREF_KEY[category]);
    // Padrão: todas ativas se o usuário nunca desativou
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

function loadReadIds(): Set<string> {
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(ids: Set<string>) {
  try {
    const trimmed = [...ids].slice(-200);
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignora erros de storage
  }
}

export default function NotificationBell() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [allNotifications, setAllNotifications] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [prefsVersion, setPrefsVersion] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && Array.isArray(data.notifications)) {
        setAllNotifications(data.notifications);
      }
    } catch {
      // Silencioso em caso de queda temporária de rede
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setReadIds(loadReadIds());
    fetchNotifications();
  }, [pathname, fetchNotifications]);

  useEffect(() => {
    const onPrefsUpdated = () => {
      setPrefsVersion((v) => v + 1);
      fetchNotifications();
    };
    window.addEventListener('notifications-prefs-updated', onPrefsUpdated);
    return () => window.removeEventListener('notifications-prefs-updated', onPrefsUpdated);
  }, [fetchNotifications]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Filtra pelas categorias habilitadas nas preferências do usuário
  void prefsVersion;
  const visibleNotifications = allNotifications.filter((n) => isCategoryEnabled(n.category));
  const unreadCount = visibleNotifications.filter((n) => !readIds.has(n.id)).length;

  const handleToggle = () => {
    const next = !isOpen;
    setIsOpen(next);
    if (next) {
      fetchNotifications();
    }
  };

  const markAsRead = (id: string) => {
    const next = new Set(readIds);
    next.add(id);
    setReadIds(next);
    saveReadIds(next);
  };

  const markAllAsRead = () => {
    const next = new Set(readIds);
    for (const n of visibleNotifications) {
      next.add(n.id);
    }
    setReadIds(next);
    saveReadIds(next);
  };

  const getSeverityStyles = (severity: AppNotification['severity']) => {
    if (severity === 'error') {
      return {
        chip: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
        badge: 'bg-error-container text-on-error-container',
      };
    }
    if (severity === 'warning') {
      return {
        chip: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/25',
        badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
      };
    }
    return {
      chip: 'bg-secondary/15 text-secondary border-secondary/25',
      badge: 'bg-secondary/10 text-secondary',
    };
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notificações"
        aria-expanded={isOpen}
        title={unreadCount > 0 ? `${unreadCount} notificação(ões) não lida(s)` : 'Notificações'}
        className={`relative w-10 h-10 flex items-center justify-center rounded-xl transition-all cursor-pointer ${
          isOpen
            ? 'text-secondary bg-secondary/15'
            : 'text-on-surface-variant hover:text-secondary hover:bg-secondary/10'
        }`}
      >
        <span className={`material-symbols-outlined text-[22px] ${unreadCount > 0 ? 'icon-fill' : ''}`}>
          notifications
        </span>
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-gradient text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-surface-container-lowest shadow-sm">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed sm:absolute right-3 sm:right-0 top-[76px] sm:top-full sm:mt-sm w-[calc(100vw-24px)] sm:w-[380px] max-h-[75vh] flex flex-col bg-surface-container-lowest border border-outline-variant/50 rounded-2xl shadow-2xl z-50 overflow-hidden animate-fade-in">
          {/* Header */}
          <div className="px-md py-sm border-b border-outline-variant/20 flex items-center justify-between gap-sm bg-surface-container-low/50">
            <div className="flex items-center gap-xs">
              <span className="text-body-md font-bold text-on-surface">Notificações</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-secondary/15 text-secondary text-[10px] font-extrabold">
                  {unreadCount} nova{unreadCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-bold text-secondary hover:underline cursor-pointer"
              >
                Marcar todas como lidas
              </button>
            )}
          </div>

          {/* Lista */}
          <div className="flex-1 overflow-y-auto divide-y divide-outline-variant/15">
            {loading && visibleNotifications.length === 0 ? (
              <div className="py-10 flex flex-col items-center justify-center gap-xs text-on-surface-variant">
                <span className="material-symbols-outlined animate-spin text-secondary text-[24px]">
                  progress_activity
                </span>
                <span className="text-xs">Verificando alertas...</span>
              </div>
            ) : visibleNotifications.length === 0 ? (
              <div className="py-10 px-md flex flex-col items-center justify-center text-center gap-xs">
                <span className="w-11 h-11 rounded-2xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center mb-1">
                  <span className="material-symbols-outlined icon-fill text-[24px]">check_circle</span>
                </span>
                <p className="text-body-sm font-bold text-on-surface">Tudo em dia!</p>
                <p className="text-[11px] text-on-surface-variant max-w-[240px]">
                  Nenhuma fatura vencendo, atrasada ou devedor pendente no momento.
                </p>
              </div>
            ) : (
              visibleNotifications.map((notif) => {
                const isUnread = !readIds.has(notif.id);
                const styles = getSeverityStyles(notif.severity);
                return (
                  <Link
                    key={notif.id}
                    href={notif.href}
                    onClick={() => {
                      markAsRead(notif.id);
                      setIsOpen(false);
                    }}
                    className={`flex items-start gap-sm p-md transition-colors hover:bg-surface-container-low/60 ${
                      isUnread ? 'bg-secondary/[0.04]' : 'opacity-75'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${styles.chip}`}
                    >
                      <span className="material-symbols-outlined icon-fill text-[18px]">{notif.icon}</span>
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-xs">
                        <p className="text-xs font-bold text-on-surface leading-snug">{notif.title}</p>
                        {isUnread && (
                          <span
                            className="w-2 h-2 rounded-full bg-secondary shrink-0 mt-1"
                            title="Não lida"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-on-surface-variant mt-0.5 leading-relaxed">
                        {notif.message}
                      </p>
                      <span
                        className={`inline-block mt-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${styles.badge}`}
                      >
                        {notif.dateLabel}
                      </span>
                    </div>
                  </Link>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-md py-xs border-t border-outline-variant/20 bg-surface-container-low/40 flex items-center justify-between">
            <span className="text-[10px] text-on-surface-variant">
              Atualizado automaticamente
            </span>
            <Link
              href="/profile"
              onClick={() => setIsOpen(false)}
              className="text-[11px] font-bold text-secondary hover:underline flex items-center gap-0.5"
            >
              <span className="material-symbols-outlined text-[14px]">tune</span>
              <span>Configurar alertas</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
