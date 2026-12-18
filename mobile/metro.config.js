// O app usa as regras e leituras do site (../src) sem copiar: "@/..." aponta para lá.
// Só o cliente do Supabase e a visão escolhida têm versão própria do celular.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const raiz = path.resolve(__dirname, '..');
const config = getDefaultConfig(__dirname);

const TROCAS = {
  '@/integrations/supabase/client': path.resolve(__dirname, 'src/supabase.ts'),
  '@/lib/data/scope-store': path.resolve(__dirname, 'src/scope-store.ts'),
};

config.watchFolders = [path.join(raiz, 'src')];
const pastaSite = path.join(raiz, 'src') + path.sep;
const origemMobile = path.join(__dirname, 'index.js');

const resolverPadrao = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, nome, plataforma) => {
  const troca = TROCAS[nome];
  if (troca !== undefined) {
    return { type: 'sourceFile', filePath: troca };
  }
  const resolver = resolverPadrao ?? context.resolveRequest;
  if (nome.startsWith('@/')) {
    return resolver(context, path.join(raiz, 'src', nome.slice(2)), plataforma);
  }
  // Pacotes pedidos pelos arquivos do site saem de mobile/node_modules, para não ter dois Reacts.
  const bare = !nome.startsWith('.') && !path.isAbsolute(nome);
  if (bare && context.originModulePath.startsWith(pastaSite)) {
    return resolver({ ...context, originModulePath: origemMobile }, nome, plataforma);
  }
  return resolver(context, nome, plataforma);
};

module.exports = config;
