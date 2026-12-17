import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/ui/empty-state';
import { TabScreen } from '@/components/ui/tab-screen';

// Placeholder until stage 2.
export default function ProfileScreen() {
  const { t } = useTranslation();

  return (
    <TabScreen title={t('profile.title')}>
      <EmptyState icon={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }} title={t('common.comingSoon')} hint={t('profile.placeholder')} />
    </TabScreen>
  );
}
