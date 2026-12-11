# Banco de imagens do Prumo

Imagens fixas do app (ilustrações, avatares dos agentes, fundos). Tudo aqui é público
e vai junto com o app: nunca coloque aqui fotos ou documentos pessoais.

| Pasta | Para quê | Nome esperado |
| --- | --- | --- |
| `agentes/julia/` e `agentes/nick/` | Uma pasta por agente: avatar e outras imagens dele | `avatar.png` (quadrada, 512×512); outras com nomes livres, ex.: `acenando.png` |
| `onboarding/` | Ilustrações das telas de cadastro | `boas-vindas.png`, `banco.png`… |
| `bancos/` | Logo de cada banco, no círculo do banco | `<id do banco>.png` (lista abaixo), quadrada 256×256 |
| `telas/` | Ilustrações de outras telas (estados vazios, banners) | nome da tela, ex.: `investimentos-vazio.png` |

Formatos: PNG ou WebP (com fundo transparente quando for ilustração), até ~300 KB cada.
No código, use o caminho a partir de `/imagens/`, pelo mapa em `src/lib/images.ts`.

## Logos dos bancos (`bancos/`)

O nome do arquivo é o id do banco em `src/lib/core/banks.ts`. Sem o arquivo, o app mostra a sigla na cor do banco.

- `nubank.png` — Nubank
- `itau.png` — Itaú
- `inter.png` — Inter
- `bradesco.png` — Bradesco
- `bb.png` — Banco do Brasil
- `santander.png` — Santander
- `caixa.png` — Caixa
- `c6.png` — C6 Bank
- `btg.png` — BTG Pactual
- `xp.png` — XP
- `original.png` — Banco Original
- `picpay.png` — PicPay
- `mercadopago.png` — Mercado Pago
- `pagbank.png` — PagBank
- `stone.png` — Stone
- `sicoob.png` — Sicoob
- `sicredi.png` — Sicredi
- `banrisul.png` — Banrisul
- `safra.png` — Safra
- `neon.png` — Neon
- `will.png` — Will Bank
- `agibank.png` — Agibank
- `pan.png` — Banco Pan
- `bv.png` — Banco BV
- `bmg.png` — Banco BMG
- `digio.png` — Digio
- `daycoval.png` — Daycoval
- `mercantil.png` — Mercantil
- `cora.png` — Cora
- `rico.png` — Rico
- `modal.png` — Modal
- `ailos.png` — Ailos
- `magalu.png` — Magalu
