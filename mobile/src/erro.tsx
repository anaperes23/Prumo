// Se uma tela der erro, mostra a mensagem e um botão para tentar de novo, em vez de fechar o app.
import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { Component } from 'react';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './texto';

import { cor } from './theme';

interface Props {
  readonly children: ReactNode;
  readonly onReset: () => void;
}

interface Estado {
  readonly erro: Error | null;
}

class Barreira extends Component<Props, Estado> {
  override state: Estado = { erro: null };

  static getDerivedStateFromError(erro: unknown): Estado {
    return { erro: erro instanceof Error ? erro : new Error(String(erro)) };
  }

  override render(): ReactNode {
    const { erro } = this.state;
    if (erro === null) {
      return this.props.children;
    }
    return (
      <View style={{ gap: 12, padding: 16, borderRadius: 20, backgroundColor: 'rgba(255,92,57,0.12)' }}>
        <Text style={{ color: cor.branco, fontSize: 16, fontWeight: '600' }}>Não deu para abrir esta tela</Text>
        <Text selectable style={{ color: cor.claro, fontSize: 13 }}>
          {erro.message}
        </Text>
        <Pressable
          onPress={() => {
            this.props.onReset();
            this.setState({ erro: null });
          }}
        >
          <Text style={{ color: cor.lima, fontWeight: '600' }}>Tentar de novo</Text>
        </Pressable>
      </View>
    );
  }
}

export function ProtegeErro({ children }: Readonly<{ children: ReactNode }>): React.JSX.Element {
  return <QueryErrorResetBoundary>{({ reset }) => <Barreira onReset={reset}>{children}</Barreira>}</QueryErrorResetBoundary>;
}
