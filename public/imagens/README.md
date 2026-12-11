# Banco de imagens do Prumo

Imagens fixas do app (ilustrações, avatares dos agentes, fundos). Tudo aqui é público
e vai junto com o app: nunca coloque aqui fotos ou documentos pessoais.

| Pasta | Para quê | Nome esperado |
| --- | --- | --- |
| `agentes/` | Avatar da Julia e do Nick | `julia.png`, `nick.png` (quadradas, 512×512) |
| `onboarding/` | Ilustrações das telas de cadastro | `boas-vindas.png`, `banco.png`… |
| `telas/` | Ilustrações de outras telas (estados vazios, banners) | nome da tela, ex.: `investimentos-vazio.png` |

Formatos: PNG ou WebP (com fundo transparente quando for ilustração), até ~300 KB cada.
No código, use o caminho a partir de `/imagens/`, pelo mapa em `src/lib/images.ts`.
