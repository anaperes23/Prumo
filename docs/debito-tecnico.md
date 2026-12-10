# Débito técnico

Itens deixados para depois por decisão da Ana (10/12/2026).

## Trava de CPF diferente nos bancos conectados

- **Hoje:** desligada. A sincronização não confere o CPF do titular do banco com o CPF do cadastro, então `pluggy_items.identity_match` fica vazio e todo banco conta nos totais e no compartilhamento.
- **Como religar:** definir `PRUMO_CHECK_BANK_CPF=true` no `.env`. A próxima sincronização de cada banco chama `/identity` da Pluggy e grava `match`, `mismatch` ou `unavailable`.
- **O que já está pronto para quando religar:** a tela Contas mostra o banco bloqueado ("fora dos totais"), `refresh_spend_daily` e `can_read` no banco já ignoram itens `mismatch`, e a tela Sincronizando mostra a linha "Titularidade conferida".
- **Pendências:** decidir o que fazer com bancos já conectados ao religar (rodar uma sincronização de todos) e testar com um banco real, porque o banco de teste da Pluggy usa um CPF fictício.

## WhatsApp com a Julia e o Nick

- **Hoje:** o cadastro guarda o celular (só validado no formato) e o aceite de conversar pelo WhatsApp (`consents` tipo `whatsapp` e `whatsapp_links.opt_in_at`). Nenhuma mensagem é enviada e não existe código de verificação por SMS ou WhatsApp.
- **A fazer:** escolher o provedor (WhatsApp Business API), verificar o número com código, receber e responder mensagens (`agent_messages`, `whatsapp_links.wa_id` e `last_inbound_at`), ligar a caixa "Pergunte à Julia" do Início à conversa e marcar o número como verificado em `profiles.phone_verified_at`.
