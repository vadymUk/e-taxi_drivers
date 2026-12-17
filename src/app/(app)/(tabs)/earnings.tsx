import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/ui/empty-state';
import { TabScreen } from '@/components/ui/tab-screen';

// Placeholder until stage 8.
export default function EarningsScreen() {
  const { t } = useTranslation();

  return (
    <TabScreen title={t('earnings.title')}>
      <EmptyState icon={{ ios: 'eurosign.circle', android: 'payments', web: 'payments' }} title={t('common.comingSoon')} hint={t('earnings.placeholder')} />
    </TabScreen>
  );
}
