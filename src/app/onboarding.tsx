import { useTranslation } from 'react-i18next';

import { ProfileForm } from '@/features/auth/profile-form';

export default function OnboardingScreen() {
  const { t } = useTranslation();
  // Once the profile is complete the root layout switches to the app on its own.
  return <ProfileForm mode="onboarding" title={t('onboarding.title')} />;
}
