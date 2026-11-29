'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import { errMsg } from '@/lib/toast';
import { useAuth } from '@/lib/auth';
import type { AuthProvider, Identity, Me } from '@/lib/types';
import Spinner from '@/components/Spinner/Spinner';
import { OAUTH_MODE_KEY } from '@/components/ProviderAuth/ProviderAuth';
import styles from './page.module.css';
import loginStyles from '@/app/auth/login/login.module.css';

const APP_STATE = /^app~([A-Za-z]\w*(?:\.[A-Za-z]\w*)+)~/;
const APP_PACKAGES = ['org.foxgirls.audioranobe', 'org.foxgirls.audioranobe.debug'];

interface Session {
  token?: string;
  user?: Me;
  ok?: boolean;
  identities?: Identity[];
}

// Set when the callback answered totp_required. ticket is present in login mode;
// link mode resends the same code and state with totp_code.
interface TotpPrompt {
  code: string;
  state: string;
  ticket?: string;
}

export default function OAuthCallbackPage() {
  const params = useParams<{ provider: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { adoptSession, refresh } = useAuth();

  const [error, setError] = useState<string | null>(null);
  const [appLink, setAppLink] = useState<string | null>(null);
  const [totp, setTotp] = useState<TotpPrompt | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpError, setTotpError] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const ranRef = useRef(false);

  const finish = useCallback(
    async (res: Session) => {
      if (res.token && res.user) {
        adoptSession(res.user);
        router.replace(res.user.needs_setup ? '/auth/setup' : '/');
        return;
      }
      await refresh();
      router.replace('/me/settings');
    },
    [adoptSession, refresh, router],
  );

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const provider = String(params?.provider ?? '') as AuthProvider;
    const code = search?.get('code') ?? '';
    const state = search?.get('state') ?? '';
    const denied = search?.get('error');

    const pkg = APP_STATE.exec(state)?.[1];
    if (pkg && APP_PACKAGES.includes(pkg)) {
      const link = `intent://oauth/callback/${encodeURIComponent(provider)}?${search?.toString() ?? ''}#Intent;scheme=audioranobe;package=${pkg};end`;
      setAppLink(link);
      window.location.href = link;
      return;
    }

    if (denied) {
      setError('Вход отменён.');
      return;
    }
    if (!code || !state) {
      setError('Ссылка неполная — попробуйте войти заново.');
      return;
    }

    const mode =
      typeof window !== 'undefined' ? sessionStorage.getItem(OAUTH_MODE_KEY) : null;
    sessionStorage.removeItem(OAUTH_MODE_KEY);

    (async () => {
      try {
        const res = await api<Session>(`/auth/oauth/${provider}/callback`, {
          method: 'POST',
          body: { code, state },
        });
        await finish(res);
      } catch (e) {
        if (e instanceof ApiError && e.code === 'totp_required') {
          setTotp({ code, state, ticket: e.ticket });
          return;
        }
        setError(errMsg(e));
      }
    })();
  }, [params, search, router, finish]);

  async function onTotpSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!totp) return;
    const value = totpCode.trim();
    if (!value) {
      setTotpError('Введите код из приложения');
      return;
    }
    setTotpError('');
    setTotpBusy(true);
    try {
      const res = totp.ticket
        ? await api<Session>('/auth/oauth/totp', {
            method: 'POST',
            body: { ticket: totp.ticket, totp_code: value },
          })
        : await api<Session>(`/auth/oauth/${String(params?.provider ?? '')}/callback`, {
            method: 'POST',
            body: { code: totp.code, state: totp.state, totp_code: value },
          });
      await finish(res);
    } catch (err) {
      setTotpError(errMsg(err));
      setTotpCode('');
      setTotpBusy(false);
    }
  }

  if (appLink) {
    return (
      <div className={styles.wrap}>
        <div className={`glass-panel ${styles.panel}`}>
          <h1 className={styles.title}>{'Вход почти завершён'}</h1>
          <p className={styles.text}>{'Вернитесь в приложение, чтобы продолжить.'}</p>
          <a href={appLink} className="btn btn-primary">
            {'Открыть приложение'}
          </a>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.wrap}>
        <div className={`glass-panel ${styles.panel}`}>
          <ShieldAlert size={26} className={styles.icon} aria-hidden="true" />
          <h1 className={styles.title}>{'Не удалось войти'}</h1>
          <p className={styles.text}>{error}</p>
          <Link href="/auth/login" className="btn btn-primary">
            {'Вернуться ко входу'}
          </Link>
        </div>
      </div>
    );
  }

  if (totp) {
    return (
      <div className={styles.wrap}>
        <div className={`glass-panel ${styles.panel}`}>
          <h1 className={styles.title}>{'Подтвердите вход'}</h1>
          <form onSubmit={onTotpSubmit} noValidate>
            {totpError ? (
              <div className={loginStyles.formError} role="alert">
                {totpError}
              </div>
            ) : null}
            <div className={loginStyles.field}>
              <label className={loginStyles.label} htmlFor="totp">
                {'Код из приложения-аутентификатора'}
              </label>
              <input
                id="totp"
                className="input"
                type="text"
                autoComplete="one-time-code"
                maxLength={9}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder={'000000'}
                autoFocus
              />
              <p className={loginStyles.fieldHint}>
                {'Нет доступа к приложению? Введите один из запасных кодов вместо этого.'}
              </p>
            </div>
            <button type="submit" className={`btn btn-primary ${loginStyles.submit}`} disabled={totpBusy}>
              {totpBusy ? 'Проверяем…' : 'Подтвердить'}
            </button>
          </form>
          <Link href="/auth/login" className={loginStyles.altLink}>
            {'Вернуться ко входу'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.loading}>
        <Spinner />
        <p className={styles.text}>{'Завершаем вход…'}</p>
      </div>
    </div>
  );
}
