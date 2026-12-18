// Depois de conectar um banco: mostra o que já chegou (contas, cartões, transações,
// investimentos) e a conferência do CPF, perguntando ao servidor a cada 4 segundos.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { supabase } from '@/integrations/supabase/client';
import { bankFromText, isAggregator } from '../../src/lib/core/banks';
import type { Product, ProductProgress } from '../../src/lib/core/items';
import { productProgress } from '../../src/lib/core/items';
import { acao } from '../src/api';
import { useConectar } from '../src/conectar';
import { FundoDoTopo } from '../src/topo';
import { Text } from '../src/texto';
import { cor } from '../src/theme';
import { Botao, BotaoVidro, LogoBanco, Vidro } from '../src/ui';

const PRODUTOS = [
  { chave: 'accounts', nome: 'Contas e saldos' },
  { chave: 'creditCards', nome: 'Cartões e faturas' },
  { chave: 'transactions', nome: 'Transações' },
  { chave: 'investments', nome: 'Investimentos' },
] as const;

const NOME_DO_PROGRESSO: Readonly<Record<ProductProgress, string>> = {
  fila: 'Na fila',
  sincronizando: 'Sincronizando',
  pronto: 'Pronto',
  erro: 'Com aviso',
};

export default function Sincronizando(): React.JSX.Element {
  const { item } = useLocalSearchParams<{ item?: string }>();
  const itemId = typeof item === 'string' ? item : '';
  const queryClient = useQueryClient();
  const conectar = useConectar();
  const [saindo, setSaindo] = useState(false);

  const dados = useQuery({
    queryKey: ['sync-item', itemId],
    queryFn: async () => {
      const registro = await acao<{ status: string }>('banco-registrar', { itemId }).catch(() => null);
      if (registro?.status === 'synced') {
        await queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'sync-item' });
      }
      const { data: linha } = await supabase.from('pluggy_items').select('*').eq('id', itemId).maybeSingle();
      const { data: contas } = await supabase.from('accounts').select('type, name').eq('item_id', itemId);
      return { linha, contas: contas ?? [] };
    },
    refetchInterval: (q) => (q.state.data?.linha?.status === 'UPDATED' ? false : 4000),
  });

  const linha = dados.data?.linha ?? null;
  const contas = dados.data?.contas ?? [];
  const nomesDosBancos = Array.from(
    new Set(contas.filter((c) => c.type === 'BANK').map((c) => bankFromText(c.name)?.name ?? c.name ?? '')),
  ).filter((n) => n !== '');
  const nome =
    nomesDosBancos.length > 0
      ? nomesDosBancos.join(' e ')
      : isAggregator(linha?.connector_name ?? null)
        ? 'Seu banco'
        : (linha?.connector_name ?? 'Banco');
  const bancos = contas.filter((c) => c.type === 'BANK').length;
  const cartoes = contas.filter((c) => c.type === 'CREDIT').length;

  function detalhe(chave: Product): string {
    const progresso = productProgress(linha?.status_detail ?? null, chave, linha?.status ?? 'UPDATING');
    if (progresso === 'pronto' && chave === 'accounts') {
      return `${String(bancos)} ${bancos === 1 ? 'conta' : 'contas'}`;
    }
    if (progresso === 'pronto' && chave === 'creditCards') {
      return `${String(cartoes)} ${cartoes === 1 ? 'cartão' : 'cartões'}`;
    }
    return NOME_DO_PROGRESSO[progresso];
  }

  async function irParaOInicio(): Promise<void> {
    setSaindo(true);
    await acao('cadastro-concluir').catch(() => null);
    await queryClient.invalidateQueries();
    router.dismissAll();
    router.replace('/inicio');
  }

  const identidade = linha?.identity_match === 'match' ? 'CPF confere' : linha?.identity_match === 'mismatch' ? 'CPF diferente do seu' : 'Conferindo';
  const estadoIdentidade: ProductProgress =
    linha?.identity_match === 'mismatch' ? 'erro' : linha?.identity_match === 'match' ? 'pronto' : 'sincronizando';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cor.tinta }}>
      <FundoDoTopo />
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 40, gap: 20, flexGrow: 1 }}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <LogoBanco bank={bankFromText(nomesDosBancos[0] ?? nome)} name={nome} />
          <Text style={{ color: cor.branco, fontSize: 26, fontWeight: '600', fontFamily: 'display', textAlign: 'center' }}>{nome} conectado</Text>
          <Text style={{ color: cor.claro, fontSize: 14, textAlign: 'center' }}>
            Estamos trazendo seus dados. Pode seguir para o app, a gente avisa quando terminar.
          </Text>
        </View>
        <Vidro style={{ gap: 12 }}>
          {linha === null || linha.identity_match === null ? null : <Linha nome="Titularidade conferida" valor={identidade} estado={estadoIdentidade} />}
          {PRODUTOS.map((p) => (
            <Linha key={p.chave} nome={p.nome} valor={detalhe(p.chave)} estado={productProgress(linha?.status_detail ?? null, p.chave, linha?.status ?? 'UPDATING')} />
          ))}
        </Vidro>
        {linha?.identity_match === 'mismatch' ? (
          <Text style={{ color: cor.coral, fontSize: 14 }}>Este banco está em outro CPF. Ele fica fora dos totais e não aparece no compartilhamento.</Text>
        ) : null}
        <Text style={{ color: cor.suave, fontSize: 12 }}>Pelo Open Finance, algumas transações podem levar até 24 h para aparecer.</Text>
        {conectar.problema === '' ? null : <Text style={{ color: cor.coral, fontSize: 13 }}>{conectar.problema}</Text>}
        <View style={{ marginTop: 'auto', gap: 12 }}>
          <Botao titulo={saindo ? 'Abrindo…' : 'Ir para o início'} desativado={saindo} onPress={() => void irParaOInicio()} />
          <View style={{ flexDirection: 'row' }}>
            <BotaoVidro titulo="Conectar outro banco" desativado={conectar.ocupado} onPress={() => conectar.abrir(null)} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Linha({ nome, valor, estado }: Readonly<{ nome: string; valor: string; estado: ProductProgress }>): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 24, alignItems: 'center' }}>
        {estado === 'pronto' ? <Check size={16} color={cor.lima} /> : null}
        {estado === 'erro' ? <X size={16} color={cor.coral} /> : null}
        {estado === 'sincronizando' ? <ActivityIndicator size="small" color={cor.claro} /> : null}
        {estado === 'fila' ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' }} /> : null}
      </View>
      <Text style={{ flex: 1, color: cor.branco, fontSize: 14 }}>{nome}</Text>
      <Text style={{ color: cor.suave, fontSize: 12 }}>{valor}</Text>
    </View>
  );
}
