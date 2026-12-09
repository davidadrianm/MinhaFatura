'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { SHOW_TX_BY_INVOICE_KEY } from '@/lib/installment-date';
import { DASHBOARD_HIDDEN_KEY, DASHBOARD_ORDER_KEY } from '@/lib/dashboard-blocks';

const SYNCED_PREF_KEYS = [
  SHOW_TX_BY_INVOICE_KEY,
  'pref_limit_alert_percent',
  DASHBOARD_ORDER_KEY,
  DASHBOARD_HIDDEN_KEY,
];

/**
 * Mantém preferências salvas no cliente sincronizadas entre localStorage
 * e cookies para que Server Components (como o Dashboard) leiam os mesmos valores.
 */
export default function PreferenceSync() {
  const router = useRouter();

  useEffect(() => {
    try {
      const cookieEntries = document.cookie.split('; ');
      let needsRefresh = false;

      for (const key of SYNCED_PREF_KEYS) {
        const stored = localStorage.getItem(key);
        const cookieMatch = cookieEntries.find((row) => row.startsWith(`${key}=`));
        const cookieVal = cookieMatch ? decodeURIComponent(cookieMatch.split('=').slice(1).join('=')) : null;

        if (stored !== null && stored !== cookieVal) {
          document.cookie = `${key}=${encodeURIComponent(stored)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
          needsRefresh = true;
        } else if (stored === null && cookieVal !== null) {
          localStorage.setItem(key, cookieVal);
        }
      }

      if (needsRefresh) {
        router.refresh();
      }
    } catch {
      // Ignora erros de acesso ao storage em ambientes restritos
    }
  }, [router]);

  return null;
}
