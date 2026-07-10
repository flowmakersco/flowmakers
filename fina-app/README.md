# Fina — Suas Finanças 💗

Assistente financeira pessoal (PWA) — funciona offline e pode ser instalada na tela inicial do celular.

## Estrutura do projeto

```
FINA-APP/
├── assets/          Imagens do app (logo da tela de login etc.)
├── css/
│   └── styles.css   Todo o estilo do aplicativo
├── fonts/           Fonte Montserrat (pesos 400, 600, 700, 800, 900)
├── icons/           Ícones do PWA (favicon, ícone 192px, 512px, Apple touch)
├── js/
│   ├── fonts.js     Pré-carregamento das fontes
│   ├── app.js       Estado, dados e lógica principal do app
│   └── main.js      Login, navegação, PWA e interações
├── index.html       Página principal
├── manifest.json    Manifesto do PWA (nome, cores, ícones)
└── sw.js            Service Worker (cache offline)
```

## Como rodar

O app precisa ser servido por HTTP (o Service Worker não funciona abrindo o arquivo direto).

**Opção 1 — Python:**
```bash
python3 -m http.server 8000
```
Depois abra http://localhost:8000

**Opção 2 — Node:**
```bash
npx serve .
```

**Opção 3 — Hospedagem:** envie a pasta inteira para Netlify, Vercel, GitHub Pages ou qualquer hospedagem estática.

## Acesso

- A senha padrão de acesso é exibida na própria tela de login em caso de erro.
- Os dados ficam salvos localmente no navegador (localStorage) — nada é enviado para servidores externos.

## Instalação como app (PWA)

1. Abra o endereço no Chrome (Android) ou Safari (iPhone).
2. Toque em "Adicionar à tela inicial".
3. O app abre em tela cheia, como um aplicativo nativo.
