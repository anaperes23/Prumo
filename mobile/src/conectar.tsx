// Conectar ou reconectar um banco no app: pede o token ao servidor, abre o Pluggy Connect
// (componente oficial para React Native) numa tela cheia e registra o banco quando ele volta.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { createContext, useContext, useState } from 'react';
import { ActivityIndicator, Modal, View } from 'react-native';
import { PluggyConnect } from 'react-native-pluggy-connect';
import { SafeAreaView } from 'react-native-safe-area-context';

import { acao } from './api';
import { Text } from './texto';
import { cor } from './theme';

// Sandbox ligado até o go-live, como no site.
const SANDBOX = true;

interface Conexao {
  readonly abrir: (itemId: string | null) => void;
  readonly ocupado: boolean;
  readonly problema: string;
}

const Contexto = createContext<Conexao>({ abrir: () => undefined, ocupado: false, problema: '' });

export function useConectar(): Conexao {
  return useContext(Contexto);
}

function traduzir(mensagem: string): string {
  if (mensagem.includes('ITEM_USER_ALREADY_EXISTS') || mensagem.includes('same credentials')) {
    return 'Esse banco já tem uma conexão. Desconecte a antiga e tente de novo.';
  }
  return mensagem === '' ? 'A conexão não terminou. Tente de novo.' : `A conexão não terminou: ${mensagem}`;
}

export function ProvedorConectar({ children }: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [atualizar, setAtualizar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [terminando, setTerminando] = useState(false);
  const [problema, setProblema] = useState('');

  async function abrir(itemId: string | null): Promise<void> {
    setOcupado(true);
    setProblema('');
    const resposta = await acao<{ token: string | null; problem: string | null }>('banco-token', itemId === null ? {} : { itemId }).catch(() => null);
    if (resposta === null || resposta.token === null) {
      setProblema(resposta?.problem ?? 'Não deu para abrir a conexão. Tente de novo.');
      setOcupado(false);
      return;
    }
    setAtualizar(itemId);
    setToken(resposta.token);
  }

  function fechar(): void {
    setToken(null);
    setOcupado(false);
  }

  async function concluir(itemId: string): Promise<void> {
    setTerminando(true);
    fechar();
    const resposta = await acao<{ status: string }>('banco-registrar', { itemId }).catch(() => null);
    await queryClient.invalidateQueries();
    setTerminando(false);
    if (resposta?.status === 'refused') {
      setProblema('Esse banco não pôde ser ligado à sua conta.');
      return;
    }
    router.push({ pathname: '/sincronizando', params: { item: itemId } });
  }

  return (
    <Contexto.Provider value={{ abrir: (id) => void abrir(id), ocupado, problema }}>
      {children}
      <Modal visible={token !== null} animationType="slide" presentationStyle="fullScreen" onRequestClose={fechar}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#ffffff' }}>
          {token === null ? null : (
            <PluggyConnect
              connectToken={token}
              includeSandbox={SANDBOX}
              language="pt"
              {...(atualizar === null ? {} : { updateItem: atualizar })}
              onSuccess={(dados) => void concluir(dados.item.id)}
              onError={(erro) => setProblema(traduzir(erro.message))}
              onClose={fechar}
            />
          )}
        </SafeAreaView>
      </Modal>
      <Modal visible={terminando} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: 'rgba(20,18,58,0.85)', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <ActivityIndicator color={cor.lima} size="large" />
          <Text style={{ color: cor.branco, fontSize: 15 }}>Ligando o banco à sua conta…</Text>
        </View>
      </Modal>
    </Contexto.Provider>
  );
}
