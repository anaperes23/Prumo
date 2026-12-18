import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ProvedorConectar } from '../src/conectar';
import { ProvedorSessao } from '../src/sessao';
import { cor } from '../src/theme';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } });

export { ErrorBoundary } from 'expo-router';

export default function Raiz(): React.JSX.Element | null {
  const [fontesProntas] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  if (!fontesProntas) {
    return null;
  }
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ProvedorSessao>
          <ProvedorConectar>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.tinta } }}>
            {/* Logada, o gesto de voltar não leva de volta à boas-vindas nem ao login. */}
            <Stack.Screen name="(tabs)" options={{ gestureEnabled: false, animation: 'fade' }} />
            <Stack.Screen name="boas-vindas" options={{ gestureEnabled: false, animation: 'fade' }} />
          </Stack>
          </ProvedorConectar>
        </ProvedorSessao>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
