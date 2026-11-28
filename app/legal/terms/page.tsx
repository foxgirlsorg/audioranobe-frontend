import type { Metadata } from 'next';
import LegalDoc from '../LegalDoc';

export const metadata: Metadata = {
  title: 'Условия использования — AudioRanobe',
  alternates: { canonical: '/legal/terms' },
};

export default function TermsPage() {
  return (
    <LegalDoc
      type="terms"
      title="Условия"
      accent="использования"
      subtitle="Правила и ответственность при использовании AudioRanobe."
      errorTitle="Не удалось загрузить условия"
    />
  );
}
