import type { Metadata } from 'next';
import LegalDoc from '../LegalDoc';

export const metadata: Metadata = {
  title: 'Политика конфиденциальности — AudioRanobe',
  alternates: { canonical: '/legal/privacy' },
};

export default function PrivacyPage() {
  return (
    <LegalDoc
      type="privacy"
      title="Политика"
      accent="конфиденциальности"
      subtitle="Какие данные собирает AudioRanobe, зачем и как их удалить."
      errorTitle="Не удалось загрузить политику конфиденциальности"
    />
  );
}
