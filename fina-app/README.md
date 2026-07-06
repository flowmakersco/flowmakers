# Fina — Suas Finanças (PWA)

Assistente financeira pessoal: gastos, entradas, metas, dívidas, parcelas e cartões.
App 100% offline — os dados ficam no `localStorage` do próprio celular.

## Estrutura da pasta

```
fina-app/
├── index.html              → estrutura do app (telas e modais)
├── manifest.webmanifest    → manifest PWA (nome, cores, ícones de instalação)
├── sw.js                   → service worker (cache offline)
├── css/
│   └── styles.css          → todo o estilo do app
├── js/
│   └── app.js              → toda a lógica do app
└── assets/
    ├── fonts/              → Montserrat (pesos 400–900)
    ├── icons/              → ícones do app (instalação iOS/Android + favicon)
    └── img/                → logo, logo da tela de carregamento e avatar da Fina
```

## Como publicar

O PWA precisa ser servido por **HTTPS** (obrigatório para o service worker e
para instalação). Basta subir a pasta inteira em qualquer hospedagem estática:

- **Netlify / Vercel / Cloudflare Pages**: arraste a pasta `fina-app` no painel.
- **GitHub Pages**: publique a pasta e acesse a URL gerada.

Para testar localmente: `python3 -m http.server 8000` dentro da pasta e abra
`http://localhost:8000` (em localhost o service worker também funciona).

> Abrir o `index.html` direto como arquivo (`file://`) funciona para ver as telas,
> mas sem service worker e sem instalação — isso é limitação do navegador, não bug.

## Instalação no iPhone (iOS)

1. Abra a URL do app no **Safari**;
2. Toque em **Compartilhar** (quadrado com seta);
3. **Adicionar à Tela de Início**;
4. O app abre em tela cheia, com ícone próprio e funciona offline.

## Como atualizar o app depois de publicado

Ao alterar qualquer arquivo, **incremente a versão do cache** em `sw.js`
(`const CACHE_VERSION = 'fina-v1'` → `'fina-v2'`). Sem isso, quem já instalou
continua vendo a versão antiga em cache.

## Principais correções desta revisão

- **Service worker real** (`sw.js`): a versão anterior registrava o SW a partir de
  um `blob:` URL, que o navegador rejeita — o app não tinha cache offline nenhum.
  Agora todo o app shell é pré-cacheado e o app abre offline após a 1ª visita.
- **Manifest real com ícones**: o manifest era um data-URI sem o campo `icons`
  (Android não oferecia instalação; iOS ignorava). O `apple-touch-icon` em base64
  também é ignorado pelo Safari — agora são arquivos PNG reais (180/192/512 + maskable).
- **Peso do app: 2,5 MB → ~1,4 MB**: fontes e imagens saíram do base64 para arquivos
  (carregam em paralelo e são cacheados); ícone de 2000×2000 duplicado 5× virou
  PNGs otimizados; imagens de exibição redimensionadas.
- **Bugs corrigidos**:
  - Metas criadas apareciam como “undefined” na tela inicial;
  - Alertas de vencimento ignoravam parcelas criadas pelo modal (só viam as do chat);
  - “Sair da conta” não deslogava de verdade (recarregar entrava direto);
  - Chat: “R$ 1.500” era registrado como R$ 1,50 (separador de milhar);
  - Chat: descrição cortava letras de palavras (“vestido” → “vesti”);
  - Toast de limite mensal disparava em toda navegação (agora 1×/dia por categoria);
  - Duplo-toque rápido em botões era engolido pelo bloqueio de zoom do iOS;
  - Texto com `<`, `>` ou `&` em descrições/nomes quebrava o layout das listas e
    do chat (agora tudo é escapado antes de renderizar);
  - Divisão por zero no valor da parcela de dívidas totalmente pagas;
  - Importar backup usava `window.confirm` (bloqueado em alguns contextos) — agora
    usa o diálogo próprio do app e reaplica o tema importado;
  - Botão de enviar do chat podia travar desabilitado se algo falhasse no meio;
  - Inputs de login/período/limite com fonte < 16px causavam zoom automático no iOS.
