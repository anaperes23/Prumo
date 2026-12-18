import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ProvedorSessao } from '../src/sessao';
import { cor } from '../src/theme';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } });

export { ErrorBoundary } from 'expo-router';

export default function Raiz(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ProvedorSessao>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.tinta } }} />
        </ProvedorSessao>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
