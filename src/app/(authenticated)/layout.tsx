import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { getSessionUser } from '@/lib/auth';
import AuthenticatedShell from '@/components/AuthenticatedShell';
import { ensureRecurringTransactions } from '@/lib/invoice-utils';
import { DialogProvider } from '@/components/DialogProvider';
import PreferenceSync from '@/components/PreferenceSync';
import { ensureUserRecord } from '@/lib/user-record';

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();

  if (!user) {
    redirect('/');
  }

  // Garante a linha em User (contas antigas do Google não tinham) e mantém o e-mail sincronizado.
  await ensureUserRecord({ id: user.userId, email: user.email, user_metadata: { name: user.name } });

  // Garante 6 meses de parcelas futuras nas recorrências fixas (limitado a 1x por hora por usuário).
  try {
    await ensureRecurringTransactions(user.userId);
  } catch (err) {
    console.error('Erro ao garantir transações recorrentes:', err);
  }

  const cookieStore = await cookies();
  const initialCollapsed = cookieStore.get('pref_sidebar_collapsed')?.value === 'true';

  return (
    <DialogProvider>
      <PreferenceSync />
      {/* Fundo Aurora (fixo, atrás de todo o conteúdo) */}
      <div className="aurora-bg" aria-hidden="true"><span /></div>
      <div className="aurora-grid" aria-hidden="true" />

      <AuthenticatedShell
        userName={user.name}
        userEmail={user.email}
        userAvatar={user.avatarUrl}
        initialCollapsed={initialCollapsed}
      >
        {children}
      </AuthenticatedShell>
    </DialogProvider>
  );
}
