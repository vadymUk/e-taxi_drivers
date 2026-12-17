/**
 * A person's name as shown to the other side. A deleted account keeps an
 * empty profile (see the safety_gdpr migration), shown as "Deleted user".
 * Takes `t` so components re-render it when the language changes.
 */
export function personName(t: (key: 'common.deletedUser') => string, fullName: string | null | undefined): string {
  return fullName?.trim() || t('common.deletedUser');
}
