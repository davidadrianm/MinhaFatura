'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  DASHBOARD_BLOCKS,
  DASHBOARD_HIDDEN_KEY,
  DASHBOARD_ORDER_KEY,
  DEFAULT_DASHBOARD_ORDER,
  parseDashboardHidden,
  type DashboardBlockId,
} from '@/lib/dashboard-blocks';

interface UserProfile {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  avatarUrl?: string | null;
}

interface Stats {
  cards: number;
  categories: number;
  debtors: number;
  transactions: number;
  totalLimit?: number;
}

export default function ProfilePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'info' | 'parameters' | 'security' | 'reset'>('info');
  const [activeSubTab, setActiveSubTab] = useState<'appearance' | 'preferences' | 'notifications'>('appearance');

  // Form states for general preferences
  const [currency, setCurrency] = useState('BRL');
  const [centRounding, setCentRounding] = useState('first');
  const [showTxByInvoice, setShowTxByInvoice] = useState(false);
  const [limitAlertPercent, setLimitAlertPercent] = useState(100);
  const [hiddenDashboardBlocks, setHiddenDashboardBlocks] = useState<DashboardBlockId[]>([]);
  const [prefSuccess, setPrefSuccess] = useState('');
  const [prefError, setPrefError] = useState('');

  // Form states for notification preferences
  const [notifyInvoiceDue, setNotifyInvoiceDue] = useState(true);
  const [notifyDebtors, setNotifyDebtors] = useState(true);
  const [notifyInvoiceClose, setNotifyInvoiceClose] = useState(true);
  const [notifyLimitExceeded, setNotifyLimitExceeded] = useState(true);
  const [notifSuccess, setNotifSuccess] = useState('');
  const [notifError, setNotifError] = useState('');

  // Form states for profile info
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [infoLoading, setInfoLoading] = useState(false);
  const [infoError, setInfoError] = useState('');
  const [infoSuccess, setInfoSuccess] = useState('');

  // Form states for appearance
  const [selectedTheme, setSelectedTheme] = useState<'light' | 'dark' | 'system'>('light');
  const [themeError, setThemeError] = useState('');
  const [themeSuccess, setThemeSuccess] = useState('');

  // Form states for password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passLoading, setPassLoading] = useState(false);
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');

  // States for account resetting
  const [deleteTransactions, setDeleteTransactions] = useState(false);
  const [deleteDebtors, setDeleteDebtors] = useState(false);
  const [deleteCards, setDeleteCards] = useState(false);
  const [deleteAll, setDeleteAll] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  const router = useRouter();

  useEffect(() => {
    fetchProfile();

    // Load preferences from localStorage on client-side mount
    if (typeof window !== 'undefined') {
      const storedCurrency = localStorage.getItem('pref_currency');
      if (storedCurrency) setCurrency(storedCurrency);

      const storedCentRounding = localStorage.getItem('pref_cent_rounding');
      if (storedCentRounding) setCentRounding(storedCentRounding);

      const storedShowTxByInvoice = localStorage.getItem('pref_show_tx_by_invoice');
      if (storedShowTxByInvoice) setShowTxByInvoice(storedShowTxByInvoice === 'true');

      const storedLimitAlert = localStorage.getItem('pref_limit_alert_percent');
      if (storedLimitAlert) {
        const parsed = parseInt(storedLimitAlert, 10);
        if (!isNaN(parsed) && parsed >= 1 && parsed <= 100) {
          setLimitAlertPercent(parsed);
        }
      }

      const storedHiddenBlocks = localStorage.getItem(DASHBOARD_HIDDEN_KEY);
      if (storedHiddenBlocks !== null) {
        setHiddenDashboardBlocks(parseDashboardHidden(storedHiddenBlocks));
      }

      const storedNotifyDue = localStorage.getItem('pref_notify_invoice_due');
      if (storedNotifyDue !== null) setNotifyInvoiceDue(storedNotifyDue === 'true');

      const storedNotifyDebtors = localStorage.getItem('pref_notify_debtors');
      if (storedNotifyDebtors !== null) setNotifyDebtors(storedNotifyDebtors === 'true');

      const storedNotifyInvoice = localStorage.getItem('pref_notify_invoice_close');
      if (storedNotifyInvoice !== null) setNotifyInvoiceClose(storedNotifyInvoice === 'true');

      const storedNotifyLimit = localStorage.getItem('pref_notify_limit_exceeded');
      if (storedNotifyLimit !== null) setNotifyLimitExceeded(storedNotifyLimit === 'true');
    }
  }, []);

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    setPrefSuccess('');
    setPrefError('');

    try {
      localStorage.setItem('pref_currency', currency);
      localStorage.setItem('pref_cent_rounding', centRounding);
      localStorage.setItem('pref_show_tx_by_invoice', showTxByInvoice.toString());
      localStorage.setItem('pref_limit_alert_percent', limitAlertPercent.toString());
      const hiddenSerialized = hiddenDashboardBlocks.join(',');
      localStorage.setItem(DASHBOARD_HIDDEN_KEY, hiddenSerialized);
      document.cookie = `pref_show_tx_by_invoice=${showTxByInvoice.toString()}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
      document.cookie = `pref_limit_alert_percent=${limitAlertPercent.toString()}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
      document.cookie = `${DASHBOARD_HIDDEN_KEY}=${encodeURIComponent(hiddenSerialized)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
      window.dispatchEvent(new Event('notifications-prefs-updated'));
      router.refresh();
      setPrefSuccess('Parâmetros de preferências salvos com sucesso!');
      setTimeout(() => setPrefSuccess(''), 3000);
    } catch {
      setPrefError('Erro ao salvar parâmetros locais.');
    }
  };

  const handleSaveNotifications = (e: React.FormEvent) => {
    e.preventDefault();
    setNotifSuccess('');
    setNotifError('');

    try {
      localStorage.setItem('pref_notify_invoice_due', notifyInvoiceDue.toString());
      localStorage.setItem('pref_notify_debtors', notifyDebtors.toString());
      localStorage.setItem('pref_notify_invoice_close', notifyInvoiceClose.toString());
      localStorage.setItem('pref_notify_limit_exceeded', notifyLimitExceeded.toString());
      window.dispatchEvent(new Event('notifications-prefs-updated'));
      setNotifSuccess('Configurações de notificações salvas com sucesso!');
      setTimeout(() => setNotifSuccess(''), 3000);
    } catch {
      setNotifError('Erro ao salvar preferências de notificações.');
    }
  };

  const fetchProfile = async () => {
    try {
      const res = await fetch('/api/profile');
      const data = await res.json();
      if (data.success) {
        setUser(data.user);
        setStats(data.stats);
        setName(data.user.name);
        setEmail(data.user.email);
        setSelectedTheme(data.user.theme || 'light');
      } else {
        console.error('Erro ao buscar perfil:', data.error);
      }
    } catch (err) {
      console.error('Erro de conexão ao buscar perfil:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTheme = async (themeValue: 'light' | 'dark' | 'system') => {
    setSelectedTheme(themeValue);
    setThemeError('');
    setThemeSuccess('');

    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: themeValue }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setThemeError(data.error || 'Erro ao atualizar tema de preferência.');
      } else {
        setThemeSuccess('Preferência de tema salva com sucesso!');
        // Update client-side class instantly
        if (themeValue === 'dark' || (themeValue === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
        
        // Also update cookie directly via JS
        document.cookie = `theme=${themeValue}; path=/; max-age=${60 * 60 * 24 * 365}`;
      }
    } catch {
      setThemeError('Erro de conexão ao salvar tema.');
    }
  };

  const handleUpdateInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoError('');
    setInfoSuccess('');

    // Validação de e-mail no front-end
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setInfoError('Por favor, insira um e-mail válido.');
      return;
    }

    setInfoLoading(true);

    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setInfoError(data.error || 'Erro ao atualizar dados pessoais.');
      } else {
        setInfoSuccess(data.emailChangePending ? data.message : 'Dados pessoais atualizados com sucesso!');
        setUser(data.user);
        setEmail(data.user.email);
        router.refresh(); // Refresh layout to show new initials/name in NavBars
      }
    } catch {
      setInfoError('Erro de conexão com o servidor.');
    } finally {
      setInfoLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');

    if (newPassword.length < 6) {
      setPassError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }

    const specialCharRegex = /[^a-zA-Z0-9]/;
    if (!specialCharRegex.test(newPassword)) {
      setPassError('A nova senha deve conter pelo menos um caractere especial (ex: !, @, #, $, etc.).');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPassError('A nova senha e a confirmação de senha não coincidem.');
      return;
    }

    setPassLoading(true);

    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setPassError(data.error || 'Erro ao alterar a senha.');
      } else {
        setPassSuccess('Senha atualizada com sucesso!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch {
      setPassError('Erro de conexão com o servidor.');
    } finally {
      setPassLoading(false);
    }
  };

  const handleResetData = async () => {
    if (confirmWord !== 'ZERAR') {
      setResetError('Por favor, digite a palavra ZERAR para confirmar.');
      return;
    }

    setResetLoading(true);
    setResetError('');
    setResetSuccess('');

    try {
      const res = await fetch('/api/profile', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deleteTransactions,
          deleteDebtors,
          deleteCards,
          deleteAll,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setResetError(data.error || 'Erro ao deletar dados da conta.');
      } else {
        setResetSuccess(data.message || 'Dados excluídos com sucesso!');
        setIsResetModalOpen(false);
        setConfirmWord('');
        setDeleteTransactions(false);
        setDeleteDebtors(false);
        setDeleteCards(false);
        setDeleteAll(false);
        
        // Atualiza os dados exibidos no perfil
        await fetchProfile();
        router.refresh();
      }
    } catch {
      setResetError('Erro de conexão ao tentar apagar dados.');
    } finally {
      setResetLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-md animate-pulse">
        <span className="material-symbols-outlined text-[48px] animate-spin text-secondary">progress_activity</span>
        <p className="text-body-md font-body-md text-on-surface-variant font-medium">Carregando perfil...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bg-error-container text-on-error-container p-lg rounded-xl border border-error/15 text-center flex flex-col items-center gap-sm max-w-md mx-auto">
        <span className="material-symbols-outlined text-[36px]">error</span>
        <h3 className="text-headline-sm font-bold">Erro ao Carregar Perfil</h3>
        <p className="text-body-md">Não foi possível carregar as informações do usuário logado.</p>
        <button onClick={fetchProfile} className="mt-2 px-md py-sm bg-error text-on-error rounded-lg font-bold hover:opacity-90">Tentar Novamente</button>
      </div>
    );
  }

  const userInitials = user.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'US';

  const memberSince = new Date(user.createdAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-md items-start">
      
      {/* Coluna da Esquerda: Resumo do Usuário */}
      <section className="col-span-1 bg-surface-container-lowest border border-outline-variant/30 rounded-xl p-lg space-y-lg shadow-card">
        
        {/* Foto / Iniciais & Info Principal */}
        <div className="flex flex-col items-center text-center space-y-sm pb-lg border-b border-outline-variant/20">
          <div className="w-24 h-24 rounded-full bg-secondary-fixed/50 border-2 border-secondary/20 flex items-center justify-center font-bold text-headline-lg text-secondary select-none shadow-md overflow-hidden">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img 
                src={user.avatarUrl} 
                alt={user.name} 
                className="w-full h-full object-cover" 
                referrerPolicy="no-referrer"
              />
            ) : (
              userInitials
            )}
          </div>
          <div>
            <h3 className="text-headline-sm font-bold text-on-surface">{user.name}</h3>
            <p className="text-body-md text-on-surface-variant font-medium">{user.email}</p>
          </div>
          <span className="inline-flex items-center gap-xs px-2.5 py-1 rounded-full bg-surface-container-high text-on-surface-variant text-[10px] font-bold select-none border border-outline-variant/20 mt-1">
            <span className="material-symbols-outlined text-[14px]">calendar_today</span>
            Membro desde {memberSince}
          </span>
        </div>

        {/* Estatísticas Rápidas */}
        <div className="space-y-sm">
          <h4 className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider select-none">Resumo da Conta</h4>
          
          <div className="grid grid-cols-2 gap-sm">
            {/* Cartões */}
            <div className="p-md bg-surface-container-low/60 border border-outline-variant/25 rounded-xl hover:scale-[1.02] hover:bg-surface-container-low transition-all duration-200">
              <span className="material-symbols-outlined text-[20px] text-primary mb-1">credit_card</span>
              <span className="block text-headline-sm font-bold text-on-surface">{stats?.cards || 0}</span>
              <span className="block text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">Cartões</span>
            </div>

            {/* Categorias */}
            <div className="p-md bg-surface-container-low/60 border border-outline-variant/25 rounded-xl hover:scale-[1.02] hover:bg-surface-container-low transition-all duration-200">
              <span className="material-symbols-outlined text-[20px] text-secondary mb-1">category</span>
              <span className="block text-headline-sm font-bold text-on-surface">{stats?.categories || 0}</span>
              <span className="block text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">Categorias</span>
            </div>

            {/* Devedores */}
            <div className="p-md bg-surface-container-low/60 border border-outline-variant/25 rounded-xl hover:scale-[1.02] hover:bg-surface-container-low transition-all duration-200">
              <span className="material-symbols-outlined text-[20px] text-tertiary-container mb-1">group</span>
              <span className="block text-headline-sm font-bold text-on-surface">{stats?.debtors || 0}</span>
              <span className="block text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">Devedores</span>
            </div>

            {/* Transações */}
            <div className="p-md bg-surface-container-low/60 border border-outline-variant/25 rounded-xl hover:scale-[1.02] hover:bg-surface-container-low transition-all duration-200">
              <span className="material-symbols-outlined text-[20px] text-on-surface-variant mb-1">payments</span>
              <span className="block text-headline-sm font-bold text-on-surface">{stats?.transactions || 0}</span>
              <span className="block text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">Compras</span>
            </div>
          </div>
        </div>

      </section>

      {/* Coluna da Direita: Formulários de Configuração */}
      <section className="col-span-1 lg:col-span-2 bg-surface-container-lowest border border-outline-variant/30 rounded-xl shadow-card overflow-hidden">
        
        {/* Navegação de Abas */}
        <div className="flex border-b border-outline-variant/20 bg-surface-container-low">
          <button
            onClick={() => setActiveTab('info')}
            className={`flex-1 py-md px-lg text-label-md font-label-md text-center border-b-2 font-bold cursor-pointer transition-all flex items-center justify-center gap-xs select-none ${
              activeTab === 'info'
                ? 'border-secondary text-secondary bg-surface-container-lowest'
                : 'border-transparent text-on-surface-variant opacity-75 hover:bg-surface-container-high/40'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">person</span>
            Dados Pessoais
          </button>
          <button
            onClick={() => setActiveTab('parameters')}
            className={`flex-1 py-md px-lg text-label-md font-label-md text-center border-b-2 font-bold cursor-pointer transition-all flex items-center justify-center gap-xs select-none ${
              activeTab === 'parameters'
                ? 'border-secondary text-secondary bg-surface-container-lowest'
                : 'border-transparent text-on-surface-variant opacity-75 hover:bg-surface-container-high/40'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">settings</span>
            Parâmetros
          </button>
          <button
            onClick={() => setActiveTab('security')}
            className={`flex-1 py-md px-lg text-label-md font-label-md text-center border-b-2 font-bold cursor-pointer transition-all flex items-center justify-center gap-xs select-none ${
              activeTab === 'security'
                ? 'border-secondary text-secondary bg-surface-container-lowest'
                : 'border-transparent text-on-surface-variant opacity-75 hover:bg-surface-container-high/40'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">shield</span>
            Segurança & Senha
          </button>
          <button
            onClick={() => setActiveTab('reset')}
            className={`flex-1 py-md px-lg text-label-md font-label-md text-center border-b-2 font-bold cursor-pointer transition-all flex items-center justify-center gap-xs select-none ${
              activeTab === 'reset'
                ? 'border-error text-error bg-surface-container-lowest'
                : 'border-transparent text-on-surface-variant opacity-75 hover:bg-surface-container-high/40'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">delete_forever</span>
            Zerar Conta
          </button>
        </div>

        {/* Área de Formulários */}
        <div className="p-lg">
          
          {/* Aba 1: Dados Pessoais */}
          {activeTab === 'info' && (
            <form onSubmit={handleUpdateInfo} className="space-y-md">
              <div className="space-y-1">
                <h3 className="text-headline-sm font-bold text-on-surface">Dados Pessoais</h3>
                <p className="text-label-md text-on-surface-variant">Mantenha seu nome e e-mail de acesso atualizados.</p>
              </div>

              {infoError && (
                <div className="bg-error-container text-on-error-container text-xs px-4 py-3 rounded-lg border border-error/10 flex items-center gap-xs animate-fade-in">
                  <span className="material-symbols-outlined text-base">error</span>
                  <span>{infoError}</span>
                </div>
              )}

              {infoSuccess && (
                <div className="bg-tertiary-container/30 text-on-tertiary-container text-xs px-4 py-3 rounded-lg border border-tertiary-container flex items-center gap-xs animate-fade-in">
                  <span className="material-symbols-outlined text-base">check_circle</span>
                  <span>{infoSuccess}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-md pt-sm">
                <div className="space-y-xs">
                  <label className="block text-label-sm font-label-sm text-on-surface-variant">Nome Completo</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-surface border border-outline-variant text-body-md font-body-md text-on-surface rounded-lg py-sm px-md focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary shadow-sm transition-all"
                  />
                </div>

                <div className="space-y-xs">
                  <label className="block text-label-sm font-label-sm text-on-surface-variant">Endereço de E-mail</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-surface border border-outline-variant text-body-md font-body-md text-on-surface rounded-lg py-sm px-md focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary shadow-sm transition-all"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-md border-t border-outline-variant/10">
                <button
                  type="submit"
                  disabled={infoLoading}
                  className="px-lg py-sm bg-secondary text-on-secondary font-label-md text-label-md rounded-lg hover:opacity-90 active:scale-95 transition-all shadow-sm flex items-center gap-xs cursor-pointer"
                >
                  {infoLoading ? (
                    <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[18px]">save</span>
                      <span>Salvar Alterações</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Aba 2: Parâmetros (Aparência, Preferências Gerais, Notificações) */}
          {activeTab === 'parameters' && (
            <div className="space-y-md animate-fade-in">
              <div className="space-y-1">
                <h3 className="text-headline-sm font-bold text-on-surface">Parâmetros do Sistema</h3>
                <p className="text-label-md text-on-surface-variant">Configure temas, moedas e regras do seu gerenciador financeiro.</p>
              </div>

              {/* Sub-navegação interna */}
              <div className="flex gap-xs border-b border-outline-variant/15 pb-2 mb-md mt-sm select-none">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('appearance')}
                  className={`px-md py-base text-label-md font-bold rounded-lg cursor-pointer transition-colors ${
                    activeSubTab === 'appearance'
                      ? 'bg-secondary/10 text-secondary'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  Aparência
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('preferences')}
                  className={`px-md py-base text-label-md font-bold rounded-lg cursor-pointer transition-colors ${
                    activeSubTab === 'preferences'
                      ? 'bg-secondary/10 text-secondary'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  Preferências Gerais
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('notifications')}
                  className={`px-md py-base text-label-md font-bold rounded-lg cursor-pointer transition-colors ${
                    activeSubTab === 'notifications'
                      ? 'bg-secondary/10 text-secondary'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  Notificações
                </button>
              </div>

              {/* Sub-Aba 2.1: Aparência */}
              {activeSubTab === 'appearance' && (
                <div className="space-y-md animate-fade-in">
                  <div className="space-y-1">
                    <h4 className="text-body-lg font-bold text-on-surface">Aparência do Tema</h4>
                    <p className="text-label-md text-on-surface-variant">Escolha o tema de navegação padrão.</p>
                  </div>

                  {themeSuccess && (
                    <div className="bg-tertiary-container/30 text-on-tertiary-container text-xs px-4 py-3 rounded-lg border border-tertiary-container flex items-center gap-xs animate-fade-in">
                      <span className="material-symbols-outlined text-base">check_circle</span>
                      <span>{themeSuccess}</span>
                    </div>
                  )}

                  {themeError && (
                    <div className="bg-error-container text-on-error-container text-xs px-4 py-3 rounded-lg border border-error/10 flex items-center gap-xs animate-fade-in">
                      <span className="material-symbols-outlined text-base">error</span>
                      <span>{themeError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-md pt-sm">
                    {/* Tema Claro */}
                    <button
                      type="button"
                      onClick={() => handleSaveTheme('light')}
                      className={`p-lg border rounded-xl flex flex-col items-center gap-sm cursor-pointer select-none transition-all duration-200 text-center ${
                        selectedTheme === 'light'
                          ? 'border-secondary bg-secondary/5 ring-1 ring-secondary'
                          : 'border-outline-variant/35 hover:bg-surface-container-low/40'
                      }`}
                    >
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                        selectedTheme === 'light' ? 'bg-secondary text-on-secondary' : 'bg-surface-container text-on-surface-variant'
                      }`}>
                        <span className="material-symbols-outlined text-[24px]">light_mode</span>
                      </div>
                      <div>
                        <span className="block text-label-md font-bold text-on-surface">Modo Claro</span>
                        <span className="block text-label-sm text-on-surface-variant mt-xs">Aparência padrão com fundo claro.</span>
                      </div>
                    </button>

                    {/* Tema Escuro */}
                    <button
                      type="button"
                      onClick={() => handleSaveTheme('dark')}
                      className={`p-lg border rounded-xl flex flex-col items-center gap-sm cursor-pointer select-none transition-all duration-200 text-center ${
                        selectedTheme === 'dark'
                          ? 'border-secondary bg-secondary/5 ring-1 ring-secondary'
                          : 'border-outline-variant/35 hover:bg-surface-container-low/40'
                      }`}
                    >
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                        selectedTheme === 'dark' ? 'bg-secondary text-on-secondary' : 'bg-surface-container text-on-surface-variant'
                      }`}>
                        <span className="material-symbols-outlined text-[24px]">dark_mode</span>
                      </div>
                      <div>
                        <span className="block text-label-md font-bold text-on-surface">Modo Escuro</span>
                        <span className="block text-label-sm text-on-surface-variant mt-xs">Aparência escura, confortável para leitura.</span>
                      </div>
                    </button>

                    {/* Tema do Sistema */}
                    <button
                      type="button"
                      onClick={() => handleSaveTheme('system')}
                      className={`p-lg border rounded-xl flex flex-col items-center gap-sm cursor-pointer select-none transition-all duration-200 text-center ${
                        selectedTheme === 'system'
                          ? 'border-secondary bg-secondary/5 ring-1 ring-secondary'
                          : 'border-outline-variant/35 hover:bg-surface-container-low/40'
                      }`}
                    >
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                        selectedTheme === 'system' ? 'bg-secondary text-on-secondary' : 'bg-surface-container text-on-surface-variant'
                      }`}>
                        <span className="material-symbols-outlined text-[24px]">desktop_windows</span>
                      </div>
                      <div>
                        <span className="block text-label-md font-bold text-on-surface">Usar Sistema</span>
                        <span className="block text-label-sm text-on-surface-variant mt-xs">Sincroniza com as preferências do dispositivo.</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-Aba 2.2: Preferências Gerais */}
              {activeSubTab === 'preferences' && (
                <form onSubmit={handleSavePreferences} className="space-y-md animate-fade-in">
                  <div className="space-y-1">
                    <h4 className="text-body-lg font-bold text-on-surface">Preferências Gerais</h4>
                    <p className="text-label-md text-on-surface-variant">Configure os valores padrão aplicados em novas faturas e lançamentos.</p>
                  </div>

                  {prefSuccess && (
                    <div className="bg-tertiary-container/30 text-on-tertiary-container text-xs px-4 py-3 rounded-lg border border-tertiary-container flex items-center gap-xs animate-fade-in">
                      <span className="material-symbols-outlined text-base">check_circle</span>
                      <span>{prefSuccess}</span>
                    </div>
                  )}

                  {prefError && (
                    <div className="bg-error-container text-on-error-container text-xs px-4 py-3 rounded-lg border border-error/10 flex items-center gap-xs animate-fade-in">
                      <span className="material-symbols-outlined text-base">error</span>
                      <span>{prefError}</span>
                    </div>
                  )}

                    <div className="space-y-md pt-sm">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
                        {/* Moeda Padrão */}
                        <div className="space-y-xs">
                          <label className="block text-label-sm font-label-sm text-on-surface-variant">Moeda do Sistema</label>
                          <select
                            value={currency}
                            onChange={(e) => setCurrency(e.target.value)}
                            className="w-full bg-surface border border-outline-variant text-body-md font-body-md text-on-surface rounded-lg py-sm px-md focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary shadow-sm transition-all"
                          >
                            <option value="BRL">Real (R$)</option>
                            <option value="USD">Dólar ($)</option>
                            <option value="EUR">Euro (€)</option>
                          </select>
                        </div>

                        {/* Arredondamento de Centavos */}
                        <div className="space-y-xs">
                          <label className="block text-label-sm font-label-sm text-on-surface-variant">Arredondamento de Centavos</label>
                          <select
                            value={centRounding}
                            onChange={(e) => setCentRounding(e.target.value)}
                            className="w-full bg-surface border border-outline-variant text-body-md font-body-md text-on-surface rounded-lg py-sm px-md focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary shadow-sm transition-all"
                          >
                            <option value="first">Primeira Parcela (Padrão)</option>
                            <option value="last">Última Parcela</option>
                          </select>
                        </div>
                      </div>

                      {/* Mostrar transações conforme fatura */}
                      <label className="flex items-center gap-sm p-sm bg-surface-container-low/40 border border-outline-variant/20 rounded-xl cursor-pointer select-none hover:bg-surface-container-low transition-colors mt-sm">
                        <input
                          type="checkbox"
                          checked={showTxByInvoice}
                          onChange={(e) => setShowTxByInvoice(e.target.checked)}
                          className="h-5 w-5 accent-secondary shrink-0"
                        />
                        <div>
                          <span className="block text-label-md font-bold text-on-surface">Mostrar transações conforme fatura</span>
                          <span className="block text-label-sm text-on-surface-variant mt-xs">
                            Quando ativo, todas as telas do sistema (Resumo, Transações e Gastos Compartilhados) exibirão as parcelas conforme a fatura em que vencem, e não filtradas apenas pelo mês de compra.
                          </span>
                        </div>
                      </label>

                      {/* Aviso de limite utilizado (régua com porcentagem em cima e valor embaixo) */}
                      <div className="p-md bg-surface-container-low/40 border border-outline-variant/20 rounded-xl space-y-sm">
                        <div className="flex items-start justify-between gap-sm">
                          <div>
                            <span className="block text-label-md font-bold text-on-surface">Aviso de Limite Utilizado</span>
                            <span className="block text-label-sm text-on-surface-variant mt-xs">
                              Destaca o &quot;Total Utilizado&quot; em vermelho com ícone de atenção no Resumo quando o comprometimento ultrapassar o limite definido abaixo.
                            </span>
                          </div>
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-extrabold shrink-0 ${
                            limitAlertPercent >= 100
                              ? 'bg-surface-container-high text-on-surface-variant border-outline-variant/30'
                              : 'bg-rose-500/15 text-rose-500 border-rose-500/25'
                          }`}>
                            <span className="material-symbols-outlined text-[15px]">
                              {limitAlertPercent >= 100 ? 'notifications_off' : 'warning'}
                            </span>
                            {limitAlertPercent >= 100 ? 'Desativado' : `${limitAlertPercent}%`}
                          </span>
                        </div>

                        {/* Régua: porcentagem em cima, slider no meio, valor em R$ embaixo */}
                        <div className="pt-xs space-y-xs select-none">
                          <div className="flex items-baseline justify-between text-[11px] font-bold text-on-surface-variant">
                            <span>1%</span>
                            <span className="text-body-md font-extrabold text-secondary">
                              {limitAlertPercent >= 100 ? '100% (Desativado)' : `${limitAlertPercent}% do limite total`}
                            </span>
                            <span>100%</span>
                          </div>

                          <input
                            type="range"
                            min={1}
                            max={100}
                            step={1}
                            value={limitAlertPercent}
                            onChange={(e) => setLimitAlertPercent(parseInt(e.target.value, 10))}
                            aria-label="Porcentagem de aviso de limite utilizado"
                            className="w-full h-2 rounded-full appearance-none cursor-pointer accent-secondary"
                            style={{
                              background: `linear-gradient(to right, #7c3aed 0%, #f43f5e ${limitAlertPercent}%, rgba(148, 163, 184, 0.25) ${limitAlertPercent}%, rgba(148, 163, 184, 0.25) 100%)`,
                            }}
                          />

                          <div className="flex items-center justify-between text-[11px] text-on-surface-variant font-medium">
                            <span>R$ 0,00</span>
                            <span className="text-label-md font-extrabold text-on-surface">
                              R$ {(((stats?.totalLimit ?? 0) * limitAlertPercent) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            <span>
                              R$ {(stats?.totalLimit ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Blocos visíveis na tela de Resumo */}
                      <div className="p-md bg-surface-container-low/40 border border-outline-variant/20 rounded-xl space-y-sm">
                        <div className="flex flex-wrap items-start justify-between gap-sm">
                          <div>
                            <span className="block text-label-md font-bold text-on-surface">Blocos do Resumo</span>
                            <span className="block text-label-sm text-on-surface-variant mt-xs">
                              Escolha quais blocos aparecem na tela de Resumo. Você também pode clicar e arrastar os blocos diretamente no Resumo para reorganizá-los.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const defaultOrder = DEFAULT_DASHBOARD_ORDER.join(',');
                              localStorage.setItem(DASHBOARD_ORDER_KEY, defaultOrder);
                              document.cookie = `${DASHBOARD_ORDER_KEY}=${encodeURIComponent(defaultOrder)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
                              router.refresh();
                              setPrefSuccess('Ordem padrão dos blocos do Resumo restaurada!');
                              setTimeout(() => setPrefSuccess(''), 3000);
                            }}
                            className="px-sm py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-dim text-on-surface-variant hover:text-secondary text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                          >
                            <span className="material-symbols-outlined text-[15px]">restart_alt</span>
                            <span>Restaurar ordem</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs pt-xs">
                          {DASHBOARD_BLOCKS.map((block) => {
                            const isVisible = !hiddenDashboardBlocks.includes(block.id);
                            return (
                              <label
                                key={block.id}
                                className="flex items-start gap-sm p-sm bg-surface-container-lowest/70 border border-outline-variant/20 rounded-lg cursor-pointer select-none hover:border-secondary/35 transition-colors"
                              >
                                <input
                                  type="checkbox"
                                  checked={isVisible}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setHiddenDashboardBlocks((prev) => prev.filter((id) => id !== block.id));
                                    } else {
                                      setHiddenDashboardBlocks((prev) =>
                                        prev.includes(block.id) ? prev : [...prev, block.id]
                                      );
                                    }
                                  }}
                                  className="h-4 w-4 accent-secondary shrink-0 mt-0.5"
                                />
                                <div className="min-w-0">
                                  <span className="flex items-center gap-1 text-label-md font-bold text-on-surface">
                                    <span className="material-symbols-outlined text-[16px] text-secondary">{block.icon}</span>
                                    {block.label}
                                  </span>
                                  <span className="block text-[11px] text-on-surface-variant mt-0.5">
                                    {block.description}
                                  </span>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                  <div className="flex justify-end pt-md border-t border-outline-variant/10">
                    <button
                      type="submit"
                      className="px-lg py-sm bg-secondary text-on-secondary font-label-md text-label-md rounded-lg hover:opacity-90 active:scale-95 transition-all shadow-sm flex items-center gap-xs cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">save</span>
                      <span>Salvar Parâmetros</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Sub-Aba 2.3: Notificações */}
              {activeSubTab === 'notifications' && (
                <form onSubmit={handleSaveNotifications} className="space-y-md animate-fade-in">
                  <div className="space-y-1">
                    <h4 className="text-body-lg font-bold text-on-surface">Notificações e Alertas</h4>
                    <p className="text-label-md text-on-surface-variant">Escolha quais alertas deseja receber no sininho de notificações do sistema.</p>
                  </div>

                  {notifSuccess && (
                    <div className="bg-tertiary-container/30 text-on-tertiary-container text-xs px-4 py-3 rounded-lg border border-tertiary-container flex items-center gap-xs animate-fade-in">
                      <span className="material-symbols-outlined text-base">check_circle</span>
                      <span>{notifSuccess}</span>
                    </div>
                  )}

                  {notifError && (
                    <div className="bg-error-container text-on-error-container text-xs px-4 py-3 rounded-lg border border-error/10 flex items-center gap-xs animate-fade-in">
                      <span className="material-symbols-outlined text-base">error</span>
                      <span>{notifError}</span>
                    </div>
                  )}

                  <div className="space-y-sm pt-sm">
                    {/* Alerta de Vencimento */}
                    <label className="flex items-center gap-sm p-sm bg-surface-container-low/40 border border-outline-variant/20 rounded-xl cursor-pointer select-none hover:bg-surface-container-low transition-colors">
                      <input
                        type="checkbox"
                        checked={notifyInvoiceDue}
                        onChange={(e) => setNotifyInvoiceDue(e.target.checked)}
                        className="h-5 w-5 accent-secondary shrink-0"
                      />
                      <div>
                        <span className="block text-label-md font-bold text-on-surface">Vencimento de Faturas</span>
                        <span className="block text-label-sm text-on-surface-variant mt-xs">Avisar 1 dia antes do vencimento, no dia do vencimento (se ainda não paga) e quando vencer.</span>
                      </div>
                    </label>

                    {/* Alerta de Devedores */}
                    <label className="flex items-center gap-sm p-sm bg-surface-container-low/40 border border-outline-variant/20 rounded-xl cursor-pointer select-none hover:bg-surface-container-low transition-colors">
                      <input
                        type="checkbox"
                        checked={notifyDebtors}
                        onChange={(e) => setNotifyDebtors(e.target.checked)}
                        className="h-5 w-5 accent-secondary shrink-0"
                      />
                      <div>
                        <span className="block text-label-md font-bold text-on-surface">Devedores Pendentes no Vencimento</span>
                        <span className="block text-label-sm text-on-surface-variant mt-xs">Notificar sobre pessoas que ainda não tiveram o pagamento marcado como recebido até o vencimento da fatura.</span>
                      </div>
                    </label>

                    {/* Alerta de Fechamento */}
                    <label className="flex items-center gap-sm p-sm bg-surface-container-low/40 border border-outline-variant/20 rounded-xl cursor-pointer select-none hover:bg-surface-container-low transition-colors">
                      <input
                        type="checkbox"
                        checked={notifyInvoiceClose}
                        onChange={(e) => setNotifyInvoiceClose(e.target.checked)}
                        className="h-5 w-5 accent-secondary shrink-0"
                      />
                      <div>
                        <span className="block text-label-md font-bold text-on-surface">Fechamento de Faturas</span>
                        <span className="block text-label-sm text-on-surface-variant mt-xs">Avisar no dia do fechamento de cada cartão.</span>
                      </div>
                    </label>

                    {/* Alerta de Limite */}
                    <label className="flex items-center gap-sm p-sm bg-surface-container-low/40 border border-outline-variant/20 rounded-xl cursor-pointer select-none hover:bg-surface-container-low transition-colors">
                      <input
                        type="checkbox"
                        checked={notifyLimitExceeded}
                        onChange={(e) => setNotifyLimitExceeded(e.target.checked)}
                        className="h-5 w-5 accent-secondary shrink-0"
                      />
                      <div>
                        <span className="block text-label-md font-bold text-on-surface">Alerta de Limite Utilizado</span>
                        <span className="block text-label-sm text-on-surface-variant mt-xs">Notificar quando o comprometimento do limite ultrapassar a porcentagem configurada na régua.</span>
                      </div>
                    </label>
                  </div>

                  <div className="flex justify-end pt-md border-t border-outline-variant/10">
                    <button
                      type="submit"
                      className="px-lg py-sm bg-secondary text-on-secondary font-label-md text-label-md rounded-lg hover:opacity-90 active:scale-95 transition-all shadow-sm flex items-center gap-xs cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">save</span>
                      <span>Salvar Configuração</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Aba 2: Segurança & Senha */}
          {activeTab === 'security' && (
            <form onSubmit={handleUpdatePassword} className="space-y-md">
              <div className="space-y-1">
                <h3 className="text-headline-sm font-bold text-on-surface">Alterar Senha</h3>
                <p className="text-label-md text-on-surface-variant">Por segurança, use uma senha forte que não use em outros locais.</p>
              </div>

              {passError && (
                <div className="bg-error-container text-on-error-container text-xs px-4 py-3 rounded-lg border border-error/10 flex items-center gap-xs animate-fade-in">
                  <span className="material-symbols-outlined text-base">error</span>
                  <span>{passError}</span>
                </div>
              )}

              {passSuccess && (
                <div className="bg-tertiary-container/30 text-on-tertiary-container text-xs px-4 py-3 rounded-lg border border-tertiary-container flex items-center gap-xs animate-fade-in">
                  <span className="material-symbols-outlined text-base">check_circle</span>
                  <span>{passSuccess}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-md pt-sm">
                <div className="space-y-xs">
                  <label className="block text-label-sm font-label-sm text-on-surface-variant">Senha Atual</label>
                  <input
                    type="password"
                    required
                    placeholder="Sua senha atual"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full bg-surface border border-outline-variant text-body-md font-body-md text-on-surface rounded-lg py-sm px-md focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary shadow-sm transition-all"
                  />
                </div>

                <div className="space-y-xs">
                  <label className="block text-label-sm font-label-sm text-on-surface-variant">Nova Senha</label>
                  <input
                    type="password"
                    required
                    placeholder="Mínimo 6 caracteres"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full bg-surface border border-outline-variant text-body-md font-body-md text-on-surface rounded-lg py-sm px-md focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary shadow-sm transition-all"
                  />
                </div>

                <div className="space-y-xs">
                  <label className="block text-label-sm font-label-sm text-on-surface-variant">Confirmar Nova Senha</label>
                  <input
                    type="password"
                    required
                    placeholder="Confirme a nova senha"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-surface border border-outline-variant text-body-md font-body-md text-on-surface rounded-lg py-sm px-md focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary shadow-sm transition-all"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-md border-t border-outline-variant/10">
                <button
                  type="submit"
                  disabled={passLoading}
                  className="px-lg py-sm bg-secondary text-on-secondary font-label-md text-label-md rounded-lg hover:opacity-90 active:scale-95 transition-all shadow-sm flex items-center gap-xs cursor-pointer"
                >
                  {passLoading ? (
                    <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[18px]">lock_reset</span>
                      <span>Atualizar Senha</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Aba 3: Zerar Conta */}
          {activeTab === 'reset' && (
            <div className="space-y-md animate-fade-in">
              <div className="space-y-1">
                <h3 className="text-headline-sm font-bold text-error flex items-center gap-xs select-none">
                  <span className="material-symbols-outlined text-error">warning</span>
                  Zerar Dados da Conta
                </h3>
                <p className="text-label-md text-on-surface-variant">Escolha quais informações você deseja excluir de forma permanente do sistema.</p>
              </div>

              {resetSuccess && (
                <div className="bg-tertiary-container/30 text-on-tertiary-container text-xs px-4 py-3 rounded-lg border border-tertiary-container flex items-center gap-xs animate-fade-in">
                  <span className="material-symbols-outlined text-base">check_circle</span>
                  <span>{resetSuccess}</span>
                </div>
              )}

              {resetError && (
                <div className="bg-error-container text-on-error-container text-xs px-4 py-3 rounded-lg border border-error/10 flex items-center gap-xs animate-fade-in">
                  <span className="material-symbols-outlined text-base">error</span>
                  <span>{resetError}</span>
                </div>
              )}

              {/* Warning Banner */}
              <div className="p-md bg-error-container/10 border border-error/20 text-on-error-container rounded-xl flex items-start gap-sm select-none">
                <span className="material-symbols-outlined text-error text-[24px] shrink-0 mt-0.5">report</span>
                <div className="text-body-sm">
                  <p className="font-bold text-error">Esta é uma ação destrutiva irreversível!</p>
                  <p className="mt-xs text-on-surface-variant">Ao confirmar, os dados selecionados serão apagados permanentemente da sua conta. Histórico de faturas, parcelas, limites de cartões e devedores compartilhados serão perdidos de forma definitiva.</p>
                </div>
              </div>

              {/* Checkbox Options styled as Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-md pt-sm">
                
                {/* Opção: Zerar Tudo */}
                <label className={`p-md border rounded-xl flex items-start gap-sm cursor-pointer select-none transition-all ${
                  deleteAll 
                    ? 'border-error bg-error-container/5 shadow-sm' 
                    : 'border-outline-variant/35 hover:bg-surface-container-low/40'
                }`}>
                  <input
                    type="checkbox"
                    checked={deleteAll}
                    onChange={(e) => {
                      setDeleteAll(e.target.checked);
                      if (e.target.checked) {
                        setDeleteTransactions(true);
                        setDeleteDebtors(true);
                        setDeleteCards(true);
                      } else {
                        setDeleteTransactions(false);
                        setDeleteDebtors(false);
                        setDeleteCards(false);
                      }
                    }}
                    className="mt-1 h-4.5 w-4.5 accent-error shrink-0 cursor-pointer"
                  />
                  <div>
                    <span className="block text-label-md font-bold text-on-surface">Zerar Tudo (Limpar Conta Completa)</span>
                    <span className="block text-label-sm text-on-surface-variant mt-xs">Apaga todos os cartões, transações, devedores e faturas. Restaura as categorias padrão.</span>
                  </div>
                </label>

                {/* Opção: Deletar Cartões */}
                <label className={`p-md border rounded-xl flex items-start gap-sm cursor-pointer select-none transition-all ${
                  deleteCards 
                    ? 'border-error/60 bg-error-container/5 shadow-sm' 
                    : 'border-outline-variant/35 hover:bg-surface-container-low/40'
                } ${deleteAll ? 'opacity-50 cursor-not-allowed' : ''}`}>
                  <input
                    type="checkbox"
                    disabled={deleteAll}
                    checked={deleteCards}
                    onChange={(e) => {
                      setDeleteCards(e.target.checked);
                      if (e.target.checked) {
                        setDeleteTransactions(true);
                      }
                    }}
                    className="mt-1 h-4.5 w-4.5 accent-error shrink-0 cursor-pointer"
                  />
                  <div>
                    <span className="block text-label-md font-bold text-on-surface">Deletar Cartões de Crédito</span>
                    <span className="block text-label-sm text-on-surface-variant mt-xs">Remove todos os cartões. <strong>Nota:</strong> Isso também excluirá automaticamente todas as compras associadas a eles.</span>
                  </div>
                </label>

                {/* Opção: Deletar Transações */}
                <label className={`p-md border rounded-xl flex items-start gap-sm cursor-pointer select-none transition-all ${
                  deleteTransactions 
                    ? 'border-error/60 bg-error-container/5 shadow-sm' 
                    : 'border-outline-variant/35 hover:bg-surface-container-low/40'
                } ${deleteAll || deleteCards ? 'opacity-50 cursor-not-allowed' : ''}`}>
                  <input
                    type="checkbox"
                    disabled={deleteAll || deleteCards}
                    checked={deleteTransactions}
                    onChange={(e) => setDeleteTransactions(e.target.checked)}
                    className="mt-1 h-4.5 w-4.5 accent-error shrink-0 cursor-pointer"
                  />
                  <div>
                    <span className="block text-label-md font-bold text-on-surface">Deletar Transações e Faturas</span>
                    <span className="block text-label-sm text-on-surface-variant mt-xs">Apaga todas as compras registradas, faturas e parcelas. Cartões e devedores serão mantidos.</span>
                  </div>
                </label>

                {/* Opção: Deletar Devedores */}
                <label className={`p-md border rounded-xl flex items-start gap-sm cursor-pointer select-none transition-all ${
                  deleteDebtors 
                    ? 'border-error/60 bg-error-container/5 shadow-sm' 
                    : 'border-outline-variant/35 hover:bg-surface-container-low/40'
                } ${deleteAll ? 'opacity-50 cursor-not-allowed' : ''}`}>
                  <input
                    type="checkbox"
                    disabled={deleteAll}
                    checked={deleteDebtors}
                    onChange={(e) => setDeleteDebtors(e.target.checked)}
                    className="mt-1 h-4.5 w-4.5 accent-error shrink-0 cursor-pointer"
                  />
                  <div>
                    <span className="block text-label-md font-bold text-on-surface">Deletar Gastos Compartilhados (Devedores)</span>
                    <span className="block text-label-sm text-on-surface-variant mt-xs">Remove todas as pessoas para divisão de gastos e limpa seus saldos de reembolso.</span>
                  </div>
                </label>

              </div>

              <div className="flex justify-end pt-md border-t border-outline-variant/10">
                <button
                  type="button"
                  disabled={!deleteTransactions && !deleteDebtors && !deleteCards && !deleteAll}
                  onClick={() => {
                    setResetError('');
                    setIsResetModalOpen(true);
                  }}
                  className="px-lg py-sm bg-error text-on-error disabled:opacity-30 font-label-md text-label-md rounded-lg hover:opacity-90 active:scale-95 transition-all shadow-sm flex items-center gap-xs cursor-pointer select-none font-bold"
                >
                  <span className="material-symbols-outlined text-[18px]">delete_forever</span>
                  <span>Excluir Dados Selecionados</span>
                </button>
              </div>
            </div>
          )}

        </div>

      </section>

      {/* Modal de confirmação extra de segurança para Zerar Dados */}
      {isResetModalOpen && (
        <div className="fixed inset-0 bg-black/45 backdrop-blur-sm z-[110] flex items-center justify-center p-md animate-fade-in select-none">
          <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-xl shadow-2xl w-full max-w-[480px] p-lg space-y-md">
            
            <h3 className="text-headline-sm font-bold text-error flex items-center gap-xs whitespace-normal">
              <span className="material-symbols-outlined text-error">report_problem</span>
              Confirme a Exclusão
            </h3>
            
            <div className="space-y-sm text-body-sm text-on-surface-variant whitespace-normal">
              <p>Você selecionou excluir permanentemente:</p>
              <ul className="list-disc pl-md space-y-xs font-bold text-on-surface">
                {deleteAll && <li>Tudo (limpar conta completa e categorias padrão)</li>}
                {!deleteAll && deleteCards && <li>Todos os Cartões de Crédito (e compras vinculadas)</li>}
                {!deleteAll && !deleteCards && deleteTransactions && <li>Todas as Transações e Faturas</li>}
                {!deleteAll && deleteDebtors && <li>Todos os Devedores (gastos compartilhados)</li>}
              </ul>
              <p className="text-error font-bold mt-md">Esta ação é irreversível. Para confirmar a exclusão permanente dos dados, digite a palavra <strong className="underline select-all">ZERAR</strong> no campo abaixo:</p>
            </div>

            <div className="space-y-xs pt-xs">
              <input
                type="text"
                required
                placeholder="Digite ZERAR"
                value={confirmWord}
                onChange={(e) => setConfirmWord(e.target.value)}
                className="w-full bg-surface border border-outline-variant text-body-md font-body-md text-on-surface rounded-lg py-sm px-md focus:outline-none focus:ring-2 focus:ring-error focus:border-error shadow-sm text-center font-bold tracking-widest"
              />
            </div>

            <div className="flex justify-end gap-md pt-sm border-t border-outline-variant/20">
              <button
                type="button"
                onClick={() => {
                  setIsResetModalOpen(false);
                  setConfirmWord('');
                }}
                className="px-md py-base hover:bg-surface-container-low rounded-lg text-xs font-bold text-on-surface-variant cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={confirmWord !== 'ZERAR' || resetLoading}
                onClick={handleResetData}
                className="px-md py-base bg-error text-on-error disabled:opacity-40 rounded-lg text-xs font-bold transition-all flex items-center gap-xs cursor-pointer shadow-sm"
              >
                {resetLoading ? (
                  <span className="material-symbols-outlined animate-spin text-[16px]">progress_activity</span>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                    <span>Zerar de Vez</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
