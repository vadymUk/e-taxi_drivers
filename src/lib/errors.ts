import i18n from '@/i18n';
import uk from '@/i18n/locales/uk';

type ErrorCode = keyof typeof uk.errors;

function isErrorCode(value: string): value is ErrorCode {
  return value in uk.errors;
}

/** Supabase Auth `error.code` values -> our locale keys. */
const AUTH_ERROR_CODES: Record<string, ErrorCode> = {
  email_address_not_authorized: 'email_not_authorized',
  email_address_invalid: 'email_invalid',
  validation_failed: 'email_invalid',
  over_email_send_rate_limit: 'email_rate_limit',
  over_request_rate_limit: 'too_many_requests',
  otp_expired: 'otp_invalid',
};

function readField(error: unknown, field: 'message' | 'code'): string {
  return typeof error === 'object' && error !== null && field in error
    ? String((error as Record<string, unknown>)[field] ?? '')
    : '';
}

/**
 * Turns a Supabase / network error into a translated message. The RPC
 * functions raise short codes such as `ride_not_open`, which map to
 * `errors.<code>` in the locale files; Supabase Auth errors carry `code`.
 */
export function errorMessage(error: unknown): string {
  const message = readField(error, 'message');
  const code = AUTH_ERROR_CODES[readField(error, 'code')];

  if (__DEV__ && error) console.warn('[errorMessage]', readField(error, 'code'), message);
  if (isErrorCode(message)) return i18n.t(`errors.${message}`);
  if (code) return i18n.t(`errors.${code}`);
  if (/error sending .*email/i.test(message)) return i18n.t('errors.email_send_failed');
  if (/network request failed|failed to fetch/i.test(message)) return i18n.t('errors.network');
  return i18n.t('errors.unknown');
}
