'use client';

import { useEffect, useState } from 'react';
import { Loader2, Play, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { api } from '@/lib/api';
import { errMsg, useToast } from '@/lib/toast';
import type { StressSettings, StressTestResult } from '@/lib/types';
import { ErrorPanel } from '../modnav';
import Select from '@/components/Select/Select';
import Spinner from '@/components/Spinner/Spinner';
import styles from './page.module.css';

const EFFORTS = [
  { value: '', label: 'Не задано' },
  { value: 'low', label: 'low' },
  { value: 'medium', label: 'medium' },
  { value: 'high', label: 'high' },
];

const SCOPES = [
  { value: 'all', label: 'Все слова' },
  { value: 'homographs', label: 'Только омографы' },
];

const PINS = [
  { value: 'all', label: 'Закреплять все ударения' },
  { value: 'changed', label: 'Только исправленные' },
];

const PASSES = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
];

const numOrNull = (s: string): number | null => (s.trim() === '' ? null : Number(s));

function NumField({
  id,
  label,
  value,
  onChange,
  min,
  max,
  step,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        className="input"
        value={value ?? ''}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(numOrNull(e.target.value))}
      />
    </div>
  );
}

export default function StressAiPanel() {
  const { toast } = useToast();
  const [cfg, setCfg] = useState<StressSettings | null>(null);
  const [saved, setSaved] = useState<StressSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [saving, setSaving] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [promptEdit, setPromptEdit] = useState<string | null>(null);
  const [englishEdit, setEnglishEdit] = useState<string | null>(null);
  const [clearKey, setClearKey] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [modelsBusy, setModelsBusy] = useState(false);
  const [testText, setTestText] = useState('');
  const [overrides, setOverrides] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<StressTestResult | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api<StressSettings>('/admin/stress-settings')
      .then((s) => {
        if (!alive) return;
        setCfg(s);
        setSaved(s);
        setOverrides(s.overrides.map((o) => `${o.from} > ${o.to}`).join('\n'));
      })
      .catch((e) => {
        if (alive) setError(errMsg(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [nonce]);

  const patch = (p: Partial<StressSettings>) => setCfg((c) => (c ? { ...c, ...p } : c));

  const loadModels = async () => {
    if (!cfg || modelsBusy) return;
    setModelsBusy(true);
    try {
      const body: Record<string, unknown> = {};
      if (cfg.base_url.trim() !== '') body.base_url = cfg.base_url.trim();
      if (apiKey.trim() !== '') body.api_key = apiKey.trim();
      const r = await api<{ models: string[] }>('/admin/stress-settings/models', { method: 'POST', body });
      setModels(r.models);
      toast(`Моделей загружено: ${r.models.length}`);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setModelsBusy(false);
    }
  };

  const save = async () => {
    if (!cfg || !saved || saving) return;
    setSaving(true);
    const prompt = (promptEdit ?? cfg.system_prompt).trim();
    const englishPrompt = (englishEdit ?? cfg.english_prompt).trim();
    try {
      const body: Record<string, unknown> = {
        base_url: cfg.base_url.trim(),
        model: cfg.model.trim(),
        temperature: cfg.temperature,
        top_p: cfg.top_p,
        frequency_penalty: cfg.frequency_penalty,
        presence_penalty: cfg.presence_penalty,
        seed: cfg.seed,
        reasoning_effort: cfg.reasoning_effort,
        extra: cfg.extra,
        timeout_seconds: cfg.timeout_seconds,
        chunk_chars: cfg.chunk_chars,
        system_prompt: [cfg.default_prompt_all, cfg.default_prompt_homographs].includes(prompt) ? '' : prompt,
        scope: cfg.scope,
        pin: cfg.pin,
        passes: cfg.passes,
        english: cfg.english,
        names: cfg.names,
        context_chars: cfg.context_chars,
        include_title: cfg.include_title,
        hint_homographs: cfg.hint_homographs,
        include_readings: cfg.include_readings,
        english_prompt: englishPrompt === cfg.default_english_prompt ? '' : englishPrompt,
        overrides: overrides
          .split('\n')
          .map((line) => line.split('>').map((s) => s.trim()))
          .filter((p) => p.length === 2 && p[0] !== '' && p[1] !== '')
          .map(([from, to]) => ({ from, to })),
      };
      for (const k of Object.keys(body)) {
        if (JSON.stringify(body[k]) === JSON.stringify(saved[k as keyof StressSettings])) delete body[k];
      }
      if (clearKey) body.api_key = '';
      else if (apiKey.trim() !== '') body.api_key = apiKey.trim();

      const next = await api<StressSettings>('/admin/stress-settings', { method: 'PUT', body });
      setCfg(next);
      setSaved(next);
      setPromptEdit(null);
      setEnglishEdit(null);
      setApiKey('');
      setClearKey(false);
      toast('Настройки ИИ-ударений сохранены', 'ok');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    if (testing || testText.trim() === '') return;
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await api<StressTestResult>('/admin/stress-settings/test', { method: 'POST', body: { text: testText } }));
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.center}>
        <Spinner />
      </div>
    );
  }
  if (error || !cfg) {
    return <ErrorPanel message={error ?? 'Не удалось загрузить настройки ИИ-ударений'} onRetry={() => setNonce((n) => n + 1)} />;
  }

  const { usage } = cfg;
  const scopeDefault = cfg.scope === 'all' ? cfg.default_prompt_all : cfg.default_prompt_homographs;

  return (
    <div className={`glass-panel ${styles.panel}`}>
      <h2 className={styles.sectionTitle}>ИИ-ударения</h2>
      <p className={styles.lead}>
        Языковая модель расставляет ударения в омографах (например, «губы», «глаза») и пишет их в текст глав. Нужен OpenAI-совместимый API.
      </p>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="stress-base">
          Адрес API
        </label>
        <input
          id="stress-base"
          className="input"
          placeholder="https://api.openai.com/v1"
          value={cfg.base_url}
          onChange={(e) => patch({ base_url: e.target.value })}
        />
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="stress-key">
          Ключ API
        </label>
        <input
          id="stress-key"
          type="password"
          className="input"
          autoComplete="off"
          placeholder={cfg.has_key ? '•••••••• (задан) — оставьте пустым, чтобы не менять' : 'API-ключ провайдера'}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          disabled={clearKey}
        />
        {cfg.has_key ? (
          <label className={styles.clearRow}>
            <input type="checkbox" checked={clearKey} onChange={(e) => setClearKey(e.target.checked)} />
            Удалить сохранённый ключ
          </label>
        ) : null}
      </div>

      <div className={styles.field}>
        <span className={styles.label}>Модель</span>
        <div className={styles.inline}>
          {models.length > 0 ? (
            <Select
              block
              ariaLabel="Модель из списка"
              value={cfg.model}
              placeholder="— из списка —"
              options={models.map((m) => ({ value: m, label: m }))}
              onChange={(v) => patch({ model: v })}
            />
          ) : null}
          <input
            id="stress-model"
            className={`input ${styles.inlineInput}`}
            placeholder="id модели, например gpt-4o-mini"
            value={cfg.model}
            onChange={(e) => patch({ model: e.target.value })}
          />
          <button type="button" className="btn btn-ghost" onClick={loadModels} disabled={modelsBusy}>
            {modelsBusy ? <Loader2 size={15} className={styles.spin} /> : <RefreshCw size={15} />}
            Загрузить модели
          </button>
        </div>
      </div>

      <div className={styles.row}>
        <NumField id="stress-temp" label="Temperature" value={cfg.temperature} onChange={(v) => patch({ temperature: v })} min={0} max={2} step={0.05} />
        <NumField id="stress-top-p" label="Top p" value={cfg.top_p} onChange={(v) => patch({ top_p: v })} min={0} max={1} step={0.05} />
        <NumField id="stress-freq" label="Штраф за частоту" value={cfg.frequency_penalty} onChange={(v) => patch({ frequency_penalty: v })} step={0.1} />
        <NumField id="stress-pres" label="Штраф за присутствие" value={cfg.presence_penalty} onChange={(v) => patch({ presence_penalty: v })} step={0.1} />
        <NumField id="stress-seed" label="Seed" value={cfg.seed} onChange={(v) => patch({ seed: v })} />
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="stress-effort">
            Reasoning effort
          </label>
          <Select
            id="stress-effort"
            block
            value={cfg.reasoning_effort ?? ''}
            options={EFFORTS}
            onChange={(v) => patch({ reasoning_effort: v || null })}
          />
        </div>
        <NumField id="stress-timeout" label="Таймаут молчания, с (10–600)" value={cfg.timeout_seconds} onChange={(v) => patch({ timeout_seconds: v ?? 0 })} min={10} max={600} />
        <NumField id="stress-chunk" label="Размер куска, знаков (2000–60000)" value={cfg.chunk_chars} onChange={(v) => patch({ chunk_chars: v ?? 0 })} min={2000} max={60000} />
      </div>

      <div className={styles.row}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="stress-scope">
            Охват
          </label>
          <Select id="stress-scope" block value={cfg.scope} options={SCOPES} onChange={(v) => patch({ scope: v as StressSettings['scope'] })} />
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="stress-pin">
            Запись в текст
          </label>
          <Select id="stress-pin" block value={cfg.pin} options={PINS} onChange={(v) => patch({ pin: v as StressSettings['pin'] })} />
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="stress-passes">
            Проходов модели (1–3)
          </label>
          <Select id="stress-passes" block value={String(cfg.passes)} options={PASSES} onChange={(v) => patch({ passes: Number(v) })} />
        </div>
        <NumField id="stress-context" label="Контекст, знаков (0–4000)" value={cfg.context_chars} onChange={(v) => patch({ context_chars: v ?? 0 })} min={0} max={4000} />
      </div>

      <div className={styles.field}>
        <label className={styles.clearRow}>
          <input type="checkbox" checked={cfg.include_title} onChange={(e) => patch({ include_title: e.target.checked })} />
          Передавать название книги и главы
        </label>
        <label className={styles.clearRow}>
          <input type="checkbox" checked={cfg.hint_homographs} onChange={(e) => patch({ hint_homographs: e.target.checked })} />
          Подсказывать омографы из куска
        </label>
        <label className={styles.clearRow}>
          <input type="checkbox" checked={cfg.english} onChange={(e) => patch({ english: e.target.checked })} />
          Английские слова — английским произношением
        </label>
        {cfg.scope === 'homographs' ? (
          <>
            <label className={styles.clearRow}>
              <input type="checkbox" checked={cfg.names} onChange={(e) => patch({ names: e.target.checked })} />
              Имена и заимствованные слова
            </label>
            <label className={styles.clearRow}>
              <input type="checkbox" checked={cfg.include_readings} onChange={(e) => patch({ include_readings: e.target.checked })} />
              Передавать варианты чтения омографов
            </label>
          </>
        ) : null}
      </div>

      <div className={styles.field}>
        <div className={styles.headRow}>
          <label className={styles.label} htmlFor="stress-english-prompt">
            Промпт для английских слов
          </label>
          <button type="button" className="btn btn-ghost" onClick={() => { setEnglishEdit(null); patch({ english_prompt: '' }); }}>
            <RotateCcw size={15} />
            Вернуть по умолчанию
          </button>
        </div>
        <textarea
          id="stress-english-prompt"
          className={`textarea ${styles.promptArea}`}
          value={englishEdit ?? (cfg.english_prompt || cfg.default_english_prompt)}
          onChange={(e) => setEnglishEdit(e.target.value)}
          disabled={!cfg.english}
        />
        <span className={styles.hint}>Если поле очистить, вернётся стандартный промпт.</span>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="stress-overrides">
          Замены перед озвучкой
        </label>
        <textarea
          id="stress-overrides"
          className={`textarea ${styles.promptArea}`}
          placeholder="секс > сэкс"
          value={overrides}
          onChange={(e) => setOverrides(e.target.value)}
        />
        <span className={styles.hint}>
          По одной на строку: «буквы &gt; как читать». Действуют только при озвучке и внутри любых слов (секс → сэкс и в «сексуальный»), текст книги не меняется. Ударение в замене можно задать знаком «+».
        </span>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="stress-extra">
          Доп. параметры запроса (JSON-объект)
        </label>
        <textarea
          id="stress-extra"
          className={`textarea ${styles.mono}`}
          placeholder='{"top_k": 40}'
          value={cfg.extra}
          onChange={(e) => patch({ extra: e.target.value })}
        />
        <span className={styles.hint}>Сливаются в тело запроса. Пусто — ничего не добавлять.</span>
      </div>

      <div className={styles.field}>
        <div className={styles.headRow}>
          <label className={styles.label} htmlFor="stress-prompt">
            Системный промпт
          </label>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => { setPromptEdit(null); patch({ system_prompt: '' }); }}
          >
            <RotateCcw size={15} />
            Вернуть по умолчанию
          </button>
        </div>
        <textarea
          id="stress-prompt"
          className={`textarea ${styles.promptArea}`}
          value={promptEdit ?? (cfg.system_prompt || scopeDefault)}
          onChange={(e) => setPromptEdit(e.target.value)}
        />
        <span className={styles.hint}>Если поле очистить, вернётся стандартный промпт.</span>
      </div>

      <span className={styles.hint}>
        {`Токенов на входе: ${usage.tokens_in.toLocaleString('ru-RU')} · на выходе: ${usage.tokens_out.toLocaleString('ru-RU')} · глав обработано: ${usage.chapters_done.toLocaleString('ru-RU')}`}
      </span>

      <div className={styles.actions}>
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? <Loader2 size={15} className={styles.spin} /> : <Save size={15} />}
          Сохранить
        </button>
      </div>

      <div className={styles.testBox}>
        <span className={styles.label}>Проверка</span>
        <span className={styles.hint}>Запускается с сохранёнными настройками. Текст до 20000 знаков.</span>
        <textarea
          className={`textarea ${styles.testArea}`}
          placeholder="Вставьте фрагмент текста с омографами"
          value={testText}
          onChange={(e) => setTestText(e.target.value)}
        />
        <div className={styles.actions}>
          <button type="button" className="btn" onClick={runTest} disabled={testing || testText.trim() === ''}>
            {testing ? <Loader2 size={15} className={styles.spin} /> : <Play size={15} />}
            Проверить
          </button>
        </div>
        {testResult ? (
          <>
            <span className={styles.hint}>
              {`Исправлено: ${testResult.fixes} · закреплено ударений: ${testResult.pinned} · английских слов: ${Object.keys(testResult.lexicon).length} · токенов: ${testResult.tokens_in} / ${testResult.tokens_out}`}
            </span>
            {Object.keys(testResult.lexicon).length > 0 ? (
              <div className={styles.field}>
                <span className={styles.label}>Английские слова</span>
                <p className={styles.result}>{Object.entries(testResult.lexicon).map(([w, r]) => `${w} → ${r}`).join(' · ')}</p>
              </div>
            ) : null}
            <div className={styles.field}>
              <span className={styles.label}>Результат</span>
              <p className={styles.result}>{testResult.text}</p>
            </div>
            <div className={styles.field}>
              <span className={styles.label}>Ответ модели</span>
              <pre className={styles.raw}>{testResult.raw.join('\n---\n')}</pre>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
