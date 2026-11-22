'use client';

import { useEffect, useRef, useState } from 'react';
import { Brain, ChevronRight, Loader2, MessageSquareText } from 'lucide-react';
import { api } from '@/lib/api';
import { errMsg } from '@/lib/toast';
import type { StressLive } from '@/lib/types';
import Modal from '@/components/Modal/Modal';
import Spinner from '@/components/Spinner/Spinner';
import styles from './StressLive.module.css';

const PHASES: Record<NonNullable<StressLive['live']>['phase'], string> = {
  engine: 'Готовим текст',
  waiting: 'Ждём ответа модели',
  thinking: 'Модель размышляет',
  writing: 'Модель пишет ответ',
  done: 'Готово',
  error: 'Ошибка',
};

const elapsed = (s: number): string => (s < 60 ? `${s} с` : `${Math.floor(s / 60)} мин ${s % 60} с`);

const answerStarted = (live: StressLive['live']): boolean => !!live && live.answer.trim() !== '';

/** Text that follows its own end while the reader is at the bottom. */
function Tail({ text, className }: { text: string; className: string }) {
  const ref = useRef<HTMLPreElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [text]);
  return (
    <pre
      ref={ref}
      className={className}
      tabIndex={0}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
    >
      {text}
    </pre>
  );
}

export default function StressLiveModal({ chapterId, title, onClose }: { chapterId: number; title: string; onClose: () => void }) {
  const [data, setData] = useState<StressLive | null>(null);
  const [error, setError] = useState('');
  const [thinkOpen, setThinkOpen] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    let timer = 0;
    const tick = async () => {
      let next = 3000;
      try {
        const r = await api<StressLive>(`/panel/stress/${chapterId}/live`);
        if (!alive) return;
        setData(r);
        setError('');
        next = r.status === 'queued' || r.status === 'running' ? 1200 : 5000;
      } catch (e) {
        if (!alive) return;
        setError(errMsg(e));
      }
      timer = window.setTimeout(() => void tick(), next);
    };
    void tick();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [chapterId]);

  const live = data?.live ?? null;
  const running = data?.status === 'running';
  const thinking = running && live?.phase === 'thinking';
  const writing = running && live?.phase === 'writing';
  const showThink = thinkOpen ?? !answerStarted(live);
  const answer = live ? [live.done, live.answer].filter((s) => s.trim() !== '').join('\n\n') : '';

  return (
    <Modal open onClose={onClose} title="Что делает ИИ" subtitle={title} size="xwide">
      {!data ? (
        error ? <p className={styles.error}>{error}</p> : <div className={styles.center}><Spinner /></div>
      ) : (
        <div className={styles.root}>
          <div className={styles.state}>
            {running ? <Loader2 size={15} className={styles.spin} aria-hidden="true" /> : null}
            <b role="status">
              {data.status === 'queued' ? 'В очереди' : data.status === 'error' ? 'Ошибка' : data.status === 'done' ? `Готово, исправлений: ${data.fixes}` : live ? PHASES[live.phase] : 'Запускается'}
            </b>
            {live && live.chunks > 0 ? <span>{`кусок ${live.chunk} из ${live.chunks}`}</span> : null}
            {live && live.passes > 1 ? <span>{`проход ${live.pass} из ${live.passes}`}</span> : null}
            {live ? <span>{elapsed(Math.max(0, (running ? data.now : live.updated_at) - live.started_at))}</span> : null}
            {live?.model ? <span>{live.model}</span> : null}
          </div>
          {data.error ? <p className={styles.error}>{data.error}</p> : null}
          {error ? <p className={styles.error}>{error}</p> : null}
          {data.status === 'queued' ? null : !live ? (
            <p className={styles.empty}>{running ? 'Данных пока нет.' : 'Запись этой проверки не сохранилась.'}</p>
          ) : (
            <>
              {live.reasoning ? (
                <section className={styles.think}>
                  <button type="button" className={styles.thinkHead} aria-expanded={showThink} onClick={() => setThinkOpen(!showThink)}>
                    <ChevronRight size={15} className={showThink ? styles.chevOpen : styles.chev} aria-hidden="true" />
                    <Brain size={15} aria-hidden="true" />
                    <span>Размышления модели</span>
                    {thinking ? <em className={styles.now}>сейчас</em> : null}
                    <small>{`${live.reasoning_chars.toLocaleString('ru-RU')} зн.`}</small>
                  </button>
                  {showThink ? <Tail text={live.reasoning} className={styles.thinkText} /> : null}
                </section>
              ) : null}
              <section className={styles.out}>
                <h4 className={styles.outHead}>
                  <MessageSquareText size={15} aria-hidden="true" />
                  <span>Ответ</span>
                  {writing ? <em className={styles.now}>сейчас</em> : null}
                  <small>{`${answer.length.toLocaleString('ru-RU')} зн.`}</small>
                </h4>
                {answer ? <Tail text={answer} className={styles.outText} /> : <p className={styles.empty}>{running ? 'Модель ещё не начала отвечать.' : 'Ответа нет.'}</p>}
              </section>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
