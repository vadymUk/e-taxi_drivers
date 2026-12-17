// Hermes on Android ships without Intl.PluralRules. i18next then falls back to "1 → one, else → other",
// which picks the wrong Ukrainian form ("2 нової пропозиції" instead of "2 нові пропозиції").
// This installs a minimal cardinal-only replacement for the app's languages (uk, en) when it is missing.

type Category = 'one' | 'few' | 'many' | 'other';

const CATEGORIES: Record<'uk' | 'en', Category[]> = {
  uk: ['one', 'few', 'many', 'other'],
  en: ['one', 'other'],
};

// CLDR cardinal rules.
function selectUk(n: number): Category {
  if (!Number.isInteger(n)) return 'other';
  const abs = Math.abs(n);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return 'one';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
  return 'many';
}

function selectEn(n: number): Category {
  return n === 1 ? 'one' : 'other';
}

class PluralRulesPolyfill {
  private readonly language: 'uk' | 'en';
  private readonly ordinal: boolean;

  constructor(locales?: string | string[], options?: { type?: 'cardinal' | 'ordinal' }) {
    const tag = (Array.isArray(locales) ? locales[0] : locales) ?? 'en';
    this.language = tag.toLowerCase().startsWith('uk') ? 'uk' : 'en';
    // The app uses no ordinals: every number gets one form.
    this.ordinal = options?.type === 'ordinal';
  }

  select(n: number): Category {
    if (this.ordinal) return 'other';
    return this.language === 'uk' ? selectUk(n) : selectEn(n);
  }

  resolvedOptions() {
    return {
      locale: this.language,
      type: this.ordinal ? 'ordinal' : 'cardinal',
      pluralCategories: this.ordinal ? ['other'] : [...CATEGORIES[this.language]],
    };
  }

  static supportedLocalesOf(locales?: string | string[]) {
    const list = Array.isArray(locales) ? locales : locales ? [locales] : [];
    return list.filter((tag) => /^(uk|en)\b/i.test(tag));
  }
}

function nativeRulesWork(): boolean {
  try {
    return new Intl.PluralRules('uk').select(2) === 'few';
  } catch {
    return false;
  }
}

if (typeof Intl !== 'undefined' && !nativeRulesWork()) {
  (Intl as { PluralRules: unknown }).PluralRules = PluralRulesPolyfill;
}
