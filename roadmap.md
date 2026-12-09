# Roadmap — Prumo

## Arquivos grandes
- [x] Aceitar faturas e extratos acima de 1 GB com envio em partes e acesso privado (até 2 GB; leitura parcial sinalizada)

## Remodelação pelo protótipo (dez/2026)
- [x] Cinco abas (Início, Poupar, Raio-X, Futuro, Perfil) e telas novas: chegada, cortes, assinaturas, categoria, seus dias, metas, peça ao assistente, prévia do WhatsApp, troca de empréstimo, perfil e privacidade
- [x] Funções antigas fora do protótipo apagadas do app e do painel
- [ ] Apagar os registros antigos dessas funções da base: depende de publicar a versão nova e de a Ana liberar a permissão "Execute backward incompatible database migrations"
- [ ] Textos de Política de privacidade e Termos de uso foram escritos por mim: precisam da revisão da Ana
- [ ] Troca de empréstimo usa bancos e taxas fictícios; ofertas reais dependem de parceiros

## Painel de gestão (projeto separado)
- [x] Registro de acessos e ligação protegida no Prumo (resumo, usuários, desativar, excluir)
- [x] Chave de liga/desliga para cada funcionalidade, controlada pelo painel
- [ ] Ana cria o projeto "Prumo Gestão" colando o texto pronto (ou, se já criou, a parte nova "Funcionalidades") e a mesma chave PRUMO_PANEL_TOKEN; publicar o Prumo para a ligação valer no endereço publicado

## Em aberto (depende da Ana)
- [ ] Envio pelo WhatsApp (mensagens, alertas, resumo semanal) — precisa de uma conta de envio (Twilio ou WhatsApp Business)
- [x] Envio de fatura em PDF real testado, inclusive com bytes vazios antes do cabeçalho; foto ainda não testada com arquivo real
- [x] Conexão com bancos pela Pluggy: botão na primeira entrada e em "Adicionar banco", contas e cartões entram na conta, desconectar no Perfil, sem bancos de teste
- [ ] Ana configura no portal da Pluggy o endereço de avisos (/api/public/pluggy/webhook no endereço publicado) e publica o Prumo
- [ ] Conectar um banco de verdade pela janela da Pluggy ainda não foi testado de ponta a ponta (a Pluggy bloqueia o navegador de teste)
- [ ] Política de privacidade e textos "nunca pedimos a senha do seu banco" precisam citar a Pluggy: revisão da Ana
- [x] Aviso automático do Prumo ao Prumo Gestão quando um banco entra ou sai de uma conta, com histórico guardado no Prumo e aviso de teste
- [ ] Ana cola no Prumo Gestão o texto do item "Consulta Open Finance" (prumo-gestao-consulta-open-finance.md), publica o painel e publica o Prumo; até lá os avisos ficam no histórico como "não chegou"
- [ ] Cotações reais para os investimentos — hoje são valores de demonstração

## Depois da validação (P2)
- [ ] Proteção de Decisão em Volatilidade
- [ ] Simulador de Investimentos
- [ ] Metas Compartilhadas e Engajamento
