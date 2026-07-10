# Fina — Suas Finanças 💗

Aplicativo web (PWA) de finanças pessoais. Funciona offline, pode ser instalado na tela inicial do celular (Android e iOS) e guarda os dados localmente no aparelho.

## Estrutura de pastas

```
FINA-APP/
├── assets/            # Imagens usadas dentro do app (logos)
│   ├── logo-login.png     # Logo da tela de login
│   ├── logo-avatar.png    # Avatar/ícone circular (modal de termos)
│   └── logo-loading.png   # Logo da tela de carregamento
├── css/
│   └── style.css      # Todos os estilos do app (design tokens, temas, telas)
├── fonts/
│   ├── montserrat-400.otf
│   ├── montserrat-600.otf
│   ├── montserrat-700.otf
│   ├── montserrat-800.otf
│   └── montserrat-900.otf
├── icons/
│   └── icon.png       # Ícone do app (favicon, apple-touch-icon, tile)
├── js/
│   ├── fontloader.js  # Pré-carregamento das fontes Montserrat
│   ├── app.js         # Toda a lógica do aplicativo (telas, dados, chat, ícones SVG)
│   └── pwa.js         # Registro do Service Worker + ajustes mobile (zoom, long-press)
├── index.html         # Estrutura HTML de todas as telas e modais
├── manifest.json      # Manifesto PWA (nome, cores, orientação)
├── sw.js              # Service Worker (cache offline)
├── AUDIT_SUMMARY.txt  # Resumo técnico do pacote
└── README.md          # Este arquivo
```

## Como rodar

O app é 100% estático — não precisa de backend nem build.

**Opção 1 — servidor local (recomendado):**

```bash
# dentro da pasta FINA-APP
python3 -m http.server 8080
# depois abra http://localhost:8080 no navegador
```

**Opção 2 — hospedagem estática:** envie a pasta inteira para Netlify, Vercel, GitHub Pages ou qualquer hospedagem de arquivos estáticos. O Service Worker (`sw.js`) e a instalação como PWA só funcionam via HTTPS (ou localhost).

**Opção 3 — abrir o `index.html` direto:** também funciona (o registro do Service Worker tem um fallback via Blob para uso local), mas alguns recursos de PWA ficam limitados em `file://`.

## Login padrão

- **E-mail:** `usuario@fina.app`
- **Senha:** `Fina2026*`

(Definidos em `js/pwa.js` — constantes `DEFAULT_EMAIL` e `DEFAULT_SENHA`. A verificação de assinatura via Hotmart/Apps Script fica desativada enquanto `ASSINATURA_API_URL` estiver vazia.)

## Dados

Todos os dados do usuário (transações, metas, configurações) ficam salvos no `localStorage` do navegador — nada é enviado para servidores externos.
