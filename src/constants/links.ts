// The published privacy policy (Google Docs, "Publish to the web"). The env var
// overrides it; the fallback keeps builds without it pointing at the real page.
export const PRIVACY_POLICY_URL =
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ??
  'https://docs.google.com/document/d/e/2PACX-1vTJXmuTLutrAskXvDdf51IZvIgoGnEJoQqtg5PgEGd0tOOq6gvO-32PElIMOifZl6waI-elvZNUQXgI/pub';
