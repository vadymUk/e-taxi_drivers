import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { FormScreen } from '@/components/ui/form-screen';
import { TextField } from '@/components/ui/text-field';
import { sendEmailCode, verifyEmailCode } from '@/features/auth/email-otp';
import { errorMessage } from '@/lib/errors';

const RESEND_SECONDS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function backToEmail() {
  if (router.canGoBack()) router.back();
  else router.replace('/sign-in');
}

export default function VerifyScreen() {
  const { t } = useTranslation();
  const { email } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  // Opened without an email (reload, stale link): start over from the email form.
  if (typeof email !== 'string' || !EMAIL_RE.test(email)) {
    return <Redirect href="/sign-in" />;
  }

  async function submit() {
    const token = code.replace(/\D/g, '');
    if (token.length < 6) {
      setError(t('auth.invalidCode'));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      // On success the session changes and the root layout navigates on its own.
      await verifyEmailCode(email, token);
    } catch (e) {
      setError(errorMessage(e));
      setLoading(false);
    }
  }

  async function resend() {
    setError(null);
    try {
      await sendEmailCode(email);
      setSecondsLeft(RESEND_SECONDS);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormScreen
      title={t('auth.verifyTitle')}
      subtitle={t('auth.verifySubtitle', { email })}
      footer={
        <>
          <Button title={t('auth.verify')} onPress={submit} loading={loading} />
          <Button
            variant="plain"
            title={secondsLeft > 0 ? t('auth.resendIn', { seconds: secondsLeft }) : t('auth.resend')}
            disabled={secondsLeft > 0}
            onPress={resend}
          />
          <Button variant="plain" title={t('auth.changeEmail')} onPress={backToEmail} />
        </>
      }>
      <TextField
        label={t('auth.codeLabel')}
        value={code}
        onChangeText={setCode}
        error={error}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={10}
        onSubmitEditing={submit}
        autoFocus
        style={{ fontSize: 24, letterSpacing: 6 }}
      />
    </FormScreen>
  );
}
