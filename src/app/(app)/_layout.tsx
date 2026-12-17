import { Stack } from 'expo-router';

// The tabs are always the base of this stack, so screens opened directly
// (deep link, reload) still have a screen to go back to.
export const unstable_settings = {
  anchor: '(tabs)',
};

export default function AppLayout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="profile-edit" options={{ presentation: 'modal', headerShown: false }} />
    </Stack>
  );
}
