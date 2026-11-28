import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { fetchMeta } from '@/lib/serverFetch';
import EmptyState from '@/components/EmptyState/EmptyState';
import Markdown from '@/components/Markdown/Markdown';
import styles from './legal.module.css';

function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

export default async function LegalDoc({
  type,
  title,
  accent,
  subtitle,
  errorTitle,
}: {
  type: 'privacy' | 'terms';
  title: string;
  accent: string;
  subtitle: string;
  errorTitle: string;
}) {
  const doc = await fetchMeta<{ body: string }>(`/legal/${type}`);
  const body = doc?.body ?? '';
  const sections = body
    .split('\n')
    .filter((l) => l.startsWith('## '))
    .map((l) => {
      const text = l.slice(3).trim();
      return { id: headingId(text), text };
    });

  return (
    <div className={styles.wrap}>
      <Link href="/" className="back-link">
        <ArrowLeft size={14} />
        {'На главную'}
      </Link>

      <h1 className={styles.title}>
        {title} <span className={styles.titleAccent}>{accent}</span>
      </h1>
      <p className={styles.subtitle}>{subtitle}</p>

      {!body ? (
        <EmptyState title={errorTitle} body="Попробуйте обновить страницу позже." />
      ) : (
        <>
          {sections.length > 0 ? (
            <nav className={styles.toc} aria-label="Разделы документа">
              {sections.map((s) => (
                <a key={s.id} href={`#${s.id}`} className={styles.tocLink}>
                  {s.text}
                </a>
              ))}
            </nav>
          ) : null}

          <div className={styles.section}>
            <Markdown source={body} />
          </div>
        </>
      )}
    </div>
  );
}
