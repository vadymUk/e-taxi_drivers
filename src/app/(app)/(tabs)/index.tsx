import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/ui/empty-state';
import { TabScreen } from '@/components/ui/tab-screen';

// Placeholder until stage 4.
export default function OrdersScreen() {
  const { t } = useTranslation();

  return (
    <TabScreen title={t('orders.title')}>
      <EmptyState icon={{ ios: 'car', android: 'local_taxi', web: 'local_taxi' }} title={t('common.comingSoon')} hint={t('orders.placeholder')} />
    </TabScreen>
  );
}
