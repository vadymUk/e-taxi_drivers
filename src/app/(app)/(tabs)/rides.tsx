import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/ui/empty-state';
import { TabScreen } from '@/components/ui/tab-screen';

// Placeholder until stage 6.
export default function RidesScreen() {
  const { t } = useTranslation();

  return (
    <TabScreen title={t('rides.title')}>
      <EmptyState icon={{ ios: 'list.bullet.rectangle', android: 'receipt_long', web: 'receipt_long' }} title={t('common.comingSoon')} hint={t('rides.placeholder')} />
    </TabScreen>
  );
}
