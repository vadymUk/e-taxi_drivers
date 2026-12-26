/** E.164, the same rule the database checks. */
const PHONE_RE = /^\+[1-9]\d{6,14}$/;

export function normalizePhone(input: string): string {
  return input.replace(/[\s\-().]/g, '');
}

/** Expects a normalized number. */
export function isValidPhone(phone: string): boolean {
  return PHONE_RE.test(phone);
}
