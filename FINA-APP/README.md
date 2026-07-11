# Fina — Suas Finanças 💗

Aplicativo web (PWA) de assistente financeira pessoal, em português (pt-BR), otimizado para celular e instalável na tela inicial (Android e iOS).

## Estrutura do projeto

```
FINA-APP/
├── index.html          # Estrutura do app (telas, modais, componentes)
├── manifest.json       # Manifesto PWA (nome, cores, ícones, orientação)
├── sw.js               # Service Worker (cache offline do app)
├── css/
│   └── style.css       # Todos os estilos e design tokens do app
├── js/
│   ├── font-loader.js  # Pré-carregamento das fontes Montserrat
│   ├── app.js          # Ícones SVG inline e lógica principal do app
│   └── main.js         # Registro do Service Worker, gestos mobile e funções auxiliares
├── fonts/
│   ├── montserrat-400.otf
│   ├── montserrat-600.otf
│   ├── montserrat-700.otf
│   ├── montserrat-800.otf
│   └── montserrat-900.otf
├── icons/
│   └── app-icon.jpg    # Ícone do app (favicon, apple-touch-icon, manifest)
└── assets/
    ├── logo.png            # Logo da tela de login
    ├── logo-loading.png    # Logo da tela de carregamento
    └── avatar-fina.jpg     # Avatar da Fina (chat e termos)
```

## Como rodar

O app precisa ser servido por HTTP (o Service Worker e o manifest não funcionam abrindo o arquivo direto). Qualquer servidor estático serve:

```bash
# Python
python3 -m http.server 8080

# ou Node
npx serve .
```

Depois abra `http://localhost:8080` no navegador.

## Publicação

Basta hospedar a pasta inteira em qualquer hospedagem estática (Netlify, Vercel, GitHub Pages, Cloudflare Pages, etc.). Nenhum build é necessário.

## PWA

- **Instalável**: manifest.json com `display: standalone`, ícones e cores do tema (#E13282).
- **Offline**: `sw.js` pré-cacheia todos os arquivos do app na instalação e responde do cache primeiro.
- **iOS**: meta tags `apple-mobile-web-app-*` e `apple-touch-icon` configuradas.
