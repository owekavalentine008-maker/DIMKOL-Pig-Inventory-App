import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { SessionProvider } from '../lib/SessionContext';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  return (
    <SessionProvider>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F6F7F2' }} edges={['top']}>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F6F7F2' } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="account" options={{ presentation: 'modal' }} />
            <Stack.Screen name="team" options={{ presentation: 'modal' }} />
            <Stack.Screen name="setup" />
            <Stack.Screen name="pig/new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="pig/[id]" options={{ presentation: 'modal' }} />
            <Stack.Screen name="health/new" options={{ presentation: 'modal' }} />
          </Stack>
        </SafeAreaView>
      </SafeAreaProvider>
    </SessionProvider>
  );
}
