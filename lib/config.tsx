'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { ProviderInfo } from '@/lib/types';

export interface AppConfig {
  email_verification: boolean;
  auth_providers: ProviderInfo[];
  captcha: { enabled: boolean; site_key: string; script_url: string; widget_var: string };
  links: SiteLinks | null;
}

/** Footer links from the mod panel; an empty string hides that link. */
export interface SiteLinks {
  support_email: string;
  support_bot: string;
  support_channel: string;
  org_url: string;
  fdroid_url: string;
  apk_url: string;
}

interface ConfigCtx {
  config: AppConfig | null;
  ensure: () => void;
}

const ConfigContext = createContext<ConfigCtx | null>(null);

const REVEAL_KEY = 'auralib.oauth.reveal';

export function storedRevealKeys(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(REVEAL_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Hidden sign-in providers are revealed by a bare query flag (/auth/login?sso).
 * Candidates from the URL are kept until /config says which ones matched; only
 * matching keys stay remembered on this device.
 */
function captureRevealKeys(): void {
  const fromUrl = [...new URLSearchParams(window.location.search)]
    .filter(([k, v]) => v === '' && /^[a-z0-9][a-z0-9_-]{0,31}$/i.test(k))
    .map(([k]) => k.toLowerCase());
  if (fromUrl.length === 0) return;
  const all = [...new Set([...storedRevealKeys(), ...fromUrl])].slice(0, 8);
  localStorage.setItem(REVEAL_KEY, JSON.stringify(all));
}

/**
 * Lazily fetches /config once and shares it. Nothing is requested on a plain
 * page load: the fetch only fires when a component that actually needs config
 * mounts and calls ensure() — the login/signup modal (auth providers), the
 * unverified-email banner (only for a signed-in user) or the footer (links). /config is CDN-cached, so
 * the single fetch is shared across every consumer for the rest of the session.
 */
export function ConfigProvider({ children }: { children: React.ReactNode }): JSX.Element {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const started = useRef(false);

  useEffect(captureRevealKeys, []);

  const ensure = useCallback(() => {
    if (started.current) return;
    started.current = true;
    const reveal = storedRevealKeys();
    api<{
      email_verification?: boolean;
      auth_providers?: ProviderInfo[];
      captcha?: { enabled?: boolean; site_key?: string; script_url?: string; widget_var?: string };
      links?: SiteLinks;
    }>(reveal.length > 0 ? `/config?reveal=${encodeURIComponent(reveal.join(','))}` : '/config')
      .then((c) => {
        if (reveal.length > 0) {
          const matched = (c.auth_providers ?? []).map((p) => p.reveal_key).filter((k): k is string => !!k);
          localStorage.setItem(REVEAL_KEY, JSON.stringify(matched));
        }
        setConfig({
          email_verification: !!c.email_verification,
          auth_providers: c.auth_providers ?? [],
          captcha: {
            enabled: !!c.captcha?.enabled,
            site_key: c.captcha?.site_key ?? '',
            script_url: c.captcha?.script_url ?? '',
            widget_var: c.captcha?.widget_var ?? '',
          },
          links: c.links ?? null,
        });
      })
      .catch(() =>
        setConfig({
          email_verification: false,
          auth_providers: [],
          captcha: { enabled: false, site_key: '', script_url: '', widget_var: '' },
          links: null,
        })
      );
  }, []);

  return <ConfigContext.Provider value={{ config, ensure }}>{children}</ConfigContext.Provider>;
}

/** Read the config without triggering a fetch (null until something loads it). */
export function useConfig(): AppConfig | null {
  return useContext(ConfigContext)?.config ?? null;
}

/**
 * Read the config and trigger its one-time load. Pass active=false to read
 * without loading (e.g. the banner, which only needs config once a user exists).
 */
export function useEnsureConfig(active: boolean = true): AppConfig | null {
  const ctx = useContext(ConfigContext);
  useEffect(() => {
    if (active) ctx?.ensure();
  }, [active, ctx]);
  return ctx?.config ?? null;
}
