import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ProfileForm } from '@/features/auth/profile-form';

export default function ProfileEditScreen() {
  const { t } = useTranslation();
  return <ProfileForm mode="edit" title={t('profile.edit')} onSaved={() => router.back()} />;
}
