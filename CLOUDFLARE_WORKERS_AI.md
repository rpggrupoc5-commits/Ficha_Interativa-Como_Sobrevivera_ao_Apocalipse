# Configurar geração de imagens com Cloudflare Workers AI

O endpoint `api/gerar-imagem.js` chama o modelo `@cf/black-forest-labs/flux-1-schnell` no servidor Vercel. A chave da Cloudflare não é enviada ao navegador. Jogadores e Mestre precisam entrar em uma conta para solicitar imagens.

## 1. Criar um token Cloudflare

No painel Cloudflare, crie um API Token com permissão **Workers AI Read** para a conta que contém Workers AI. Não use a Global API Key. A API oficial aceita essa permissão para executar modelos: [Executar um modelo Workers AI](https://developers.cloudflare.com/api/ai/methods/run-model/).

Copie também o **Account ID** da conta Cloudflare.

## 2. Cadastrar os segredos na Vercel

No projeto do site, abra **Settings → Environment Variables** e adicione:

- `CLOUDFLARE_ACCOUNT_ID` — Account ID da conta.
- `CLOUDFLARE_API_TOKEN` — o token criado acima.

Marque os ambientes onde o site será usado e faça um novo deploy. Não coloque o token em `index.html`, `script.js`, no GitHub ou em mensagens.

## Limites

Workers AI tem uma alocação gratuita atual de 10.000 Neurons por dia; modelos e consumo variam, e pedidos podem falhar quando a cota acaba ou há falta temporária de capacidade. Confira os valores atuais em [preços e cota da Cloudflare](https://developers.cloudflare.com/workers-ai/platform/pricing/) e a ficha do [FLUX.1 Schnell](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/).
