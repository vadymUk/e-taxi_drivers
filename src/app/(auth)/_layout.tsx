import { Stack } from 'expo-router';

// Signing in always starts at the email screen; the code screen sits on top
// of it, so "back" from the code screen always lands on the email form.
export const unstable_settings = {
  anchor: 'sign-in',
};

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="verify" />
    </Stack>
  );
}
