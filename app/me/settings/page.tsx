'use client';

import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  EyeOff,
  ImagePlus,
  Link2 as LinkIcon,
  KeyRound,
  Laptop,
  MailWarning,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import { LIMITS } from '@/lib/limits';
import type {
  AuthProvider,
  BlockedUser,
  ContentPrefs,
  Genre,
  Identity,
  Me,
  NotificationPrefs,
  ProviderInfo,
  SessionList,
} from '@/lib/types';
import { formatDateTime, timeAgo } from '@/lib/format';
import ProviderAuth from '@/components/ProviderAuth/ProviderAuth';
import { useAuth } from '@/lib/auth';
import { SettingsScopeContext } from '@/lib/settingsScope';
import { enablePush, disablePush, pushSubscribed, pushPermission, type PushState } from '@/lib/push';
import { useInstall, promptInstall } from '@/lib/pwa';
import { useToast, errMsg } from '@/lib/toast';
import Spinner from '@/components/Spinner/Spinner';
import SocialsEditor from '@/components/SocialsEditor/SocialsEditor';
import ConfirmDialog from '@/components/ConfirmDialog/ConfirmDialog';
import Modal from '@/components/Modal/Modal';
import TotpSetupModal from '@/components/TotpSetupModal/TotpSetupModal';
import MarkdownEditor from '@/components/MarkdownEditor/MarkdownEditor';
import { storedRevealKeys } from '@/lib/config';
import styles from './page.module.css';

// Lazily loaded: react-easy-crop only needs to load once the user actually
// opens the crop dialog, not on every visit to the settings page.
const ImageCropper = dynamic(() => import('@/components/ImageCropper/ImageCropper'), { ssr: false });

const USERNAME_RE = /^[A-Za-z0-9_]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PROVIDER_LABELS: Record<AuthProvider, string> = {
  google: 'Google',
  discord: 'Discord',
  telegram: 'Telegram',
};
const MAX_SOCIAL_LEN = 200;

interface CommentSubTitle {
  id: number;
  slug: string;
  name: string;
  comment_subscribed: boolean;
}

const PREF_DEFS: { key: keyof NotificationPrefs; label: string; hint: string }[] = [
  {
    key: 'new_chapter',
    label: 'Новые главы',
    hint: 'Выходит новая глава тайтла из вашей библиотеки',
  },
  {
    key: 'dm',
    label: 'Личные сообщения',
    hint: 'Push-уведомление о новом сообщении в чате',
  },
  {
    key: 'narration_ready',
    label: 'Озвучка готова',
    hint: 'Заказанная вами озвучка готова к прослушиванию',
  },
  {
    key: 'narrator_release',
    label: 'Релизы чтецов',
    hint: 'Чтец, на которого вы подписаны, публикует что-то новое',
  },
  {
    key: 'comment_reply',
    label: 'Ответы на комментарии',
    hint: 'Кто-то отвечает на ваш комментарий или ответ',
  },
  {
    key: 'friend_request',
    label: 'Заявки в друзья',
    hint: 'Кто-то отправил вам заявку в друзья',
  },
  {
    key: 'request_reviewed',
    label: 'Решения по заявкам',
    hint: 'Модератор рассмотрел вашу заявку — одобрил или отклонил с причиной',
  },
  {
    key: 'entity_modified',
    label: 'Изменения объектов',
    hint: 'Модератор изменил чтеца или тайтл, к которому вы имеете отношение',
  },
  {
    key: 'entity_deleted',
    label: 'Удаление объектов',
    hint: 'Модератор удалил объект, к которому вы имеете отношение',
  },
];

function validSocial(u: string): boolean {
  if (u.length > MAX_SOCIAL_LEN) return false;
  try {
    const p = new URL(u);
    return p.protocol === 'http:' || p.protocol === 'https:';
  } catch {
    return false;
  }
}

function splitHeading(s: string): [string, string] {
  const i = s.indexOf(' ');
  return i === -1 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)];
}

export default function SettingsPage() {
  const auth = useAuth();
  // When rendered inside the mod edit modal (users.full_edit), a scope points
  // this whole page at another user: every /me/* call carries ?as=<id> and the
  // "subject" is that target instead of the signed-in moderator.
  const scope = useContext(SettingsScopeContext);
  const scoped = scope !== null;
  const asParam = scoped ? { as: scope.userId } : undefined;
  const [scopedUser, setScopedUser] = useState<Me | null>(null);

  const user = scoped ? scopedUser : auth.user;
  const authLoading = scoped ? scopedUser === null : auth.loading;
  const logout = auth.logout;
  const refresh = useCallback(async () => {
    if (scoped) {
      const me = await api<Me>('/me', { params: { as: scope.userId } });
      setScopedUser(me);
      scope.onSaved?.(me);
    } else {
      await auth.refresh();
    }
  }, [scoped, scope, auth]);

  useEffect(() => {
    if (scoped) void refresh().catch(() => {});
  }, [scoped, scope?.userId]);

  const router = useRouter();
  const { toast } = useToast();

  // Config the settings page needs comes from GET /me (below) — no /config call.
  const [emailVerificationOn, setEmailVerificationOn] = useState(false);
  const [authProviders, setAuthProviders] = useState<ProviderInfo[]>([]);
  const providerLabel = (id: AuthProvider) =>
    authProviders.find((p) => p.id === id)?.name ?? PROVIDER_LABELS[id] ?? id;
  const [resending, setResending] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [socials, setSocials] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);

  async function resendVerification() {
    setResending(true);
    try {
      await api('/me/verify-email/resend', { method: 'POST', body: {} });
      toast('Письмо отправлено — проверьте почту');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setResending(false);
    }
  }

  const [cropTarget, setCropTarget] = useState<'avatar' | 'cover' | null>(null);
  const [uploading, setUploading] = useState<'avatar' | 'cover' | null>(null);

  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [prefBusy, setPrefBusy] = useState<keyof NotificationPrefs | null>(null);

  const [notifPerm, setNotifPerm] = useState<PushState>('default');
  const [notifSubscribed, setNotifSubscribed] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const { canInstall, standalone, ios } = useInstall();
  const showInstall = !standalone && (canInstall || ios);

  async function installApp() {
    if (canInstall) {
      await promptInstall();
      return;
    }
    if (ios) {
      toast('Нажмите «Поделиться» в Safari и выберите «На экран „Домой“», чтобы установить приложение');
    }
  }
  useEffect(() => {
    setNotifPerm(pushPermission());
    pushSubscribed().then(setNotifSubscribed).catch(() => {});
  }, []);

  async function enableBrowserNotifications() {
    if (notifBusy) return;
    setNotifBusy(true);
    try {
      const res = await enablePush();
      setNotifPerm(res);
      setNotifSubscribed(res === 'granted');
      toast(
        res === 'granted'
          ? 'Уведомления в браузере включены'
          : res === 'denied'
            ? 'Уведомления заблокированы — включите их в настройках браузера для этого сайта'
            : 'Разрешение на уведомления не выдано',
        res === 'granted' ? 'ok' : 'error'
      );
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setNotifBusy(false);
    }
  }

  async function disableBrowserNotifications() {
    if (notifBusy) return;
    setNotifBusy(true);
    try {
      await disablePush();
      setNotifSubscribed(false);
      toast('Уведомления в браузере отключены', 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setNotifBusy(false);
    }
  }

  const [commentTitles, setCommentTitles] = useState<CommentSubTitle[] | null>(null);
  const [subBusy, setSubBusy] = useState<number | null>(null);

  const [dmFriendsOnly, setDmFriendsOnly] = useState(false);
  const [dmBusy, setDmBusy] = useState(false);

  const [blurUnlistened, setBlurUnlistened] = useState(false);
  const [blurBusy, setBlurBusy] = useState(false);

  const [autoAddLibrary, setAutoAddLibrary] = useState(false);
  const [autoAddBusy, setAutoAddBusy] = useState(false);

  const hasPassword = user?.has_password ?? true;
  const [identities, setIdentities] = useState<Identity[] | null>(null);
  const [unlinking, setUnlinking] = useState<AuthProvider | null>(null);
  const [toUnlink, setToUnlink] = useState<Identity | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailPw, setEmailPw] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [content, setContent] = useState<ContentPrefs | null>(null);
  const [sensitiveGenres, setSensitiveGenres] = useState<Genre[]>([]);
  const [contentBusy, setContentBusy] = useState<'nsfw' | number | null>(null);

  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpModalOpen, setTotpModalOpen] = useState(false);
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpDisableOpen, setTotpDisableOpen] = useState(false);
  const [totpDisablePw, setTotpDisablePw] = useState('');

  const [sessions, setSessions] = useState<SessionList | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [deleting, setDeleting] = useState(false);

  const seededRef = useRef(false);
  const leavingRef = useRef(false);

  useEffect(() => {
    if (!authLoading && !user && !leavingRef.current) router.replace('/auth/login');
  }, [authLoading, user, router]);

  useEffect(() => {
    if (user && !seededRef.current) {
      seededRef.current = true;
      setUsername(user.username);
      setDisplayName(user.display_name);
      setDmFriendsOnly(user.dm_privacy === 'friends');
      // bio / socials / prefs / identities are Me-only (not in the slim X-Me
      // viewer the context carries), so fetch the full profile once here.
      const reveal = storedRevealKeys().join(',');
      api<Me>('/me', { params: { ...asParam, ...(reveal ? { reveal } : {}) } })
        .then((me) => {
          setBio(me.bio);
          setSocials(me.socials ?? []);
          setPrefs(me.notification_prefs);
          setContent(me.content_prefs);
          setBlurUnlistened(me.blur_unlistened_illustrations);
          setAutoAddLibrary(me.auto_add_to_library);
          setIdentities(me.identities ?? []);
          setTotpEnabled(!!me.totp_enabled);
          setEmailVerificationOn(!!me.email_verification);
          setAuthProviders(me.auth_providers ?? []);
        })
        .catch((e) => toast(errMsg(e), 'error'));
    }
  }, [user]);

  useEffect(() => {
    if (!user || scoped) return;
    let alive = true;
    api<{ items: CommentSubTitle[] }>('/me/comment-subscriptions')
      .then((r) => {
        if (alive) setCommentTitles(r.items ?? []);
      })
      .catch(() => {
        if (alive) setCommentTitles([]);
      });
    return () => {
      alive = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    api<{ items: Genre[] }>('/genres?per_page=200')
      .then((r) => {
        if (alive) setSensitiveGenres((r.items ?? []).filter((g) => g.is_sensitive));
      })
      .catch(() => {
      });
    return () => {
      alive = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    api<SessionList>('/me/sessions', { params: asParam }).then(setSessions).catch(() => setSessions(null));
  }, [user?.id, scoped]);

  const [blocked, setBlocked] = useState<BlockedUser[] | null>(null);
  useEffect(() => {
    if (scoped) return;
    api<{ items: BlockedUser[] }>('/me/blocks')
      .then((r) => setBlocked(r.items))
      .catch(() => setBlocked([]));
  }, [scoped]);

  if (authLoading || !user) {
    return (
      <div className={styles.center}>
        <Spinner size={34} />
      </div>
    );
  }

  async function saveProfile() {
    if (savingProfile) return;
    const name = username.trim();
    if (!USERNAME_RE.test(name)) {
      toast('Имя пользователя: 3–30 символов, только латинские буквы, цифры и подчёркивание', 'error');
      return;
    }
    const cleaned = socials.map((s) => s.trim()).filter((s) => s !== '');
    if (cleaned.length > 10) {
      toast('Можно добавить не больше 10 ссылок', 'error');
      return;
    }
    for (const u of cleaned) {
      if (!validSocial(u)) {
        toast(
          `Неверная ссылка: ${u.slice(0, 60)} — только http(s), не длиннее ${MAX_SOCIAL_LEN} символов`,
          'error'
        );
        return;
      }
    }
    setSavingProfile(true);
    try {
      await api<Me>('/me', {
        method: 'PATCH',
        params: asParam,
        body: {
          username: name,
          display_name: displayName.trim(),
          bio: bio.trim(),
          socials: cleaned,
        },
      });
      setSocials(cleaned);
      await refresh();
      toast('Профиль сохранён', 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  async function uploadImage(kind: 'avatar' | 'cover', blob: Blob) {
    setUploading(kind);
    try {
      const fd = new FormData();
      fd.append('file', blob, `${kind}.webp`);
      await api<Me>(kind === 'avatar' ? '/me/avatar' : '/me/cover', { formData: fd, params: asParam });
      await refresh();
      toast(kind === 'avatar' ? 'Аватар обновлён' : 'Обложка обновлена', 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setUploading(null);
    }
  }

  async function changePassword() {
    if (savingPw) return;
    if (!scoped && hasPassword && !oldPw) {
      toast('Введите текущий пароль', 'error');
      return;
    }
    if (newPw.length < 8) {
      toast('Новый пароль должен быть не короче 8 символов', 'error');
      return;
    }
    if (newPw !== newPw2) {
      toast('Новые пароли не совпадают', 'error');
      return;
    }
    setSavingPw(true);
    try {
      await api('/me/password', {
        method: 'POST',
        params: asParam,
        body: { old_password: oldPw, new_password: newPw },
      });
      setOldPw('');
      setNewPw('');
      setNewPw2('');
      toast(hasPassword ? 'Пароль изменён' : 'Пароль установлен', 'ok');
      await refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setSavingPw(false);
    }
  }

  async function togglePref(key: keyof NotificationPrefs) {
    if (!prefs || prefBusy) return;
    const next = !prefs[key];
    setPrefBusy(key);
    setPrefs({ ...prefs, [key]: next });
    try {
      const me = await api<Me>('/me/notification-prefs', {
        method: 'PATCH',
        params: asParam,
        body: { [key]: next },
      });
      setPrefs(me.notification_prefs);
      toast('Настройки уведомлений сохранены', 'ok');
    } catch (e) {
      setPrefs((p) => (p ? { ...p, [key]: !next } : p));
      toast(errMsg(e), 'error');
    } finally {
      setPrefBusy(null);
    }
  }

  async function unblock(b: BlockedUser) {
    try {
      await api(`/users/${b.user.id}/block`, { method: 'DELETE' });
      setBlocked((prev) => (prev ?? []).filter((x) => x.user.id !== b.user.id));
      toast(`@${b.user.username} разблокирован`, 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  }

  async function toggleDmPrivacy() {
    if (dmBusy) return;
    const next = !dmFriendsOnly;
    setDmBusy(true);
    setDmFriendsOnly(next);
    try {
      await api<Me>('/me', { method: 'PATCH', params: asParam, body: { dm_privacy: next ? 'friends' : 'all' } });
      await refresh();
      toast('Настройки личных сообщений сохранены', 'ok');
    } catch (e) {
      setDmFriendsOnly(!next);
      toast(errMsg(e), 'error');
    } finally {
      setDmBusy(false);
    }
  }

  async function toggleBlurUnlistened() {
    if (blurBusy) return;
    const next = !blurUnlistened;
    setBlurBusy(true);
    setBlurUnlistened(next);
    try {
      await api<Me>('/me', { method: 'PATCH', params: asParam, body: { blur_unlistened_illustrations: next } });
      toast('Настройки контента сохранены', 'ok');
    } catch (e) {
      setBlurUnlistened(!next);
      toast(errMsg(e), 'error');
    } finally {
      setBlurBusy(false);
    }
  }

  async function toggleAutoAddLibrary() {
    if (autoAddBusy) return;
    const next = !autoAddLibrary;
    setAutoAddBusy(true);
    setAutoAddLibrary(next);
    try {
      await api<Me>('/me', { method: 'PATCH', params: asParam, body: { auto_add_to_library: next } });
      toast('Настройки контента сохранены', 'ok');
    } catch (e) {
      setAutoAddLibrary(!next);
      toast(errMsg(e), 'error');
    } finally {
      setAutoAddBusy(false);
    }
  }

  async function toggleCommentSub(titleId: number, next: boolean) {
    if (subBusy !== null) return;
    setSubBusy(titleId);
    setCommentTitles((list) =>
      list ? list.map((t) => (t.id === titleId ? { ...t, comment_subscribed: next } : t)) : list
    );
    try {
      await api(`/titles/${titleId}/comment-subscription`, { method: next ? 'PUT' : 'DELETE' });
      toast(next ? 'Уведомления о комментариях включены' : 'Уведомления о комментариях выключены', 'ok');
    } catch (e) {
      setCommentTitles((list) =>
        list ? list.map((t) => (t.id === titleId ? { ...t, comment_subscribed: !next } : t)) : list
      );
      toast(errMsg(e), 'error');
    } finally {
      setSubBusy(null);
    }
  }

  async function saveEmail() {
    if (savingEmail) return;
    const email = newEmail.trim();
    if (!EMAIL_RE.test(email)) {
      toast('Введите корректный email', 'error');
      return;
    }
    setSavingEmail(true);
    try {
      await api<Me>('/me/email', {
        method: 'POST',
        params: asParam,
        body: hasPassword && !scoped ? { email, password: emailPw } : { email },
      });
      await refresh();
      setEmailOpen(false);
      setEmailPw('');
      toast('Почта обновлена — подтвердите её по ссылке в письме', 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setSavingEmail(false);
    }
  }

  async function unlink(provider: AuthProvider) {
    if (unlinking) return;
    setUnlinking(provider);
    try {
      const res = await api<{ identities: Identity[] }>(`/me/identities/${provider}`, {
        method: 'DELETE',
        params: asParam,
      });
      setIdentities(res.identities);
      await refresh();
      toast(`${providerLabel(provider)} отвязан`, 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setUnlinking(null);
    }
  }

  async function revokeSession(id: string) {
    if (revoking) return;
    setRevoking(id);
    try {
      await api(`/me/sessions/${id}`, { method: 'DELETE', params: asParam });
      setSessions((s) => (s ? { ...s, sessions: s.sessions.filter((x) => x.id !== id) } : s));
      toast('Сессия завершена', 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setRevoking(null);
    }
  }

  async function disableTotp() {
    if (totpBusy) return;
    setTotpBusy(true);
    try {
      const me = await api<Me>('/me/totp/disable', { method: 'POST', params: asParam, body: { password: totpDisablePw } });
      setTotpEnabled(me.totp_enabled);
      setTotpDisableOpen(false);
      setTotpDisablePw('');
      toast('Двухфакторная аутентификация отключена', 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setTotpBusy(false);
    }
  }

  async function saveContent(next: ContentPrefs, busy: 'nsfw' | number) {
    if (!content || contentBusy !== null) return;
    const prev = content;
    setContentBusy(busy);
    setContent(next);
    try {
      const me = await api<Me>('/me/content-prefs', {
        method: 'PATCH',
        params: asParam,
        body: { hide_nsfw: next.hide_nsfw, hidden_genres: next.hidden_genres },
      });
      setContent(me.content_prefs);
      toast('Настройки контента сохранены', 'ok');
    } catch (e) {
      setContent(prev);
      toast(errMsg(e), 'error');
    } finally {
      setContentBusy(null);
    }
  }

  function toggleNsfw() {
    if (!content) return;
    void saveContent({ ...content, hide_nsfw: !content.hide_nsfw }, 'nsfw');
  }

  function toggleGenre(id: number) {
    if (!content) return;
    const hidden = content.hidden_genres.includes(id)
      ? content.hidden_genres.filter((g) => g !== id)
      : [...content.hidden_genres, id];
    void saveContent({ ...content, hidden_genres: hidden }, id);
  }

  async function deleteAccount() {
    if (deleting) return;
    if (!delPw) {
      toast('Введите пароль, чтобы подтвердить удаление аккаунта', 'error');
      return;
    }
    setDeleting(true);
    try {
      await api('/me', { method: 'DELETE', body: { password: delPw } });
      leavingRef.current = true;
      logout();
      toast('Ваш аккаунт удалён. До встречи.', 'ok');
      router.replace('/');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setDeleting(false);
      setDelPw('');
    }
  }

  const [headPlain, headAccent] = splitHeading('Мои настройки');

  return (
    <div className={styles.page}>
      {scoped ? null : (
        <Link href={`/user/${encodeURIComponent(user.username)}`} className="back-link">
          <ArrowLeft size={14} />
          {'В профиль'}
        </Link>
      )}

      <header className={styles.header}>
        <span className="eyebrow">{'Аккаунт'}</span>
        <h1 className="section-title">
          {headPlain} <span className="accent">{headAccent}</span>
        </h1>
      </header>

      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <UserIcon size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Профиль'}</h2>
            <p className={styles.panelHint}>
              {'Вы вошли как'}{' '}
              <span className={styles.email}>{user.email ?? user.username}</span>
              {user.email === null ? ' — почта не указана' : null}
            </p>
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="settings-display">
            {'Отображаемое имя'}
          </label>
          <input
            id="settings-display"
            className="input"
            value={displayName}
            maxLength={40}
            placeholder={username || 'Как вас показывать'}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <p className={styles.fieldHint}>
            {'Любые символы, до 40 знаков. Если оставить пустым, будет показан логин.'}
          </p>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="settings-username">
            {'Логин'}
          </label>
          <input
            id="settings-username"
            className="input"
            value={username}
            maxLength={30}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
          />
          <p className={styles.fieldHint}>
            {'audioranobe.com/user/'}
            {username || '…'}
          </p>
        </div>

        <div className={styles.field}>
          <span className={styles.label}>{'О себе'}</span>
          <MarkdownEditor
            value={bio}
            onChange={setBio}
            maxLength={LIMITS.bio}
            placeholder={'Расскажите что-нибудь…'}
            media="image"
          />
        </div>

        <div className={styles.field}>
          <span className={styles.label}>{'Ссылки на соцсети'}</span>
          <SocialsEditor value={socials} onChange={setSocials} />
        </div>

        <div className={styles.panelActions}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={saveProfile}
            disabled={savingProfile}
          >
            {savingProfile ? 'Сохраняем…' : 'Сохранить профиль'}
          </button>
        </div>
      </section>

      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <ImagePlus size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Аватар и обложка'}</h2>
            <p className={styles.panelHint}>
              {'Картиночки.'}
            </p>
          </div>
        </div>

        <div className={styles.imagesRow}>
          <div className={styles.imageBlock}>
            <div className={styles.imageHead}>
              <span className={styles.label}>{'Аватар'}</span>
              <span className={styles.ratio}>{'1:1'}</span>
            </div>
            <div className={styles.imageStage}>
              <div className={styles.avatarPreview}>
                {user.avatar_url ? (
                  <img src={user.avatar_url} alt={'Текущий аватар'} className={styles.previewImg} />
                ) : (
                  <UserIcon size={26} />
                )}
              </div>
            </div>
            <button
              type="button"
              className={`btn ${styles.imageAction}`}
              onClick={() => setCropTarget('avatar')}
              disabled={uploading !== null}
            >
              <ImagePlus size={15} />
              {uploading === 'avatar' ? 'Загружаем…' : 'Сменить аватар'}
            </button>
          </div>

          <div className={styles.imageBlock}>
            <div className={styles.imageHead}>
              <span className={styles.label}>{'Обложка профиля'}</span>
              <span className={styles.ratio}>{'3:1'}</span>
            </div>
            <div className={styles.imageStage}>
              <div className={styles.coverPreview}>
                {user.cover_url ? (
                  <img src={user.cover_url} alt={'Текущая обложка'} className={styles.previewImg} />
                ) : (
                  <ImagePlus size={26} />
                )}
              </div>
            </div>
            <button
              type="button"
              className={`btn ${styles.imageAction}`}
              onClick={() => setCropTarget('cover')}
              disabled={uploading !== null}
            >
              <ImagePlus size={15} />
              {uploading === 'cover' ? 'Загружаем…' : 'Сменить обложку'}
            </button>
          </div>
        </div>
      </section>

      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <KeyRound size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{hasPassword ? 'Пароль' : 'Задать пароль'}</h2>
            <p className={styles.panelHint}>
              {hasPassword
                ? 'Минимум 8 символов. Выберите что-нибудь уникальное.'
                : 'Вы вошли через сторонний сервис, пароля у аккаунта нет. Задайте его, чтобы входить и по логину.'}
            </p>
          </div>
        </div>

        <div className={styles.pwGrid}>
          {!scoped && hasPassword ? (
            <div className={`${styles.field} ${styles.fieldFull}`}>
              <label className={styles.label} htmlFor="settings-oldpw">
                {'Текущий пароль'}
              </label>
              <input
                id="settings-oldpw"
                className="input"
                type="password"
                maxLength={LIMITS.password}
                value={oldPw}
                onChange={(e) => setOldPw(e.target.value)}
                autoComplete="current-password"
              />
            </div>
          ) : null}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="settings-newpw">
              {'Новый пароль'}
            </label>
            <input
              id="settings-newpw"
              className="input"
              type="password"
              maxLength={LIMITS.password}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              autoComplete="new-password"
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="settings-newpw2">
              {'Повторите новый пароль'}
            </label>
            <input
              id="settings-newpw2"
              className="input"
              type="password"
              maxLength={LIMITS.password}
              value={newPw2}
              onChange={(e) => setNewPw2(e.target.value)}
              autoComplete="new-password"
            />
          </div>
        </div>

        <div className={styles.panelActions}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={changePassword}
            disabled={savingPw}
          >
            {savingPw ? 'Сохраняем…' : hasPassword ? 'Сменить пароль' : 'Задать пароль'}
          </button>
        </div>
      </section>

      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <ShieldCheck size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Двухфакторная аутентификация'}</h2>
            <p className={styles.panelHint}>
              {totpEnabled
                ? 'Включена — при входе понадобится код из приложения-аутентификатора.'
                : 'Необязательно. Приложение вроде Google Authenticator или Aegis добавит код при входе.'}
            </p>
          </div>
        </div>

        <div className={styles.panelActions}>
          {totpEnabled ? (
            <button type="button" className="btn btn-ghost" onClick={() => setTotpDisableOpen(true)}>
              {'Отключить'}
            </button>
          ) : scoped ? (
            <p className={styles.panelHint}>{'Включить может только сам пользователь.'}</p>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setTotpModalOpen(true)}>
              {'Включить'}
            </button>
          )}
        </div>
      </section>

      {!sessions ? null : (
      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <Laptop size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Сессии'}</h2>
            <p className={styles.panelHint}>
              {sessions.can_revoke
                ? 'Устройства, на которых выполнен вход. Незнакомую сессию завершите и смените пароль.'
                : `Завершать другие сессии можно через сутки после входа на этом устройстве — ${formatDateTime(sessions.revoke_after)}.`}
            </p>
          </div>
        </div>

        <div className={styles.prefList}>
          {sessions.sessions.map((s) => (
            <div key={s.id} className={styles.prefRow}>
              <div className={styles.prefText}>
                <span className={styles.prefLabel}>{s.device}</span>
                <span className={styles.prefHint}>
                  {s.current ? 'Эта сессия' : `Активность ${timeAgo(s.last_seen_at)}`}
                  {s.ip ? ` · ${s.ip}` : ''}
                  {` · вход ${formatDateTime(s.created_at)}`}
                </span>
              </div>
              {s.current || !sessions.can_revoke ? null : (
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={revoking !== null}
                  onClick={() => revokeSession(s.id)}
                >
                  {revoking === s.id ? 'Завершаем…' : 'Завершить'}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
      )}

      <TotpSetupModal
        open={totpModalOpen}
        onClose={() => setTotpModalOpen(false)}
        onEnabled={() => setTotpEnabled(true)}
      />

      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <LinkIcon size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Способы входа'}</h2>
            <p className={styles.panelHint}>
              {hasPassword
                ? 'Привяжите сервисы, чтобы входить в один клик.'
                : 'У аккаунта пока нет пароля — вход возможен только через привязанные сервисы. Задайте пароль выше, чтобы отвязать последний из них.'}
            </p>
          </div>
        </div>

        <div className={styles.prefList}>
          <div className={`${styles.prefRow} ${styles.emailRow}`}>
            <div className={styles.prefText}>
              <span className={styles.prefLabel}>{'Почта'}</span>
              <span className={styles.prefHint}>
                {user.email ?? 'не указана'}
                {user.email && !user.email_verified ? ' — не подтверждена' : ''}
              </span>
            </div>
            <div className={styles.emailActions}>
              {!scoped && emailVerificationOn && user.email && !user.email_verified ? (
                <button
                  type="button"
                  className={styles.resendBtn}
                  disabled={resending}
                  onClick={resendVerification}
                >
                  {resending ? 'Отправляем…' : 'Отправить письмо повторно'}
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setNewEmail(user.email ?? '');
                  setEmailPw('');
                  setEmailOpen(true);
                }}
              >
                {user.email ? 'Изменить' : 'Добавить'}
              </button>
            </div>
          </div>

          {(identities ?? []).map((idn) => (
            <div key={idn.provider} className={styles.prefRow}>
              <div className={styles.prefText}>
                <span className={styles.prefLabel}>{providerLabel(idn.provider)}</span>
                <span className={styles.prefHint}>
                  {idn.display_name || idn.email || 'привязан'}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={unlinking !== null}
                onClick={() => setToUnlink(idn)}
              >
                {unlinking === idn.provider ? 'Отвязываем…' : 'Отвязать'}
              </button>
            </div>
          ))}
          {identities !== null && identities.length === 0 ? (
            <p className={styles.panelHint}>{'Пока ничего не привязано.'}</p>
          ) : null}
        </div>

        {scoped ? null : (
          <ProviderAuth
            mode="link"
            providers={authProviders}
            hide={(identities ?? []).map((i) => i.provider)}
          />
        )}
      </section>

      {scoped ? null : (
      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <Bell size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Уведомления в браузере'}</h2>
            <p className={styles.panelHint}>
              {notifSubscribed
                ? 'Уведомления в браузере включены на этом устройстве.'
                : notifPerm === 'denied'
                  ? 'Уведомления заблокированы. Разрешите их в настройках браузера для этого сайта.'
                  : notifPerm === 'unsupported'
                    ? 'Ваш браузер не поддерживает уведомления.'
                    : 'Разрешите браузеру показывать уведомления на этом устройстве.'}
            </p>
            {!standalone ? (
              <p className={styles.panelHint}>
                {'На iPhone и iPad уведомления работают только если добавить сайт на экран «Домой» как приложение.'}
              </p>
            ) : null}
          </div>
        </div>

        <div className={styles.panelActions}>
          {notifSubscribed ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={disableBrowserNotifications}
              disabled={notifBusy}
            >
              {notifBusy ? 'Отключаем…' : 'Отключить уведомления'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={enableBrowserNotifications}
              disabled={notifBusy || notifPerm === 'denied' || notifPerm === 'unsupported'}
            >
              {notifBusy ? 'Включаем…' : 'Включить уведомления'}
            </button>
          )}
          {showInstall ? (
            <button type="button" className="btn btn-ghost" onClick={installApp}>
              {'Установить приложение'}
            </button>
          ) : null}
        </div>
      </section>
      )}

      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <Bell size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Уведомления'}</h2>
            <p className={styles.panelHint}>{'Выберите, какие уведомления вы хотите получать.'}</p>
          </div>
        </div>

        <div className={styles.prefList}>
          {PREF_DEFS.map((def) => {
            const on = prefs ? prefs[def.key] : true;
            return (
              <div key={def.key} className={styles.prefRow}>
                <div className={styles.prefText}>
                  <span className={styles.prefLabel}>{def.label}</span>
                  <span className={styles.prefHint}>{def.hint}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={def.label}
                  className={on ? `${styles.switch} ${styles.switchOn}` : styles.switch}
                  disabled={prefBusy !== null}
                  onClick={() => togglePref(def.key)}
                >
                  <span className={styles.knob} />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <MessageSquare size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Личные сообщения'}</h2>
            <p className={styles.panelHint}>{'Кто может писать вам напрямую.'}</p>
          </div>
        </div>

        <div className={styles.prefList}>
          <div className={styles.prefRow}>
            <div className={styles.prefText}>
              <span className={styles.prefLabel}>{'Только друзья могут писать мне'}</span>
              <span className={styles.prefHint}>
                {'Писать вам первыми смогут только друзья.'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={dmFriendsOnly}
              aria-label={'Только друзья могут писать мне'}
              className={dmFriendsOnly ? `${styles.switch} ${styles.switchOn}` : styles.switch}
              disabled={dmBusy}
              onClick={toggleDmPrivacy}
            >
              <span className={styles.knob} />
            </button>
          </div>
          {!scoped ? (
            <div className={styles.prefRow}>
              <div className={styles.prefText}>
                <span className={styles.prefLabel}>{'Заблокированные пользователи'}</span>
                <span className={styles.prefHint}>
                  {blocked === null
                    ? 'Загрузка…'
                    : blocked.length === 0
                      ? 'Вы никого не блокировали. Заблокировать можно на странице пользователя.'
                      : 'С ними нельзя переписываться ни вам, ни им.'}
                </span>
                {blocked && blocked.length > 0 ? (
                  <ul className={styles.blockedList}>
                    {blocked.map((b) => (
                      <li key={b.user.id} className={styles.blockedRow}>
                        <Link href={`/user/${b.user.username}`} className={styles.blockedName}>
                          {b.user.display_name || b.user.username}
                          <span className={styles.blockedHandle}>{`@${b.user.username}`}</span>
                        </Link>
                        <button type="button" className="btn btn-ghost" onClick={() => void unblock(b)}>
                          {'Разблокировать'}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {commentTitles && commentTitles.length > 0 ? (
        <section className={`glass-panel ${styles.panel}`}>
          <div className={styles.panelHead}>
            <MessageSquare size={16} className={styles.panelIcon} />
            <div>
              <h2 className={styles.panelTitle}>{'Комментарии к вашим тайтлам'}</h2>
              <p className={styles.panelHint}>
                {'Уведомления о новых комментариях к тайтлам ваших чтецов.'}
              </p>
            </div>
          </div>

          <div className={styles.prefList}>
            {commentTitles.map((t) => (
              <div key={t.id} className={styles.prefRow}>
                <div className={styles.prefText}>
                  <Link href={`/title/${encodeURIComponent(t.slug)}`} className={styles.prefLabel}>
                    {t.name}
                  </Link>
                  <span className={styles.prefHint}>{'Уведомлять о новых комментариях'}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={t.comment_subscribed}
                  aria-label={`Уведомления о комментариях: ${t.name}`}
                  className={
                    t.comment_subscribed
                      ? `${styles.switch} ${styles.switchOn}`
                      : styles.switch
                  }
                  disabled={subBusy !== null}
                  onClick={() => toggleCommentSub(t.id, !t.comment_subscribed)}
                >
                  <span className={styles.knob} />
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <Modal
        open={emailOpen}
        onClose={() => setEmailOpen(false)}
        title={user.email ? 'Изменить почту' : 'Добавить почту'}
      >
        <div className={styles.editForm}>
          <label className={styles.label} htmlFor="settings-newemail">
            {'Новый адрес'}
          </label>
          <input
            id="settings-newemail"
            className="input"
            type="email"
            maxLength={LIMITS.email}
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            autoComplete="email"
          />
          {!scoped && hasPassword ? (
            <>
              <label className={styles.label} htmlFor="settings-emailpw">
                {'Текущий пароль'}
              </label>
              <input
                id="settings-emailpw"
                className="input"
                type="password"
                maxLength={LIMITS.password}
                value={emailPw}
                onChange={(e) => setEmailPw(e.target.value)}
                autoComplete="current-password"
              />
            </>
          ) : null}
          <p className={styles.panelHint}>
            {'Новый адрес нужно будет подтвердить — на него придёт письмо со ссылкой.'}
          </p>
          <div className={styles.panelActions}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void saveEmail()}
              disabled={savingEmail}
            >
              {savingEmail ? 'Сохраняем…' : 'Сохранить'}
            </button>
          </div>
        </div>
      </Modal>

      <section className={`glass-panel ${styles.panel}`}>
        <div className={styles.panelHead}>
          <EyeOff size={16} className={styles.panelIcon} />
          <div>
            <h2 className={styles.panelTitle}>{'Контент'}</h2>
            <p className={styles.panelHint}>
              {'Скрытые тайтлы не появляются в каталоге, поиске, на главной и в рекомендациях.'}
            </p>
          </div>
        </div>

        <div className={styles.prefList}>
          <div className={styles.prefRow}>
            <div className={styles.prefText}>
              <span className={styles.prefLabel}>{'Скрывать 18+'}</span>
              <span className={styles.prefHint}>
                {'Тайтлы с меткой 18+ не будут показываться в списках'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={content ? content.hide_nsfw : true}
              aria-label={'Скрывать 18+'}
              className={
                (content ? content.hide_nsfw : true)
                  ? `${styles.switch} ${styles.switchOn}`
                  : styles.switch
              }
              disabled={!content || contentBusy !== null}
              onClick={toggleNsfw}
            >
              <span className={styles.knob} />
            </button>
          </div>

          <div className={styles.prefRow}>
            <div className={styles.prefText}>
              <span className={styles.prefLabel}>{'Скрывать иллюстрации непрослушанных глав'}</span>
              <span className={styles.prefHint}>
                {'Превью размывается, пока глава не прослушана хотя бы наполовину.'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={blurUnlistened}
              aria-label={'Скрывать иллюстрации непрослушанных глав'}
              className={blurUnlistened ? `${styles.switch} ${styles.switchOn}` : styles.switch}
              disabled={blurBusy}
              onClick={toggleBlurUnlistened}
            >
              <span className={styles.knob} />
            </button>
          </div>

          <div className={styles.prefRow}>
            <div className={styles.prefText}>
              <span className={styles.prefLabel}>{'Автоматически добавлять в библиотеку'}</span>
              <span className={styles.prefHint}>
                {'Книга попадёт в вашу библиотеку со статусом «Слушаю» после того, как вы дослушаете главу до конца. По умолчанию выключено.'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoAddLibrary}
              aria-label={'Автоматически добавлять в библиотеку'}
              className={autoAddLibrary ? `${styles.switch} ${styles.switchOn}` : styles.switch}
              disabled={autoAddBusy}
              onClick={toggleAutoAddLibrary}
            >
              <span className={styles.knob} />
            </button>
          </div>

          {sensitiveGenres.map((g) => {
            const on = content ? content.hidden_genres.includes(g.id) : false;
            return (
              <div key={g.id} className={styles.prefRow}>
                <div className={styles.prefText}>
                  <span className={styles.prefLabel}>{`Скрывать «${g.name}»`}</span>
                  <span className={styles.prefHint}>
                    {'Тег помечен администрацией — по умолчанию показывается'}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`Скрывать ${g.name}`}
                  className={on ? `${styles.switch} ${styles.switchOn}` : styles.switch}
                  disabled={!content || contentBusy !== null}
                  onClick={() => toggleGenre(g.id)}
                >
                  <span className={styles.knob} />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {scoped ? null : (
      <section className={`glass-panel ${styles.panel} ${styles.dangerPanel}`}>
        <div className={styles.panelHead}>
          <ShieldAlert size={16} className={`${styles.panelIcon} ${styles.dangerIcon}`} />
          <div>
            <h2 className={styles.panelTitle}>{'Опасная зона'}</h2>
            <p className={styles.panelHint}>
              {'Аккаунт будет удалён навсегда — это нельзя отменить.'}
            </p>
          </div>
        </div>

        <div className={styles.panelActions}>
          {hasPassword ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setDelPw('');
                setDelOpen(true);
              }}
            >
              {'Удалить аккаунт'}
            </button>
          ) : (
            <p className={styles.panelHint}>
              {'Чтобы удалить аккаунт, сначала задайте пароль в разделе выше.'}
            </p>
          )}
        </div>
      </section>
      )}

      <ImageCropper
        open={cropTarget === 'avatar'}
        onClose={() => setCropTarget(null)}
        aspect={1}
        overlay="circle"
        title={'Обрезка аватара'}
        maxWidth={1024}
        maxHeight={1024}
        onCropped={(blob) => uploadImage('avatar', blob)}
      />
      <ImageCropper
        open={cropTarget === 'cover'}
        onClose={() => setCropTarget(null)}
        aspect={3}
        overlay="cover"
        title={'Обрезка обложки профиля'}
        maxWidth={2048}
        maxHeight={2048}
        onCropped={(blob) => uploadImage('cover', blob)}
      />

      <ConfirmDialog
        open={toUnlink !== null}
        onClose={() => setToUnlink(null)}
        onConfirm={() => {
          if (toUnlink) void unlink(toUnlink.provider);
          setToUnlink(null);
        }}
        title={toUnlink ? `Отвязать ${providerLabel(toUnlink.provider)}?` : ''}
        body={
          toUnlink
            ? `Войти через ${providerLabel(toUnlink.provider)} больше не получится${
                toUnlink.email || toUnlink.display_name
                  ? ` — аккаунт ${toUnlink.display_name || toUnlink.email} будет отвязан`
                  : ''
              }. Привязать обратно можно в любой момент.`
            : ''
        }
        danger
      />

      <ConfirmDialog
        open={totpDisableOpen}
        onClose={() => {
          setTotpDisableOpen(false);
          setTotpDisablePw('');
        }}
        onConfirm={disableTotp}
        title={'Отключить двухфакторную аутентификацию?'}
        danger
        body={
          <div className={styles.deleteBody}>
            <p>{'При входе больше не будет запрашиваться код из приложения.'}</p>
            {scoped ? null : (
              <>
                <label className={styles.label} htmlFor="settings-totp-disable-pw">
                  {'Подтвердите действие паролем'}
                </label>
                <input
                  id="settings-totp-disable-pw"
                  className="input"
                  type="password"
                  maxLength={LIMITS.password}
                  value={totpDisablePw}
                  onChange={(e) => setTotpDisablePw(e.target.value)}
                  autoComplete="current-password"
                  placeholder={'Ваш пароль'}
                />
              </>
            )}
          </div>
        }
      />

      <ConfirmDialog
        open={delOpen}
        onClose={() => setDelOpen(false)}
        onConfirm={deleteAccount}
        title={'Удалить аккаунт?'}
        danger
        body={
          <div className={styles.deleteBody}>
            <p>
              {'Это необратимо. Аккаунт будет удалён навсегда.'}
            </p>
            <label className={styles.label} htmlFor="settings-delpw">
              {'Подтвердите действие паролем'}
            </label>
            <input
              id="settings-delpw"
              className="input"
              type="password"
              maxLength={LIMITS.password}
              value={delPw}
              onChange={(e) => setDelPw(e.target.value)}
              autoComplete="current-password"
              placeholder={'Ваш пароль'}
            />
          </div>
        }
      />
    </div>
  );
}
