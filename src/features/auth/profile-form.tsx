import { useQueryClient } from '@tanstack/react-query';
import { SymbolView } from 'expo-symbols';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { FormScreen } from '@/components/ui/form-screen';
import { TextField } from '@/components/ui/text-field';
import { PRIVACY_POLICY_URL } from '@/constants/links';
import { Spacing } from '@/constants/theme';
import { myProfileKey, useAuth } from '@/features/auth/auth-provider';
import { useTheme } from '@/hooks/use-theme';
import { currentLanguage } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

const PHONE_RE = /^\+[1-9]\d{6,14}$/;

export function normalizePhone(input: string): string {
  return input.replace(/[\s\-().]/g, '');
}

type ProfileFormProps = {
  /** Onboarding asks for consent; editing an existing profile does not. */
  mode: 'onboarding' | 'edit';
  title: string;
  onSaved?: () => void;
};

export function ProfileForm({ mode, title, onSaved }: ProfileFormProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { session, profile } = useAuth();

  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [consent, setConsent] = useState(!!profile?.consent_at);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; consent?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const fullName = name.trim();
    const normalizedPhone = normalizePhone(phone);
    const next: typeof errors = {};
    if (!fullName) next.name = t('onboarding.nameRequired');
    if (!PHONE_RE.test(normalizedPhone)) next.phone = t('onboarding.phoneInvalid');
    if (mode === 'onboarding' && !consent) next.consent = t('onboarding.consentRequired');
    setErrors(next);
    if (Object.keys(next).length > 0 || !session) return;

    setSaving(true);
    try {
      const userId = session.user.id;
      const [publicPart, privatePart] = await Promise.all([
        supabase.from('profiles').update({ full_name: fullName }).eq('id', userId),
        supabase
          .from('profile_private')
          .update({
            phone: normalizedPhone,
            locale: currentLanguage(),
            ...(mode === 'onboarding' ? { consent_at: new Date().toISOString() } : {}),
          })
          .eq('id', userId),
      ]);
      if (publicPart.error) throw publicPart.error;
      if (privatePart.error) throw privatePart.error;
      await queryClient.invalidateQueries({ queryKey: myProfileKey(userId) });
      onSaved?.();
    } catch (e) {
      setErrors({ form: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormScreen
      title={title}
      subtitle={mode === 'onboarding' ? t('onboarding.subtitle') : undefined}
      footer={
        <>
          {errors.form ? (
            <ThemedText type="small" themeColor="danger">
              {errors.form}
            </ThemedText>
          ) : null}
          <Button
            title={mode === 'onboarding' ? t('common.continue') : t('common.save')}
            onPress={save}
            loading={saving}
          />
        </>
      }>
      <TextField
        label={t('onboarding.nameLabel')}
        placeholder={t('onboarding.namePlaceholder')}
        value={name}
        onChangeText={setName}
        error={errors.name}
        autoComplete="name"
        textContentType="name"
        maxLength={80}
      />
      <TextField
        label={t('onboarding.phoneLabel')}
        placeholder={t('onboarding.phonePlaceholder')}
        hint={t('onboarding.phoneHint')}
        value={phone}
        onChangeText={setPhone}
        error={errors.phone}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        maxLength={20}
      />

      {mode === 'onboarding' ? (
        <View style={styles.consent}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            onPress={() => setConsent((c) => !c)}
            style={styles.consentRow}>
            <SymbolView
              name={
                consent
                  ? { ios: 'checkmark.square.fill', android: 'check_box', web: 'check_box' }
                  : { ios: 'square', android: 'check_box_outline_blank', web: 'check_box_outline_blank' }
              }
              tintColor={consent ? theme.tint : theme.textSecondary}
              size={26}
            />
            <ThemedText style={styles.consentText}>{t('onboarding.consent')}</ThemedText>
          </Pressable>
          {errors.consent ? (
            <ThemedText type="small" themeColor="danger">
              {errors.consent}
            </ThemedText>
          ) : null}
          <Button
            variant="plain"
            title={t('onboarding.readPolicy')}
            onPress={() => openBrowserAsync(PRIVACY_POLICY_URL)}
          />
        </View>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  consent: {
    gap: Spacing.two,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  consentText: {
    flex: 1,
  },
});
