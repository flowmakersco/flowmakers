# Fina — Suas Finanças 💗

Assistente financeira pessoal em formato PWA (Progressive Web App), instalável no celular (Android e iOS) e funcional offline.

## Estrutura do projeto

```
FINA-APP/
├── assets/            # Imagens do app (logo, avatar do chat, ícone dos termos)
├── css/
│   └── styles.css     # Todos os estilos do app
├── fonts/             # Fonte Montserrat (pesos 400, 600, 700, 800, 900)
├── icons/             # Ícones do PWA (favicon, apple-touch-icon, 192px, 512px)
├── js/
│   ├── fonts-preload.js  # Pré-carregamento das fontes
│   ├── icons.js          # Tabela de ícones SVG inline
│   └── app.js            # Lógica principal do aplicativo
├── index.html         # Página principal
├── manifest.json      # Manifesto do PWA (nome, cores, ícones)
├── sw.js              # Service Worker (cache offline)
└── README.md
```

## Como rodar

O app precisa ser servido por HTTP (o Service Worker não registra via `file://`).

**Opção 1 — Python:**
```bash
cd FINA-APP
python3 -m http.server 8080
```
Depois abra `http://localhost:8080` no navegador.

**Opção 2 — Node:**
```bash
npx serve FINA-APP
```

**Opção 3 — Hospedagem:** envie a pasta inteira para Netlify, Vercel, GitHub Pages ou qualquer hospedagem estática.

## Instalar como aplicativo

- **Android (Chrome):** menu ⋮ → "Adicionar à tela inicial" / "Instalar app".
- **iOS (Safari):** botão Compartilhar → "Adicionar à Tela de Início".

## Observações técnicas

- Os dados do usuário ficam salvos localmente no navegador (localStorage).
- O `sw.js` faz cache dos arquivos para funcionamento offline após o primeiro acesso.
- Para publicar uma nova versão com cache limpo, altere o nome do cache em `sw.js` (ex.: `fina-v1` → `fina-v2`).
