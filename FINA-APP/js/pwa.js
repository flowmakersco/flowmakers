// ── Service Worker (PWA offline) ──
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Inline SW as blob — works without a server
    // O código do Service Worker agora vive em sw.js.
    // Mantemos o fallback via Blob para quando o app é aberto
    // como arquivo local (file://), onde register('sw.js') falha.
    const swCode = `
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(clients.claim()); });
self.addEventListener('fetch', e => {
  e.respondWith(
    caches.open('fina-v1').then(cache =>
      cache.match(e.request).then(cached => cached || fetch(e.request).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          cache.put(e.request, res.clone());
        }
        return res;
      }))
    )
  );
});
`;
    navigator.serviceWorker.register('sw.js').catch(() => {
      const blob = new Blob([swCode], { type: 'application/javascript' });
      const swUrl = URL.createObjectURL(blob);
      navigator.serviceWorker.register(swUrl).catch(() => {});
    });
  });
}

// ── Prevent double-tap zoom on iOS ──
let lastTap = 0;
document.addEventListener('touchend', e => {
  const now = Date.now();
  if (now - lastTap < 300) e.preventDefault();
  lastTap = now;
}, { passive: false });

// ── Prevent pinch zoom ──
document.addEventListener('touchmove', e => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });

// (Removido: fix antigo de teclado com scrollIntoView, que brigava
// com o sistema novo baseado em visualViewport e causava o bug.)

// ── Android: prevent context menu on long press ──
document.addEventListener('contextmenu', e => e.preventDefault());

// ══════════════════════════════════
// LOGIN
// ══════════════════════════════════
const DEFAULT_EMAIL = "usuario@fina.app";
// URL do Apps Script que consulta as assinaturas da Hotmart.
// Enquanto estiver vazio (''), o app funciona como hoje, sem verificar.
const ASSINATURA_API_URL = '';

// Consulta a assinatura na planilha (via Apps Script). Retorna uma
// Promise com o objeto da assinatura, ou null se não der pra verificar
// (sem internet / URL não configurada) — nesse caso o app não bloqueia.
async function consultarAssinatura(email) {
  if (!ASSINATURA_API_URL) return null;
  try {
    const resp = await fetch(ASSINATURA_API_URL + '?email=' + encodeURIComponent(email), { method: 'GET' });
    if (!resp.ok) return null;
    return await resp.json();
  } catch (err) {
    return null;
  }
}
const DEFAULT_SENHA = "Fina2026*";
const ALLOWED_DOMAINS = ['gmail.com','outlook.com','yahoo.com','hotmail.com','icloud.com'];

function toggleSenhaVis(inputId, iconId) {
  // Compatível com chamada antiga sem parâmetros (login screen)
  const inpId  = inputId || 'loginSenha';
  const icoId  = iconId  || 'senhaVisIcon';
  const inp  = document.getElementById(inpId);
  const icon = document.getElementById(icoId);
  if (!inp || !icon) return;
  const isHidden = inp.type === 'password';
  inp.type = isHidden ? 'text' : 'password';
  // Ícones são <svg> inline com paths reais — para troca visual real
  // (olho aberto / olho fechado) é preciso atualizar o conteúdo do SVG,
  // não só a classe CSS (que não tem mais efeito de máscara/fonte).
  const newIconName = isHidden ? 'eye-off' : 'eye';
  icon.setAttribute('class', `ti ti-${newIconName}`);
  icon.innerHTML = (ICON_PATHS[newIconName] || ICON_PATHS['eye']);
}

function doLogin() {
  const emailEl = document.getElementById('loginEmail');
  const senhaEl = document.getElementById('loginSenha');
  if(!emailEl || !senhaEl) { alert('Erro: campos não encontrados'); return; }
  const email = emailEl.value.trim();
  const senha = senhaEl.value;
  if(!email) { showToast('Digite seu e-mail!'); return; }
  if(!senha) { showToast('Digite sua senha!'); return; }
  const senhaCorreta = state.loginSenha || 'Fina2026*';
  if(senha !== senhaCorreta) { showToast('Senha incorreta! A senha padrão é: Fina2026*'); return; }
  // Verifica a assinatura na Hotmart (via planilha). Se a consulta não
  // for possível (offline / URL não configurada), o login segue normal
  // usando os últimos dados salvos — ninguém fica trancada pra fora.
  consultarAssinatura(email.toLowerCase()).then(assin => {
    if (assin) {
      if (assin.found && assin.status === 'ativa') {
        state.assinatura = {
          plano: assin.plano || 'Plano Mensal',
          status: assin.status,
          inicio: assin.inicio || null,
          proximoPagamento: assin.proximoPagamento || null,
          verificadaEm: new Date().toISOString()
        };
        saveState();
      } else if (assin.found && assin.status !== 'ativa') {
        showToast('Sua assinatura está cancelada. Renove para continuar!');
        return;
      } else if (!assin.found) {
        showToast('E-mail não encontrado. Use o mesmo e-mail da compra na Hotmart!');
        return;
      }
    }
    concluirLogin(email, emailEl, senhaEl);
  });
}

function concluirLogin(email, emailEl, senhaEl) {
  state.loginEmail = email;
  saveState();
  // Fecha o teclado e espera o Safari "se acomodar" antes de trocar a
  // tela — evita o mesmo bug de layout inconsistente do finishOnboard.
  emailEl.blur();
  senhaEl.blur();
  setTimeout(() => {
    const ls = document.getElementById('loginScreen');
    ls.style.display = 'none';
    setAppHeight(true);
    if(!state.termosAceitos) {
      const t = document.getElementById('termosOverlay');
      t.style.display = 'flex';
      t.style.zIndex  = '600';
      setTimeout(() => t.classList.add('open'), 50);
    } else {
      entrarNoApp();
    }
  }, 350);
}

function entrarNoApp() {
  if(!state.userName) {
    const ob = document.getElementById('onboard');
    ob.style.display = 'flex';
    ob.style.zIndex  = '600';
    setTimeout(() => ob.classList.add('open'), 50);
  } else {
    initApp();
  }
}

// ══════════════════════════════════
// TERMOS
// ══════════════════════════════════
let termosChecked = false;
function toggleTermos() {
  termosChecked = !termosChecked;
  const row = document.getElementById('termosCheckRow');
  const btn = document.getElementById('termosBtn');
  row.classList.toggle('checked', termosChecked);
  btn.style.opacity = termosChecked ? '1' : '0.4';
  btn.style.cursor = termosChecked ? 'pointer' : 'not-allowed';
}
function aceitarTermos() {
  if(!termosChecked) { showToast('Marque o checkbox para continuar!'); return; }
  state.termosAceitos = true;
  saveState();
  const t = document.getElementById('termosOverlay');
  t.classList.remove('open');
  t.style.display = 'none';
  setTimeout(() => entrarNoApp(), 200);
}

// ══════════════════════════════════
// ALTERAR SENHA
// ══════════════════════════════════
function openSenhaModal() {
  document.getElementById('senhaOverlay').classList.add('open');
}
function closeSenhaModal(e) {
  if (e.target === document.getElementById('senhaOverlay'))
    document.getElementById('senhaOverlay').classList.remove('open');
}
function salvarSenha() {
  const atual = document.getElementById('senhaAtual').value;
  const nova  = document.getElementById('senhaNova').value;
  const conf  = document.getElementById('senhaConfirm').value;
  const storedSenha = state.loginSenha || DEFAULT_SENHA;
  if (atual !== storedSenha) { showToast('Senha atual incorreta!'); return; }
  if (!nova || nova.length < 6) { showToast('Nova senha deve ter ao menos 6 caracteres!'); return; }
  if (nova !== conf) { showToast('As senhas não coincidem!'); return; }
  state.loginSenha = nova;
  saveState();
  document.getElementById('senhaOverlay').classList.remove('open');
  ['senhaAtual','senhaNova','senhaConfirm'].forEach(id => document.getElementById(id).value = '');
  showToast('Senha alterada com sucesso!');
}

// ══════════════════════════════════
// PERFIL — TELEFONE
// ══════════════════════════════════
function setEl(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }
function renderPerfilInfo() {
  const n = state.userName || '...';
  const e = state.loginEmail || DEFAULT_EMAIL;
  setEl('perfilNome', n);
  setEl('perfilNomeItem', n);
  setEl('perfilEmailDisplay', e);
  // Plano info — usa os dados reais da Hotmart quando disponíveis;
  // caso contrário, mantém a estimativa local (Plano Mensal a partir
  // do primeiro uso).
  const months = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const a = state.assinatura;
  if (a && a.plano) {
    setEl('planoNome', a.plano);
    const inicio = a.inicio ? new Date(a.inicio) : null;
    const venc = a.proximoPagamento ? new Date(a.proximoPagamento) : null;
    if (venc) {
      const diffDays = Math.ceil((venc - new Date()) / 86400000);
      setEl('planoVenc', `${venc.getDate()}/${venc.getMonth()+1}/${venc.getFullYear()}`);
      setEl('planoPeriodo', diffDays > 0 ? `${diffDays} dias restantes` : 'Renovar');
    }
    if (inicio) setEl('planoInicio', `${months[inicio.getMonth()]} de ${inicio.getFullYear()}`);
    return;
  }
  const inicio = state.planoInicio ? new Date(state.planoInicio) : new Date();
  if (!state.planoInicio) { state.planoInicio = new Date().toISOString(); saveState(); }
  const venc = new Date(inicio);
  venc.setMonth(venc.getMonth() + 1);
  const diffDays = Math.ceil((venc - new Date()) / 86400000);
  setEl('planoVenc', `${venc.getDate()}/${venc.getMonth()+1}/${venc.getFullYear()}`);
  setEl('planoPeriodo', diffDays > 0 ? `${diffDays} dias restantes` : 'Renovar');
  setEl('planoInicio', `${months[inicio.getMonth()]} de ${inicio.getFullYear()}`);
}

// ══════════════════════════════════
// CUSTOM CONFIRM DIALOG (substitui window.confirm, bloqueado em iframes)
// ══════════════════════════════════
let _confirmCallback = null;
function showCustomConfirm(title, msg, onConfirm, type) {
  type = type || 'red';
  document.getElementById('confirmDialogTitle').textContent = title;
  document.getElementById('confirmDialogMsg').textContent = msg;
  const icon = document.getElementById('confirmDialogIcon');
  const btn = document.getElementById('confirmDialogBtn');
  icon.className = 'confirm-dialog-icon ' + type;
  btn.className = 'confirm-btn-ok ' + type;
  if (type === 'amber') {
    icon.innerHTML = '<svg class="ti ti-messages-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M11 11a1 1 0 0 1-1-1m0-3.968v-2.032a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v10l-3-3h-3"/><path d="M14 15v2a1 1 0 0 1-1 1h-7l-3 3v-10a1 1 0 0 1 1-1h2"/></svg>';
  } else {
    icon.innerHTML = '<svg class="ti ti-alert-triangle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636-2.871l-8.106-13.534a1.914 1.914 0 0 0-3.274 0z"/><path d="M12 16h.01"/></svg>';
  }
  _confirmCallback = onConfirm;
  const overlay = document.getElementById('customConfirmOverlay');
  overlay.style.display = 'flex';
  setTimeout(() => overlay.classList.add('open'), 10);
}
function closeCustomConfirm() {
  const overlay = document.getElementById('customConfirmOverlay');
  overlay.classList.remove('open');
  setTimeout(() => { overlay.style.display = 'none'; _confirmCallback = null; }, 280);
}
function executeCustomConfirm() {
  if (_confirmCallback) _confirmCallback();
  closeCustomConfirm();
}

// ══════════════════════════════════
// SAIR / LIMPAR CHAT
// ══════════════════════════════════
function confirmarSair() {
  showCustomConfirm(
    'Sair da conta?',
    'Você será redirecionada para a tela de login.',
    function() {
      const emailEl = document.getElementById('loginEmail');
      const senhaEl = document.getElementById('loginSenha');
      if(emailEl) emailEl.value = '';
      if(senhaEl) senhaEl.value = '';
      switchScreen('home');
      showLogin();
    },
    'red'
  );
}
function confirmLimparChat() {
  showCustomConfirm(
    'Limpar histórico do chat?',
    'Esta ação é irreversível. Todas as conversas com a Fina serão apagadas.',
    function() {
      state.chatHistory = [];
      saveState();
      document.getElementById('chatBody').innerHTML = '';
      initChat();
      showToast('Histórico limpo!');
    },
    'amber'
  );
}

function saveTelefone(){
  const t=document.getElementById('editTelefoneInput').value.trim();
  state.userTelefone=t;
  saveState();
  document.getElementById('modalEditTelefone').classList.remove('open');
  renderPerfilInfo();
  showToast('Telefone atualizado!');
}

// ════════════════════════════
// METAS (nova versão)
// ════════════════════════════
let selectedMetaIcon = '✈️';
let selectedMetaPrazo = '';
let editingMetaId = null;

function selectMetaIcon(icon, btnEl) {
  selectedMetaIcon = icon;
  document.querySelectorAll('.meta-icon-btn').forEach(b => b.classList.remove('active'));
  if (btnEl && btnEl !== 'this') btnEl.classList.add('active');
}
function selectMetaPrazo(prazo) {
  selectedMetaPrazo = prazo;
  ['curto','medio','longo'].forEach(p => {
    const btn = document.getElementById('metaPrazo_'+p);
    btn.className = 'type-btn' + (p === prazo ? ' sel-pos' : '');
  });
}

function resetMetaForm() {
  ['metaNome','metaAtual','metaTotal','metaEmojiCustom'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  selectedMetaIcon = '✈️'; selectedMetaPrazo = '';
  document.querySelectorAll('.meta-icon-btn').forEach(b => b.classList.remove('active'));
  const firstIcon = document.querySelector('.meta-icon-btn');
  if (firstIcon) firstIcon.classList.add('active');
  ['curto','medio','longo'].forEach(p => { const btn = document.getElementById('metaPrazo_'+p); if(btn) btn.className = 'type-btn'; });
  const title = document.getElementById('metaModalTitle');
  if (title) title.textContent = 'Nova meta';
  const btn = document.getElementById('metaSaveBtn');
  if (btn) btn.textContent = 'Criar meta';
}

function editMeta(id) {
  const m = state.metas.find(x => x.id === id);
  if (!m) return;
  editingMetaId = id;
  document.getElementById('metaNome').value = m.nome || '';
  document.getElementById('metaCat').value = m.cat || 'outro';
  document.getElementById('metaAtual').value = m.atual || '';
  document.getElementById('metaTotal').value = m.total || '';
  document.getElementById('metaEmojiCustom').value = '';
  selectedMetaIcon = m.icon || '🎯';
  selectedMetaPrazo = m.prazo || '';
  document.querySelectorAll('.meta-icon-btn').forEach(b => {
    b.classList.toggle('active', b.textContent.trim() === selectedMetaIcon);
  });
  ['curto','medio','longo'].forEach(p => {
    const btn = document.getElementById('metaPrazo_'+p);
    if (btn) btn.className = 'type-btn' + (p === selectedMetaPrazo ? ' sel-pos' : '');
  });
  const title = document.getElementById('metaModalTitle');
  if (title) title.textContent = 'Editar meta';
  const btn = document.getElementById('metaSaveBtn');
  if (btn) btn.textContent = 'Salvar alterações';
  hideBottomNav();
  document.getElementById('modalMeta').classList.add('open');
}

function saveMeta() {
  const nome  = document.getElementById('metaNome').value.trim();
  const cat   = document.getElementById('metaCat').value;
  const atual = parseFloat(document.getElementById('metaAtual').value) || 0;
  const total = parseFloat(document.getElementById('metaTotal').value);
  const emoji = document.getElementById('metaEmojiCustom').value.trim() || selectedMetaIcon;

  if (!nome) { showToast('Dê um nome para a sua meta!'); return; }
  if (!total || isNaN(total) || total <= 0) { showToast('Informe um valor de meta maior que zero!'); return; }
  if (atual < 0) { showToast('O valor atual não pode ser negativo!'); return; }
  if (atual > total) { showToast('O valor atual não pode ser maior que a meta!'); return; }

  if (editingMetaId) {
    const m = state.metas.find(x => x.id === editingMetaId);
    if (m) { m.nome=nome; m.cat=cat; m.prazo=selectedMetaPrazo; m.icon=emoji; m.atual=atual; m.total=total; }
    showToast('Meta atualizada!');
  } else {
    state.metas.push({ id: uid(), nome, cat, prazo: selectedMetaPrazo, icon: emoji, atual, total, criadaEm: new Date().toISOString() });
    showToast('Meta criada!');
  }
  editingMetaId = null;
  saveState();
  closeModal('modalMeta');
  resetMetaForm();
  renderMetas();
  renderHome();
}

function renderMetas() {
  const list = document.getElementById('metasList');
  if (!list) return;
  if (!state.metas.length) {
    list.innerHTML = `<div class="empty-state"><svg class="ti ti-target-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.286 11.3a1 1 0 0 0 1.41 1.419" /> <path d="M8.44 8.49a5 5 0 0 0 7.098 7.044m1.377 -2.611a5 5 0 0 0 -5.846 -5.836" /> <path d="M5.649 5.623a9 9 0 1 0 12.698 12.758m1.683 -2.313a9 9 0 0 0 -12.076 -12.11" /> <path d="M3 3l18 18" /></svg><p>Nenhuma meta ainda.<br>Toque no + para criar sua primeira meta.</p></div>`;
    return;
  }
  list.innerHTML = state.metas.map(m => {
    const pct = Math.min(100, Math.round((m.atual / m.total) * 100));
    const prazoLabel = m.prazo === 'curto' ? 'Curto prazo' : m.prazo === 'medio' ? 'Médio prazo' : m.prazo === 'longo' ? 'Longo prazo' : '';
    return `<div class="meta-full-card">
      <div class="meta-full-top">
        <div class="meta-full-icon meta-goal" style="font-size:22px;background:var(--p-pale);">${m.icon || '🎯'}</div>
        <div class="meta-full-info"><h4>${m.nome}</h4><p>${prazoLabel ? prazoLabel + ' · ' : ''}${pct}% guardado</p></div>
        <div style="display:flex;gap:4px;margin-left:auto;">
          <button onclick="editMeta('${m.id}')" style="background:none;border:none;color:var(--gray-400);cursor:pointer;font-size:18px;"><svg class="ti ti-pencil" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4" /> <path d="M13.5 6.5l4 4" /></svg></button>
          <button onclick="deleteMeta('${m.id}')" style="background:none;border:none;color:var(--gray-400);cursor:pointer;font-size:18px;"><svg class="ti ti-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l16 0" /> <path d="M10 11l0 6" /> <path d="M14 11l0 6" /> <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /> <path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg></button>
        </div>
      </div>
      <div class="parcela-progress-meta" style="margin-bottom:5px;font-size:12px;color:var(--gray-500);">
        <span>Guardado: ${fmt(m.atual)}</span><span>${fmt(m.total)}</span>
      </div>
      <div class="bar-bg"><div class="bar-fill green" style="width:${pct}%"></div></div>
      <div style="margin-top:10px;display:flex;gap:7px;">
        <input type="number" placeholder="Adicionar valor..." id="addm_${m.id}" style="flex:1;padding:9px 12px;border:1.5px solid var(--p-border);border-radius:12px;font-size:13px;font-family:'Montserrat',sans-serif;outline:none;color:var(--gray-900);background:var(--p-pale);" oninput="this.style.borderColor='var(--p1)'"/>
        <button onclick="addToMeta('${m.id}')" style="padding:9px 16px;background:var(--grad);color:white;border:none;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px var(--p-shadow);"><svg class="ti ti-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5l0 14" /> <path d="M5 12l14 0" /></svg></button>
      </div>
    </div>`;
  }).join('') + `<button class="add-btn" onclick="openModal('meta')"><svg class="ti ti-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5l0 14" /> <path d="M5 12l14 0" /></svg> Nova meta</button>`;
}

function addToMeta(id) {
  const inp = document.getElementById('addm_'+id);
  const val = parseFloat(inp.value);
  if (!val || val <= 0) return;
  const m = state.metas.find(x => x.id === id);
  m.atual = Math.min(m.total, m.atual + val);
  if (m.atual >= m.total) {
    // Move to conquistas
    if (!state.conquistas) state.conquistas = [];
    state.conquistas.push({ nome: m.nome, icon: m.icon, data: new Date().toLocaleDateString('pt-BR', { month:'long', year:'numeric' }) });
    state.metas = state.metas.filter(x => x.id !== id);
    showToast('Meta conquistada! 🎉');
    renderDividas(); // update conquistas section
  } else {
    showToast('Progresso atualizado!');
  }
  inp.value = '';
  saveState(); renderMetas(); renderHome();
}
function deleteMeta(id) { state.metas = state.metas.filter(m => m.id !== id); saveState(); renderMetas(); renderHome(); showToast('Meta removida!'); }

// ════════════════════════════
// DÍVIDAS
// ════════════════════════════
let dividaParcelado = false;
let editingDividaId = null;
function toggleDividaParcelado() {
  dividaParcelado = !dividaParcelado;
  const track = document.getElementById('toggleDividaTrack');
  const wrap  = document.getElementById('dividaParcelasWrap');
  track.classList.toggle('on', dividaParcelado);
  wrap.style.display = dividaParcelado ? 'block' : 'none';
  calcDividaParcela();
}
function calcDividaParcela() {
  const total = parseFloat(document.getElementById('dividaValor').value) || 0;
  const qtd   = parseInt(document.getElementById('dividaQtd').value) || 1;
  const el = document.getElementById('dividaParcelaCalc');
  if (el) el.textContent = fmt(total / qtd);
}
function resetDividaForm() {
  ['dividaNome','dividaValor','dividaVenc','dividaQtd'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  dividaParcelado = false;
  const track = document.getElementById('toggleDividaTrack');
  if (track) track.classList.remove('on');
  const wrap = document.getElementById('dividaParcelasWrap');
  if (wrap) wrap.style.display = 'none';
  const title = document.getElementById('dividaModalTitle');
  if (title) title.textContent = 'Nova dívida';
  const btn = document.getElementById('dividaSaveBtn');
  if (btn) btn.textContent = 'Registrar dívida';
}
function editDivida(id) {
  const d = (state.dividas||[]).find(x => x.id === id);
  if (!d) return;
  editingDividaId = id;
  document.getElementById('dividaNome').value = d.nome || '';
  document.getElementById('dividaValor').value = d.valor || '';
  document.getElementById('dividaVenc').value = d.venc || '';
  dividaParcelado = !!d.parcelado;
  const track = document.getElementById('toggleDividaTrack');
  const wrap  = document.getElementById('dividaParcelasWrap');
  if (track) track.classList.toggle('on', dividaParcelado);
  if (wrap) wrap.style.display = dividaParcelado ? 'block' : 'none';
  if (dividaParcelado) { document.getElementById('dividaQtd').value = d.qtd || ''; calcDividaParcela(); }
  const title = document.getElementById('dividaModalTitle');
  if (title) title.textContent = 'Editar dívida';
  const btn = document.getElementById('dividaSaveBtn');
  if (btn) btn.textContent = 'Salvar alterações';
  hideBottomNav();
  document.getElementById('modalDivida').classList.add('open');
}
function saveDivida() {
  const nome  = document.getElementById('dividaNome').value.trim();
  const valor = parseFloat(document.getElementById('dividaValor').value);
  const venc  = document.getElementById('dividaVenc').value;

  if (!nome) { showToast('Informe o nome da dívida!'); return; }
  if (!valor || isNaN(valor) || valor <= 0) { showToast('Informe um valor maior que zero!'); return; }

  const qtd = dividaParcelado ? parseInt(document.getElementById('dividaQtd').value) || 0 : 1;
  if (dividaParcelado && (!qtd || qtd < 2)) { showToast('Informe o número de parcelas (mínimo 2)!'); return; }

  state.dividas = state.dividas || [];
  if (editingDividaId) {
    const d = state.dividas.find(x => x.id === editingDividaId);
    if (d) { d.nome=nome; d.valor=valor; d.venc=venc; d.parcelado=dividaParcelado; d.qtd=qtd; }
    showToast('Dívida atualizada!');
  } else {
    state.dividas.push({ id: uid(), nome, valor, pago: 0, venc, parcelado: dividaParcelado, qtd, pagas: 0, ultimoPagamento: null, criadaEm: new Date().toISOString() });
    showToast('Dívida registrada!');
  }
  editingDividaId = null;
  saveState(); closeModal('modalDivida');
  resetDividaForm();
  renderDividas();
}
function renderDividas() {
  const list = document.getElementById('dividasList');
  if (!list) return;
  state.dividas = state.dividas || [];
  state.conquistas = state.conquistas || [];
  const totalDevido = state.dividas.reduce((a,d) => a + (d.valor - d.pago), 0);
  // Total banner
  const banner = document.getElementById('dividasTotal');
  if (banner) {
    if (state.dividas.length) {
      banner.style.display = 'block';
      document.getElementById('dividasTotalVal').textContent = fmt(totalDevido);
    } else {
      banner.style.display = 'none';
    }
  }
  // Conquistas
  let conquistasHTML = '';
  if (state.conquistas.length) {
    conquistasHTML = `<div class="conquista-wrap">
      <div class="conquista-title"><svg class="ti ti-trophy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21l8 0" /> <path d="M12 17l0 4" /> <path d="M7 4l10 0" /> <path d="M17 4v8a5 5 0 0 1 -10 0v-8" /> <path d="M3 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /> <path d="M17 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" /></svg> Suas conquistas financeiras</div>
      ${state.conquistas.map(c => `<div class="conquista-item"><svg class="ti ti-circle-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /> <path d="M9 12l2 2l4 -4" /></svg>${c.icon || '🎯'} ${c.nome} — quitada em ${c.data}</div>`).join('')}
    </div>`;
  }
  if (!state.dividas.length) {
    list.innerHTML = conquistasHTML + `<div class="empty-state" style="padding:30px 20px;"><svg class="ti ti-mood-happy" style="color:var(--green);" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /> <path d="M9 9l.01 0" /> <path d="M15 9l.01 0" /> <path d="M8 13a4 4 0 1 0 8 0h-8" /></svg><p style="color:var(--green);font-weight:700;font-size:14px;">Parabéns, você não tem dívidas!</p><p style="font-size:12px;color:var(--gray-500);margin-top:4px;">Continue assim e continue controlando suas finanças.</p></div>`;
    return;
  }
  list.innerHTML = conquistasHTML + state.dividas.map(d => {
    const restante = d.valor - d.pago;
    const pct = Math.round((d.pago / d.valor) * 100);
    const vencStr = d.venc ? new Date(d.venc + 'T00:00:00').toLocaleDateString('pt-BR') : '—';
    const parcelaVal = d.parcelado && d.qtd ? fmt((d.valor - d.pago) / (d.qtd - d.pagas)) : '';
    const pagoEsteMes = d.ultimoPagamento === currentYYYYMM();
    const btnLabel = pagoEsteMes
      ? (d.parcelado ? 'Parcela paga' : 'Pagamento registrado')
      : (d.parcelado ? 'Pagar parcela' : 'Registrar pagamento');
    return `<div class="divida-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;">
        <div>
          <div class="divida-nome">${d.nome}</div>
          <div class="divida-valor">- ${fmt(restante)}</div>
        </div>
        <div style="display:flex;gap:4px;">
          <button onclick="editDivida('${d.id}')" class="divida-del-btn" aria-label="Editar"><svg class="ti ti-pencil" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4" /> <path d="M13.5 6.5l4 4" /></svg></button>
          <button onclick="deleteDivida('${d.id}')" class="divida-del-btn" aria-label="Excluir"><svg class="ti ti-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l16 0" /> <path d="M10 11l0 6" /> <path d="M14 11l0 6" /> <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /> <path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg></button>
        </div>
      </div>
      <div class="divida-info">
        <span><svg class="ti ti-calendar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12" /> <path d="M16 3v4" /> <path d="M8 3v4" /> <path d="M4 11h16" /> <path d="M11 15h1" /> <path d="M12 15v3" /></svg> Vence: ${vencStr}</span>
        ${d.parcelado ? `<span><svg class="ti ti-list-numbers" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 6h9" /> <path d="M11 12h9" /> <path d="M12 18h8" /> <path d="M4 16a2 2 0 1 1 4 0c0 .591 -.5 1 -1 1.5l-3 2.5h4" /> <path d="M6 10v-6l-2 2" /></svg> ${d.qtd}x de ${parcelaVal}</span>` : ''}
        <span><svg class="ti ti-coin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /> <path d="M14.8 9a2 2 0 0 0 -1.8 -1h-2a2 2 0 1 0 0 4h2a2 2 0 1 1 0 4h-2a2 2 0 0 1 -1.8 -1" /> <path d="M12 7v10" /></svg> Pago: ${fmt(d.pago)}</span>
      </div>
      <div class="divida-prog">
        <div class="divida-prog-meta"><span>Quitado: ${pct}%</span><span>Total: ${fmt(d.valor)}</span></div>
        <div class="divida-bar-bg"><div class="divida-bar-fill" style="width:${pct}%"></div></div>
      </div>
      <div class="divida-actions">
        <button class="divida-pagar-btn ${pagoEsteMes ? '' : 'pending'}" onclick="pagarDivida('${d.id}')"><svg class="ti ti-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5l10 -10" /></svg> ${btnLabel}</button>
      </div>
    </div>`;
  }).join('');
}
function pagarDivida(id) {
  const d = state.dividas.find(x => x.id === id);
  if (!d) return;
  const mesAtual = currentYYYYMM();
  const parcVal = d.parcelado && d.qtd ? (d.valor / d.qtd) : d.valor;
  if (d.ultimoPagamento === mesAtual) {
    // Desfaz o pagamento marcado neste mês (correção de toque acidental)
    d.pago = Math.max(0, d.pago - parcVal);
    d.pagas = Math.max(0, (d.pagas || 0) - 1);
    d.ultimoPagamento = null;
    showToast('Pagamento desfeito.');
  } else {
    d.pago = Math.min(d.valor, d.pago + parcVal);
    d.pagas = (d.pagas || 0) + 1;
    d.ultimoPagamento = mesAtual;
    if (d.pago >= d.valor) {
      if (!state.conquistas) state.conquistas = [];
      state.conquistas.push({ nome: d.nome, icon: '💸', data: new Date().toLocaleDateString('pt-BR',{month:'long',year:'numeric'}) });
      state.dividas = state.dividas.filter(x => x.id !== id);
      showToast('Dívida quitada!');
    } else {
      showToast('Pagamento registrado!');
    }
  }
  saveState(); renderDividas();
}
function deleteDivida(id) { state.dividas = (state.dividas||[]).filter(d => d.id !== id); saveState(); renderDividas(); showToast('Removida!'); }

// ════════════════════════════
// PARCELAS (nova versão)
// ════════════════════════════
let parcelaManual = false;
function toggleParcelaManual() {
  parcelaManual = !parcelaManual;
  const track = document.getElementById('toggleParcelaTrack');
  const wrap  = document.getElementById('parcelaManualWrap');
  const lbl   = document.getElementById('pValorLabel');
  track.classList.toggle('on', parcelaManual);
  wrap.style.display = parcelaManual ? 'block' : 'none';
  lbl.textContent = parcelaManual ? 'Valor inserido manualmente' : 'Valor calculado automaticamente';
}
function autoCalcParcela() {
  if (parcelaManual) return;
  // just visual feedback, actual calc on save
}
let editingParcelaId = null;

function saveParcela() {
  const desc  = document.getElementById('pDesc').value.trim();
  const total = parseFloat(document.getElementById('pTotal').value);
  const qtd   = parseInt(document.getElementById('pQtd').value);
  const pagas = parseInt(document.getElementById('pPagas').value) || 0;
  const cat   = document.getElementById('pCat').value;
  const data  = document.getElementById('pDataPgto').value;
  const cartao = document.getElementById('pCartaoSel').value;

  if (!desc) { showToast('Informe o nome da parcela!'); return; }
  if (!total || isNaN(total) || total <= 0) { showToast('Informe um valor total maior que zero!'); return; }
  if (!qtd || qtd < 2) { showToast('Informe o total de parcelas (mínimo 2)!'); return; }
  if (pagas < 0) { showToast('Parcelas já pagas não pode ser negativo!'); return; }
  if (pagas >= qtd) { showToast('Parcelas já pagas deve ser menor que o total de parcelas!'); return; }

  const valorParcelaManual = parseFloat(document.getElementById('pValorManual').value);
  if (parcelaManual && (!valorParcelaManual || isNaN(valorParcelaManual) || valorParcelaManual <= 0)) {
    showToast('Informe um valor de parcela manual maior que zero!'); return;
  }

  const valorParcela = parcelaManual ? valorParcelaManual : total / qtd;
  if (editingParcelaId) {
    const p = state.parcelas.find(x => x.id === editingParcelaId);
    if (p) { p.desc=desc; p.total=total; p.qtd=qtd; p.paga=pagas+1; p.valorParcela=valorParcela; p.cat=cat; p.dataPgto=data; p.cartao=cartao; }
    showToast('Parcela atualizada!');
  } else {
    state.parcelas.push({ id: uid(), desc, total, qtd, paga: pagas + 1, valorParcela, cat, dataPgto: data, cartao, ultimoPagamento: null, criadaEm: new Date().toISOString() });
    showToast('Parcela adicionada!');
  }
  editingParcelaId = null;
  saveState(); closeModal('modalParcela');
  ['pDesc','pTotal','pQtd','pPagas','pDataPgto','pValorManual'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  parcelaManual = false;
  const track = document.getElementById('toggleParcelaTrack');
  if (track) track.classList.remove('on');
  const wrap = document.getElementById('parcelaManualWrap');
  if (wrap) wrap.style.display = 'none';
  resetParcelaForm();
  renderParcelas();
}

function resetParcelaForm() {
  const title = document.getElementById('parcelaModalTitle');
  if (title) title.textContent = 'Nova parcela';
  const btn = document.getElementById('parcelaSaveBtn');
  if (btn) btn.textContent = 'Adicionar parcela';
}

function editParcela(id) {
  const p = state.parcelas.find(x => x.id === id);
  if (!p) return;
  editingParcelaId = id;
  updateCartaoSelect();
  document.getElementById('pDesc').value = p.desc || '';
  document.getElementById('pTotal').value = p.total || '';
  document.getElementById('pQtd').value = p.qtd || '';
  document.getElementById('pPagas').value = Math.max(0, (p.paga || 1) - 1);
  document.getElementById('pCat').value = p.cat || 'outros';
  document.getElementById('pDataPgto').value = p.dataPgto || '';
  const sel = document.getElementById('pCartaoSel');
  if (sel) sel.value = p.cartao || '';
  // Se a parcela tem valor manual (diferente de total/qtd), preenche o toggle
  const autoVal = p.total / p.qtd;
  if (Math.abs((p.valorParcela || autoVal) - autoVal) > 0.01) {
    parcelaManual = true;
    document.getElementById('pValorManual').value = p.valorParcela;
    const track = document.getElementById('toggleParcelaTrack');
    if (track) track.classList.add('on');
    const wrap = document.getElementById('parcelaManualWrap');
    if (wrap) wrap.style.display = 'block';
    const lbl = document.getElementById('pValorLabel');
    if (lbl) lbl.textContent = 'Valor inserido manualmente';
  }
  const title = document.getElementById('parcelaModalTitle');
  if (title) title.textContent = 'Editar parcela';
  const btn = document.getElementById('parcelaSaveBtn');
  if (btn) btn.textContent = 'Salvar alterações';
  hideBottomNav();
  document.getElementById('modalParcela').classList.add('open');
}

function renderParcelas() {
  const list  = document.getElementById('parcelasList');
  const countEl = document.getElementById('parcelaCount');
  if (!list) return;
  const busca = (document.getElementById('parcelaBusca')?.value || '').toLowerCase();
  const filtered = state.parcelas.filter(p => !busca || p.desc.toLowerCase().includes(busca));
  if (countEl) countEl.textContent = state.parcelas.length;
  const today = new Date().getDate();
  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state"><svg class="ti ti-list-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5.5l1.5 1.5l2.5 -2.5" /> <path d="M3.5 11.5l1.5 1.5l2.5 -2.5" /> <path d="M3.5 17.5l1.5 1.5l2.5 -2.5" /> <path d="M11 6l9 0" /> <path d="M11 12l9 0" /> <path d="M11 18l9 0" /></svg><p>${busca ? 'Nenhuma parcela encontrada.' : 'Nenhuma parcela registrada.<br>Adicione uma agora.'}</p></div>`;
    const sub = document.getElementById('parcelas-subtitle');
    if (sub) sub.textContent = 'Nenhuma parcela';
    return;
  }
  const totalMes = state.parcelas.reduce((a,p) => a + (p.valorParcela || p.total/p.qtd), 0);
  const sub = document.getElementById('parcelas-subtitle');
  if (sub) sub.textContent = 'Total mensal: ' + fmt(totalMes);
  list.innerHTML = filtered.map(p => {
    const paga = p.paga || 1;
    const pct  = Math.round((paga / p.qtd) * 100);
    const vp   = p.valorParcela || p.total / p.qtd;
    const pagoEsteMes = p.ultimoPagamento === currentYYYYMM();
    // date from dataPgto or dia field
    let vencTxt = '', vc = 'vence-ok', vi = 'ti-circle-check';
    if (p.dataPgto) {
      const d = new Date(p.dataPgto + 'T00:00:00');
      const diff = Math.ceil((d - new Date()) / 86400000);
      vencTxt = diff < 0 ? 'Vencida!' : diff === 0 ? 'Vence hoje!' : `Vence em ${diff} dias`;
      if (diff < 0) { vc='vence-danger'; vi='ti-alert-circle'; }
      else if (diff <= 2) { vc='vence-danger'; vi='ti-alert-circle'; }
      else if (diff <= 5) { vc='vence-warn'; vi='ti-clock'; }
    } else if (p.dia) {
      const diff = p.dia - today;
      vencTxt = diff < 0 ? 'Vencida!' : `Vence dia ${p.dia}`;
      if (diff < 0) { vc='vence-danger'; vi='ti-alert-circle'; }
    }
    const info = catInfo(p.cat || 'outros');
    const cartaoTag = p.cartao ? `<span style="background:var(--p-pale);color:var(--p1);font-size:10px;font-weight:700;padding:2px 8px;border-radius:99px;">${p.cartao}</span>` : '';
    const pagarBtn = pagoEsteMes
      ? `<button onclick="pagarParcela('${p.id}')" style="background:var(--green-light);color:var(--green);border:1px solid var(--green);border-radius:99px;padding:4px 12px;font-size:11px;font-weight:700;cursor:pointer;font-family:'Montserrat',sans-serif;display:flex;align-items:center;gap:4px;"><svg class="ti ti-check" style="font-size:12px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5l10 -10" /></svg>Pago</button>`
      : `<button onclick="pagarParcela('${p.id}')" style="background:var(--p-pale);color:var(--p1);border:1px solid var(--p-border);border-radius:99px;padding:4px 12px;font-size:11px;font-weight:700;cursor:pointer;font-family:'Montserrat',sans-serif;display:flex;align-items:center;gap:4px;"><svg class="ti ti-check" style="font-size:12px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5l10 -10" /></svg>Pagar</button>`;
    return `<div class="parcela-card">
      <div class="parcela-top">
        <div>
          <div class="parcela-name-row">${iconSvg(info.icon, 'style="color:var(--p1);font-size:16px;"')}<div class="parcela-name">${p.desc}</div></div>
          <div class="parcela-sub">${p.qtd}x de ${fmt(vp)} ${cartaoTag}</div>
        </div>
        <div class="parcela-val">${fmt(vp)}/mês</div>
      </div>
      <div style="margin-bottom:7px;">
        <div class="parcela-progress-meta"><span>Parcela ${paga} de ${p.qtd}</span><span>${pct}%</span></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;flex-wrap:wrap;gap:6px;">
        ${vencTxt ? `<span class="vence-pill ${vc}">${iconSvg(vi)}${vencTxt}</span>` : '<span></span>'}
        <div style="display:flex;gap:7px;">
          ${pagarBtn}
          <button onclick="editParcela('${p.id}')" style="background:none;border:none;color:var(--gray-400);cursor:pointer;font-size:16px;"><svg class="ti ti-pencil" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4" /> <path d="M13.5 6.5l4 4" /></svg></button>
          <button onclick="deleteParcela('${p.id}')" style="background:none;border:none;color:var(--gray-400);cursor:pointer;font-size:16px;"><svg class="ti ti-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l16 0" /> <path d="M10 11l0 6" /> <path d="M14 11l0 6" /> <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /> <path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg></button>
        </div>
      </div>
    </div>`;
  }).join('');
}

// ════════════════════════════
// CARTÕES
// ════════════════════════════
// Selo colorido por banco (monograma + cor de marca aproximada).
// Não reproduz o logotipo oficial de cada instituição — apenas um
// selo de identificação visual no mesmo espírito de apps como
// Mobills/Organizze, evitando qualquer questão de direito de marca.
const BANK_BADGES = {
  'nubank':           { color:'#820AD1', letter:'N' },
  'itaú':             { color:'#EC7000', letter:'I' },
  'itau':             { color:'#EC7000', letter:'I' },
  'bradesco':         { color:'#CC092F', letter:'B' },
  'santander':        { color:'#EC0000', letter:'S' },
  'caixa':            { color:'#0070AE', letter:'C' },
  'banco do brasil':  { color:'#FAE221', letter:'BB', dark:true },
  'inter':            { color:'#FF7A00', letter:'I' },
  'c6 bank':          { color:'#1A1A1A', letter:'C6' },
  'picpay':           { color:'#21C25E', letter:'P' },
  'mercado pago':     { color:'#00AAEF', letter:'M' },
  'xp':               { color:'#0C0C0C', letter:'XP' }
};
function bancoLogoHTML(banco) {
  const key = (banco || '').trim().toLowerCase();
  const b = BANK_BADGES[key];
  if (b) {
    return `<div class="cartao-chip" style="background:${b.color};color:${b.dark ? '#1A1A1A' : '#FFFFFF'};">${b.letter}</div>`;
  }
  // Banco não reconhecido (digitado em "Outro"): selo genérico com a
  // primeira letra do nome informado, em tom neutro.
  const inicial = (banco || '?').trim().charAt(0).toUpperCase() || '?';
  return `<div class="cartao-chip" style="background:rgba(255,255,255,0.25);color:#FFFFFF;">${inicial}</div>`;
}

function toggleCartaoBancoOutro() {
  const sel  = document.getElementById('cartaoBanco');
  const wrap = document.getElementById('cartaoBancoOutroWrap');
  wrap.style.display = sel.value === 'Outro' ? 'block' : 'none';
}

let editingCartaoId = null;

function saveCartao() {
  const nome   = document.getElementById('cartaoNome').value.trim();
  let   banco  = document.getElementById('cartaoBanco').value;
  if (banco === 'Outro') {
    const outroNome = document.getElementById('cartaoBancoOutro').value.trim();
    if (!outroNome) { showToast('Informe o nome da instituição bancária!'); return; }
    banco = outroNome;
  }
  const fecha  = parseInt(document.getElementById('cartaoFecha').value);
  const vence  = parseInt(document.getElementById('cartaoVence').value);
  const limite = parseFloat(document.getElementById('cartaoLimite').value) || 0;
  const fatura = parseFloat(document.getElementById('cartaoFatura').value) || 0;

  if (!nome) { showToast('Informe o nome do cartão!'); return; }
  if (fecha && (fecha < 1 || fecha > 31)) { showToast('Dia de fechamento deve ser entre 1 e 31!'); return; }
  if (vence && (vence < 1 || vence > 31)) { showToast('Dia de vencimento deve ser entre 1 e 31!'); return; }
  if (limite < 0) { showToast('O limite não pode ser negativo!'); return; }
  if (fatura < 0) { showToast('A fatura não pode ser negativa!'); return; }

  state.cartoes = state.cartoes || [];
  if (editingCartaoId) {
    const c = state.cartoes.find(x => x.id === editingCartaoId);
    if (c) { c.nome=nome; c.banco=banco; c.fecha=fecha; c.vence=vence; c.limite=limite; c.fatura=fatura; }
    showToast('Cartão atualizado!');
  } else {
    state.cartoes.push({ id: uid(), nome, banco, fecha, vence, limite, fatura });
    showToast('Cartão adicionado!');
  }
  editingCartaoId = null;
  saveState(); closeModal('modalCartao');
  resetCartaoForm();
  renderCartoes();
  updateCartaoSelect();
}

function resetCartaoForm() {
  ['cartaoNome','cartaoFecha','cartaoVence','cartaoLimite','cartaoFatura','cartaoBancoOutro'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  const wrap = document.getElementById('cartaoBancoOutroWrap');
  if (wrap) wrap.style.display = 'none';
  const sel = document.getElementById('cartaoBanco');
  if (sel) sel.selectedIndex = 0;
  const title = document.getElementById('cartaoModalTitle');
  if (title) title.textContent = 'Novo cartão';
  const btn = document.getElementById('cartaoSaveBtn');
  if (btn) btn.textContent = 'Adicionar cartão';
}

function editCartao(id) {
  const c = (state.cartoes || []).find(x => x.id === id);
  if (!c) return;
  editingCartaoId = id;
  document.getElementById('cartaoNome').value = c.nome || '';
  document.getElementById('cartaoFecha').value = c.fecha || '';
  document.getElementById('cartaoVence').value = c.vence || '';
  document.getElementById('cartaoLimite').value = c.limite || '';
  document.getElementById('cartaoFatura').value = c.fatura || '';
  const sel = document.getElementById('cartaoBanco');
  const wrap = document.getElementById('cartaoBancoOutroWrap');
  const opcoes = Array.from(sel.options).map(o => o.value);
  if (opcoes.includes(c.banco)) {
    sel.value = c.banco;
    wrap.style.display = 'none';
  } else {
    sel.value = 'Outro';
    wrap.style.display = 'block';
    document.getElementById('cartaoBancoOutro').value = c.banco || '';
  }
  const title = document.getElementById('cartaoModalTitle');
  if (title) title.textContent = 'Editar cartão';
  const btn = document.getElementById('cartaoSaveBtn');
  if (btn) btn.textContent = 'Salvar alterações';
  hideBottomNav();
  document.getElementById('modalCartao').classList.add('open');
}


function renderCartoes() {
  const list = document.getElementById('cartoesList');
  if (!list) return;
  state.cartoes = state.cartoes || [];
  if (!state.cartoes.length) {
    list.innerHTML = `<div class="empty-state"><svg class="ti ti-credit-card-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18" /> <path d="M9 5h9a3 3 0 0 1 3 3v8a3 3 0 0 1 -.128 .87" /> <path d="M18.87 18.872a3 3 0 0 1 -.87 .128h-12a3 3 0 0 1 -3 -3v-8c0 -1.352 .894 -2.495 2.124 -2.87" /> <path d="M3 11l8 0" /> <path d="M15 11l6 0" /> <path d="M7 15l.01 0" /> <path d="M11 15l2 0" /></svg><p>Nenhum cartão cadastrado.<br>Adicione um cartão para começar<br>a controlar suas faturas.</p></div>`;
    return;
  }
  list.innerHTML = state.cartoes.map(c => {
    const usado = c.limite ? Math.round((c.fatura / c.limite) * 100) : 0;
    return `<div class="cartao-card">
      <div class="cartao-actions">
        <button class="cartao-del" onclick="editCartao('${c.id}')" aria-label="Editar"><svg class="ti ti-pencil" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4" /> <path d="M13.5 6.5l4 4" /></svg></button>
        <button class="cartao-del" onclick="deleteCartao('${c.id}')" aria-label="Excluir"><svg class="ti ti-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l16 0" /> <path d="M10 11l0 6" /> <path d="M14 11l0 6" /> <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /> <path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg></button>
      </div>
      ${bancoLogoHTML(c.banco)}
      <div class="cartao-nome">${c.nome}</div>
      <div class="cartao-banco">${c.banco}</div>
      <div class="cartao-row">
        <div><div class="cartao-label">Fatura atual</div><div class="cartao-val">${c.fatura ? fmt(c.fatura) : '—'}</div></div>
        <div><div class="cartao-label">Limite</div><div class="cartao-val">${c.limite ? fmt(c.limite) : '—'}</div></div>
        <div><div class="cartao-label">Fecha dia</div><div class="cartao-val">${c.fecha || '—'}</div></div>
        <div><div class="cartao-label">Vence dia</div><div class="cartao-val">${c.vence || '—'}</div></div>
      </div>
      ${c.limite ? `<div style="margin-top:12px;"><div class="bar-bg" style="background:rgba(255,255,255,0.25);height:4px;"><div style="height:100%;border-radius:99px;background:white;width:${Math.min(100,usado)}%;transition:width 0.8s;"></div></div><div style="font-size:10px;opacity:0.75;margin-top:4px;">${usado}% do limite usado</div></div>` : ''}
    </div>`;
  }).join('');
}
function deleteCartao(id) {
  state.cartoes = (state.cartoes||[]).filter(c => c.id !== id);
  saveState(); renderCartoes(); updateCartaoSelect(); showToast('Cartão removido!');
}
function updateCartaoSelect() {
  const sel = document.getElementById('pCartaoSel');
  if (!sel) return;
  state.cartoes = state.cartoes || [];
  sel.innerHTML = '<option value="">Nenhum</option>' + state.cartoes.map(c => `<option value="${c.nome}">${c.nome} — ${c.banco}</option>`).join('');
}

// Hook into openModal for new modals
function openModal(type) {
  // Esconde a barra de navegação inferior enquanto o modal está aberto —
  // evita qualquer disputa de camadas (z-index) entre os dois, garantindo
  // que cores, toggle de modo escuro e botão de confirmar fiquem sempre
  // acessíveis, independente do navegador/dispositivo.
  hideBottomNav();
  if (type === 'meta')       { editingMetaId = null; resetMetaForm(); document.getElementById('modalMeta').classList.add('open'); return; }
  if (type === 'divida')     { editingDividaId = null; resetDividaForm(); document.getElementById('modalDivida').classList.add('open'); return; }
  if (type === 'cartao')     { editingCartaoId = null; resetCartaoForm(); updateCartaoSelect(); document.getElementById('modalCartao').classList.add('open'); return; }
  if (type === 'parcela')    { editingParcelaId = null; resetParcelaForm(); updateCartaoSelect(); document.getElementById('modalParcela').classList.add('open'); return; }
  if (type === 'tema')       { buildThemeGrid(); document.getElementById('modalTema').classList.add('open'); return; }
  if (type === 'editNome')   { const el = document.getElementById('editNomeInput'); if(el) el.value = state.userName||''; document.getElementById('modalEditNome').classList.add('open'); return; }
  if (type === 'gasto')      { document.getElementById('modalGasto').classList.add('open'); return; }
  if (type === 'limites')    { openLimitesModal(); document.getElementById('modalLimites').classList.add('open'); return; }
  if (type === 'categorias') { openCategoriasModal(); document.getElementById('modalCategorias').classList.add('open'); return; }
  if (type === 'filtroCategoria') { buildFiltroCategoriaList(); document.getElementById('modalFiltroCategoria').classList.add('open'); return; }
}

// ════════════════════════════
// PERÍODO DE FILTRO DE GASTOS
// ════════════════════════════
let periodoAtivo = 'mes';
let periodoFiltro = { ini: null, fim: null };

function setPeriodo(tipo) {
  periodoAtivo = tipo;
  ['dia','semana','mes','custom'].forEach(t => {
    document.getElementById('pc-'+t).classList.toggle('active', t === tipo);
    const p = document.getElementById('panel-'+t);
    if(p) p.style.display = t === tipo ? (t === 'mes' ? 'flex' : 'block') : 'none';
  });
  if(tipo === 'mes') buildMesChips();
  if(tipo === 'dia') {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('filtro-dia').value = today;
    applyPeriodo();
  }
  if(tipo === 'semana') {
    const now = new Date();
    const day = now.getDay();
    const ini = new Date(now); ini.setDate(now.getDate() - day + 1);
    const fim = new Date(ini); fim.setDate(ini.getDate() + 6);
    document.getElementById('filtro-sem-ini').value = ini.toISOString().split('T')[0];
    document.getElementById('filtro-sem-fim').value = fim.toISOString().split('T')[0];
    applyPeriodo();
  }
}

function buildMesChips() {
  const wrap = document.getElementById('mes-chips-wrap');
  if(!wrap) return;
  const months = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const now = new Date();
  let chips = '';
  for(let i = -2; i <= 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const label = months[d.getMonth()] + ' de ' + d.getFullYear();
    const val = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
    const isActive = i === 0;
    chips += `<button class="mes-chip ${isActive?'active':''}" data-val="${val}" onclick="selectMes(this,'${val}')">${label}</button>`;
  }
  wrap.innerHTML = chips;
  // Apply current month by default
  const curVal = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0');
  applyMes(curVal);
}

function selectMes(btn, val) {
  document.querySelectorAll('.mes-chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  applyMes(val);
}

function applyMes(val) {
  const [y, m] = val.split('-').map(Number);
  periodoFiltro.ini = new Date(y, m-1, 1);
  periodoFiltro.fim = new Date(y, m, 0, 23, 59, 59);
  renderGastos();
}

function applyPeriodo() {
  if(periodoAtivo === 'dia') {
    const v = document.getElementById('filtro-dia').value;
    if(!v) return;
    const d = new Date(v + 'T00:00:00');
    periodoFiltro.ini = new Date(d); periodoFiltro.ini.setHours(0,0,0,0);
    periodoFiltro.fim = new Date(d); periodoFiltro.fim.setHours(23,59,59,999);
  } else if(periodoAtivo === 'semana') {
    const vi = document.getElementById('filtro-sem-ini').value;
    const vf = document.getElementById('filtro-sem-fim').value;
    if(!vi || !vf) return;
    periodoFiltro.ini = new Date(vi + 'T00:00:00');
    periodoFiltro.fim = new Date(vf + 'T23:59:59');
  } else if(periodoAtivo === 'custom') {
    const vi = document.getElementById('filtro-custom-ini').value;
    const vf = document.getElementById('filtro-custom-fim').value;
    if(!vi || !vf) return;
    periodoFiltro.ini = new Date(vi + 'T00:00:00');
    periodoFiltro.fim = new Date(vf + 'T23:59:59');
  }
  renderGastos();
}

function limparPeriodo() {
  periodoFiltro = { ini: null, fim: null };
  ['filtro-custom-ini','filtro-custom-fim'].forEach(id => { const el = document.getElementById(id); if(el) el.value = ''; });
  renderGastos();
}

function getGastosFiltradosPorPeriodo(gastos) {
  if(!periodoFiltro.ini || !periodoFiltro.fim) return gastos;
  return gastos.filter(g => {
    if(!g.dataISO) return true; // legacy items without ISO date always show
    const d = new Date(g.dataISO);
    return d >= periodoFiltro.ini && d <= periodoFiltro.fim;
  });
}

// ════════════════════════════
// LIMITES MENSAIS
// ════════════════════════════
const CAT_LIST = [
  {key:'maquiagem',label:'Maquiagem',icon:'ti-palette'},
  {key:'skincare',label:'Skincare',icon:'ti-droplet'},
  {key:'beleza',label:'Beleza',icon:'ti-scissors'},
  {key:'cuidados',label:'Cuidados pessoais',icon:'ti-heart'},
  {key:'cabelo',label:'Cabelo',icon:'ti-scissors'},
  {key:'unhas',label:'Unhas',icon:'ti-hand-finger'},
  {key:'perfume',label:'Perfumaria',icon:'ti-spray'},
  {key:'farmacia',label:'Farmácia',icon:'ti-first-aid-kit'},
  {key:'saude',label:'Saúde',icon:'ti-pill'},
  {key:'academia',label:'Academia',icon:'ti-barbell'},
  {key:'terapia',label:'Terapia',icon:'ti-brain'},
  {key:'transporte',label:'Transporte',icon:'ti-car'},
  {key:'combustivel',label:'Combustível',icon:'ti-gas-station'},
  {key:'estacionamento',label:'Estacionamento',icon:'ti-parking-circle'},
  {key:'delivery',label:'Delivery',icon:'ti-bike'},
  {key:'restaurante',label:'Restaurante',icon:'ti-tools-kitchen-2'},
  {key:'feira',label:'Feira / Mercado',icon:'ti-building-store'},
  {key:'cafe',label:'Café',icon:'ti-coffee'},
  {key:'bebidas',label:'Bebidas',icon:'ti-glass-cocktail'},
  {key:'shopee',label:'Shopee',icon:'ti-package'},
  {key:'shein',label:'Shein',icon:'ti-shopping-bag'},
  {key:'amazon',label:'Amazon',icon:'ti-brand-amazon'},
  {key:'mercadolivre',label:'Mercado Livre',icon:'ti-shopping-cart'},
  {key:'roupas',label:'Roupas',icon:'ti-shirt'},
  {key:'calcados',label:'Calçados',icon:'ti-shoe'},
  {key:'eletronicos',label:'Eletrônicos',icon:'ti-device-mobile'},
  {key:'aluguel',label:'Aluguel',icon:'ti-home'},
  {key:'condominio',label:'Condomínio',icon:'ti-building'},
  {key:'energia',label:'Energia',icon:'ti-bolt'},
  {key:'agua',label:'Água',icon:'ti-droplet-half-2'},
  {key:'internet',label:'Internet',icon:'ti-wifi'},
  {key:'casa',label:'Casa',icon:'ti-home-2'},
  {key:'moveis',label:'Móveis',icon:'ti-sofa'},
  {key:'educacao',label:'Educação',icon:'ti-school'},
  {key:'curso',label:'Curso',icon:'ti-certificate'},
  {key:'livros',label:'Livros',icon:'ti-book'},
  {key:'trabalho',label:'Trabalho',icon:'ti-briefcase'},
  {key:'lazer',label:'Lazer',icon:'ti-ticket'},
  {key:'viagem',label:'Viagem',icon:'ti-plane'},
  {key:'streaming',label:'Streaming',icon:'ti-device-tv'},
  {key:'cinema',label:'Cinema',icon:'ti-movie'},
  {key:'pet',label:'Pet',icon:'ti-paw'},
  {key:'impostos',label:'Impostos',icon:'ti-receipt-tax'},
  {key:'assinatura',label:'Assinatura',icon:'ti-repeat'},
  {key:'presente',label:'Presente',icon:'ti-gift'},
  {key:'doacao',label:'Doação',icon:'ti-hand-heart'},
  {key:'outros',label:'Outros',icon:'ti-dots-circle-horizontal'},
];

function openLimitesModal() {
  state.limites = state.limites || {};
  const content = document.getElementById('limitesContent');
  const gastosMes = state.gastos.filter(g => g.tipo === 'neg');
  content.innerHTML = CAT_LIST.concat((state.customCats||[]).map(c=>({key:c.key,label:c.nome,icon:null,emoji:c.emoji}))).map(cat => {
    const gasto = gastosMes.filter(g=>g.cat===cat.key).reduce((a,g)=>a+g.valor,0);
    const limite = state.limites[cat.key] || '';
    const pct = limite ? Math.round((gasto/limite)*100) : 0;
    const over = limite && gasto > limite;
    return `<div class="limite-row">
      <div class="limite-cat-icon">${cat.emoji ? cat.emoji : iconSvg(cat.icon)}</div>
      <div style="flex:1;">
        <div class="limite-label">${cat.label}</div>
        <div style="font-size:11px;color:${over?'var(--red)':'var(--gray-500)'};">Gasto: R$${gasto.toFixed(2)}${limite?' / R$'+Number(limite).toFixed(2)+' ('+pct+'%)'  :''}</div>
      </div>
      <input class="limite-input" type="number" placeholder="R$ —" value="${limite}" id="lim_${cat.key}" step="0.01"/>
    </div>`;
  }).join('');
}

function salvarLimites() {
  state.limites = state.limites || {};
  CAT_LIST.concat((state.customCats||[]).map(c=>({key:c.key}))).forEach(cat => {
    const el = document.getElementById('lim_'+cat.key);
    if(el) { const v = parseFloat(el.value); state.limites[cat.key] = v || 0; }
  });
  saveState();
  closeModal('modalLimites');
  showToast('Limites salvos!');
  renderGastos();
}

// ════════════════════════════
// CATEGORIAS PERSONALIZADAS
// ════════════════════════════
function openCategoriasModal() {
  renderCustomCats();
}

function renderCustomCats() {
  state.customCats = state.customCats || [];
  const list = document.getElementById('categoriasCustomList');
  if(!list) return;
  if(!state.customCats.length) {
    list.innerHTML = '<div style="text-align:center;padding:16px 0;color:var(--gray-400);font-size:13px;">Nenhuma categoria personalizada ainda.</div>';
    return;
  }
  list.innerHTML = state.customCats.map((c,i) => `
    <div class="cat-custom-item">
      <div class="cat-custom-emoji">${c.emoji}</div>
      <div style="flex:1;font-size:13px;font-weight:600;color:var(--gray-900);">${c.nome}</div>
      <button onclick="removeCatCustom(${i})" style="background:none;border:none;color:var(--gray-400);cursor:pointer;font-size:16px;"><svg class="ti ti-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l16 0" /> <path d="M10 11l0 6" /> <path d="M14 11l0 6" /> <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /> <path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg></button>
    </div>`).join('');
}

function addCatCustom() {
  const emoji = document.getElementById('novaCatEmoji').value.trim() || '⭐';
  const nome  = document.getElementById('novaCatNome').value.trim();
  if(!nome) { showToast('Digite o nome da categoria!'); return; }
  state.customCats = state.customCats || [];
  const key = 'custom_' + Date.now();
  state.customCats.push({ key, emoji, nome });
  document.getElementById('novaCatEmoji').value = '';
  document.getElementById('novaCatNome').value  = '';
  saveState();
  renderCustomCats();
  updateCustomCatChips();
  showToast('Categoria criada!');
}

function removeCatCustom(i) {
  state.customCats.splice(i, 1);
  saveState();
  renderCustomCats();
  updateCustomCatChips();
}

function updateCustomCatChips() {
  // Chips de categoria foram substituídos pelo botão de filtro único
  updateCatFilterLabel();
}

// ════════════════════════════
// ENTRADAS SCREEN
// ════════════════════════════
let entradaPeriodoAtivo = 'mes';
let entradaPeriodoFiltro = { ini: null, fim: null };

function setEntradaPeriodo(tipo) {
  entradaPeriodoAtivo = tipo;
  ['dia','semana','mes','custom'].forEach(t => {
    const btn = document.getElementById('epc-'+t);
    if(btn) btn.classList.toggle('active', t===tipo);
    const p = document.getElementById('epanel-'+t);
    if(p) p.style.display = (t===tipo) ? (t==='mes'?'flex':'block') : 'none';
  });
  if(tipo==='mes') buildEntradaMesChips();
  if(tipo==='dia') { const today=new Date().toISOString().split('T')[0]; const el=document.getElementById('efiltro-dia'); if(el){el.value=today;} applyEntradaPeriodo(); }
  if(tipo==='semana') {
    const now=new Date(); const day=now.getDay();
    const ini=new Date(now); ini.setDate(now.getDate()-day+1);
    const fim=new Date(ini); fim.setDate(ini.getDate()+6);
    const ei=document.getElementById('efiltro-sem-ini'); if(ei) ei.value=ini.toISOString().split('T')[0];
    const ef=document.getElementById('efiltro-sem-fim'); if(ef) ef.value=fim.toISOString().split('T')[0];
    applyEntradaPeriodo();
  }
}

function buildEntradaMesChips() {
  const wrap = document.getElementById('emes-chips-wrap'); if(!wrap) return;
  const months=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const now=new Date(); let chips='';
  for(let i=-2;i<=3;i++){
    const d=new Date(now.getFullYear(),now.getMonth()+i,1);
    const label=months[d.getMonth()]+' de '+d.getFullYear();
    const val=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    chips+=`<button class="mes-chip ${i===0?'active':''}" onclick="selectEntradaMes(this,'${val}')">${label}</button>`;
  }
  wrap.innerHTML=chips;
  const now2=new Date();
  applyEntradaMes(now2.getFullYear()+'-'+String(now2.getMonth()+1).padStart(2,'0'));
}

function selectEntradaMes(btn,val){
  document.querySelectorAll('#emes-chips-wrap .mes-chip').forEach(c=>c.classList.remove('active'));
  btn.classList.add('active'); applyEntradaMes(val);
}
function applyEntradaMes(val){
  const [y,m]=val.split('-').map(Number);
  entradaPeriodoFiltro.ini=new Date(y,m-1,1);
  entradaPeriodoFiltro.fim=new Date(y,m,0,23,59,59);
  renderEntradas();
}
function applyEntradaPeriodo(){
  if(entradaPeriodoAtivo==='dia'){
    const v=document.getElementById('efiltro-dia')?.value; if(!v) return;
    const d=new Date(v+'T00:00:00');
    entradaPeriodoFiltro.ini=new Date(d); entradaPeriodoFiltro.ini.setHours(0,0,0,0);
    entradaPeriodoFiltro.fim=new Date(d); entradaPeriodoFiltro.fim.setHours(23,59,59,999);
  } else if(entradaPeriodoAtivo==='semana'){
    const vi=document.getElementById('efiltro-sem-ini')?.value;
    const vf=document.getElementById('efiltro-sem-fim')?.value;
    if(!vi||!vf) return;
    entradaPeriodoFiltro.ini=new Date(vi+'T00:00:00');
    entradaPeriodoFiltro.fim=new Date(vf+'T23:59:59');
  } else if(entradaPeriodoAtivo==='custom'){
    const vi=document.getElementById('efiltro-custom-ini')?.value;
    const vf=document.getElementById('efiltro-custom-fim')?.value;
    if(!vi||!vf) return;
    entradaPeriodoFiltro.ini=new Date(vi+'T00:00:00');
    entradaPeriodoFiltro.fim=new Date(vf+'T23:59:59');
  }
  renderEntradas();
}
function limparEntradaPeriodo(){
  entradaPeriodoFiltro={ini:null,fim:null};
  ['efiltro-custom-ini','efiltro-custom-fim'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  renderEntradas();
}

function getEntradasFiltradas(){
  const all=state.gastos.filter(g=>g.tipo==='pos');
  if(!entradaPeriodoFiltro.ini||!entradaPeriodoFiltro.fim) return all;
  return all.filter(g=>{
    if(!g.dataISO) return true;
    const d=new Date(g.dataISO);
    return d>=entradaPeriodoFiltro.ini&&d<=entradaPeriodoFiltro.fim;
  });
}

function renderEntradas(){
  const entradasEl=document.getElementById('entradasTotalVal'); 
  const confEl=document.getElementById('entradasConfirmadas');
  const pendEl=document.getElementById('entradasPendentes');
  if(!confEl) return;
  const all=getEntradasFiltradas();
  const total=all.reduce((a,g)=>a+g.valor,0);
  if(entradasEl) entradasEl.textContent=fmt(total);
  const confirmadas=all.filter(g=>g.status!=='pendente');
  const pendentes=all.filter(g=>g.status==='pendente');
  const renderGroup=(items,el)=>{
    if(!el) return;
    if(!items.length){el.innerHTML='<div class="empty-state" style="padding:14px 20px;"><p style="font-size:12px;">Nenhuma entrada aqui.</p></div>';return;}
    el.innerHTML=[...items].reverse().map(g=>`<div class="card"><div class="card-row">
      <div class="cat-icon ci-green"><svg class="ti ti-coin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /> <path d="M14.8 9a2 2 0 0 0 -1.8 -1h-2a2 2 0 1 0 0 4h2a2 2 0 1 1 0 4h-2a2 2 0 0 1 -1.8 -1" /> <path d="M12 7v10" /></svg></div>
      <div class="card-info"><div class="card-name">${g.desc}</div><div class="card-sub">${g.data}${g.status==='pendente'?' · <span style="color:var(--amber);font-weight:600;">Pendente</span>':''}</div></div>
      <div>
        <div class="card-val val-pos">+ ${fmt(g.valor)}</div>
        <div style="display:flex;gap:4px;justify-content:flex-end;margin-top:3px;">
          ${g.status==='pendente'?`<button onclick="confirmarEntrada('${g.id}')" style="background:var(--green-light);color:var(--green);border:none;border-radius:99px;padding:2px 8px;font-size:10px;font-weight:700;cursor:pointer;font-family:'Montserrat',sans-serif;">✓</button>`:''}
          <button onclick="deleteGasto('${g.id}')" style="background:none;border:none;color:var(--gray-400);cursor:pointer;font-size:15px;padding:0;"><svg class="ti ti-trash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l16 0" /> <path d="M10 11l0 6" /> <path d="M14 11l0 6" /> <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12" /> <path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3" /></svg></button>
        </div>
      </div>
    </div></div>`).join('');
  };
  renderGroup(confirmadas,confEl);
  renderGroup(pendentes,pendEl);
}

function confirmarEntrada(id){
  const g=state.gastos.find(x=>x.id===id);
  if(g){g.status='confirmado';saveState();renderEntradas();showToast('Entrada confirmada!');}
}

function abrirNovaEntrada(){
  selectType('pos');
  openModal('gasto');
}

function abrirNovaEntradaParcelada(){
  selectType('pos');
  openModal('gasto');
  showToast('Para entrada parcelada, use o chat ou adicione manualmente.');
}

// ════════════════════════════
// DASHBOARD SCREEN
// ════════════════════════════
let dashView='mes';
let dashPeriodoAtivo='mes';
let dashPeriodoFiltro={ini:null,fim:null};

function setDashView(v){
  dashView=v;
  const mb=document.getElementById('dash-toggle-mes');
  const tb=document.getElementById('dash-toggle-total');
  if(mb&&tb){
    const onStyle='flex:1;padding:10px;border-radius:12px;background:var(--grad);color:white;border:none;font-size:12px;font-weight:700;font-family:Montserrat,sans-serif;cursor:pointer;box-shadow:0 4px 12px var(--p-shadow);';
    const offStyle='flex:1;padding:10px;border-radius:12px;background:var(--glass);color:var(--p1);border:1.5px solid var(--p-border);font-size:12px;font-weight:700;font-family:Montserrat,sans-serif;cursor:pointer;backdrop-filter:blur(8px);';
    mb.style.cssText=v==='mes'?onStyle:offStyle;
    tb.style.cssText=v==='total'?onStyle:offStyle;
  }
  renderDashboard();
}

function setDashPeriodo(tipo){
  dashPeriodoAtivo=tipo;
  ['dia','semana','mes','custom'].forEach(t=>{
    const btn=document.getElementById('dpc-'+t); if(btn) btn.classList.toggle('active',t===tipo);
    const p=document.getElementById('dpanel-'+t); if(p) p.style.display=(t===tipo)?(t==='mes'?'flex':'block'):'none';
  });
  if(tipo==='mes') buildDashMesChips();
  if(tipo==='dia'){const today=new Date().toISOString().split('T')[0];const el=document.getElementById('dfiltro-dia');if(el)el.value=today;applyDashPeriodo();}
  if(tipo==='semana'){
    const now=new Date();const day=now.getDay();
    const ini=new Date(now);ini.setDate(now.getDate()-day+1);
    const fim=new Date(ini);fim.setDate(ini.getDate()+6);
    const ei=document.getElementById('dfiltro-sem-ini');if(ei)ei.value=ini.toISOString().split('T')[0];
    const ef=document.getElementById('dfiltro-sem-fim');if(ef)ef.value=fim.toISOString().split('T')[0];
    applyDashPeriodo();
  }
}

function buildDashMesChips(){
  const wrap=document.getElementById('dmes-chips-wrap');if(!wrap)return;
  const months=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const now=new Date();let chips='';
  for(let i=-2;i<=3;i++){
    const d=new Date(now.getFullYear(),now.getMonth()+i,1);
    const label=months[d.getMonth()]+' de '+d.getFullYear();
    const val=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
    chips+=`<button class="mes-chip ${i===0?'active':''}" onclick="selectDashMes(this,'${val}')">${label}</button>`;
  }
  wrap.innerHTML=chips;
  const n=new Date();applyDashMes(n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0'));
}

function selectDashMes(btn,val){
  document.querySelectorAll('#dmes-chips-wrap .mes-chip').forEach(c=>c.classList.remove('active'));
  btn.classList.add('active');applyDashMes(val);
}
function applyDashMes(val){
  const[y,m]=val.split('-').map(Number);
  dashPeriodoFiltro.ini=new Date(y,m-1,1);
  dashPeriodoFiltro.fim=new Date(y,m,0,23,59,59);
  renderDashboard();
}
function applyDashPeriodo(){
  if(dashPeriodoAtivo==='dia'){
    const v=document.getElementById('dfiltro-dia')?.value;if(!v)return;
    const d=new Date(v+'T00:00:00');
    dashPeriodoFiltro.ini=new Date(d);dashPeriodoFiltro.ini.setHours(0,0,0,0);
    dashPeriodoFiltro.fim=new Date(d);dashPeriodoFiltro.fim.setHours(23,59,59,999);
  }else if(dashPeriodoAtivo==='semana'){
    const vi=document.getElementById('dfiltro-sem-ini')?.value;
    const vf=document.getElementById('dfiltro-sem-fim')?.value;
    if(!vi||!vf)return;
    dashPeriodoFiltro.ini=new Date(vi+'T00:00:00');
    dashPeriodoFiltro.fim=new Date(vf+'T23:59:59');
  }else if(dashPeriodoAtivo==='custom'){
    const vi=document.getElementById('dfiltro-custom-ini')?.value;
    const vf=document.getElementById('dfiltro-custom-fim')?.value;
    if(!vi||!vf)return;
    dashPeriodoFiltro.ini=new Date(vi+'T00:00:00');
    dashPeriodoFiltro.fim=new Date(vf+'T23:59:59');
  }
  renderDashboard();
}
function limparDashPeriodo(){
  dashPeriodoFiltro={ini:null,fim:null};
  ['dfiltro-custom-ini','dfiltro-custom-fim'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  renderDashboard();
}

function filterByDashPeriodo(items){
  if(!dashPeriodoFiltro.ini||!dashPeriodoFiltro.fim) return items;
  return items.filter(g=>{
    if(!g.dataISO) return true;
    const d=new Date(g.dataISO);
    return d>=dashPeriodoFiltro.ini&&d<=dashPeriodoFiltro.fim;
  });
}

function renderDashboard(){
  const isTotal = dashView==='total';
  const labelEl=document.getElementById('dashSaldoLabel');
  const valEl=document.getElementById('dashSaldoVal');
  const statusEl=document.getElementById('dashSaldoStatus');
  if(!valEl) return;

  let gastosList, entradasList;
  if(isTotal){
    gastosList=state.gastos.filter(g=>g.tipo==='neg');
    entradasList=state.gastos.filter(g=>g.tipo==='pos');
    if(labelEl) labelEl.textContent='Saldo acumulado';
  } else {
    const allG=state.gastos.filter(g=>g.tipo==='neg');
    const allE=state.gastos.filter(g=>g.tipo==='pos');
    gastosList=filterByDashPeriodo(allG);
    entradasList=filterByDashPeriodo(allE);
    if(labelEl) labelEl.textContent='Saldo deste mês';
  }

  const totalGastos=gastosList.reduce((a,g)=>a+g.valor,0);
  const totalEntradas=entradasList.reduce((a,g)=>a+g.valor,0);
  const totalParcelas=state.parcelas.reduce((a,p)=>a+(p.valorParcela||p.total/p.qtd),0);
  const saldo=totalEntradas-totalGastos-totalParcelas;

  valEl.textContent = (saldo < 0 ? '-' : '') + fmt(Math.abs(saldo));
  valEl.style.color='#fff';
  if(statusEl){
    statusEl.textContent=saldo>=0?'✓ Você está no positivo':'⚠ Você está no negativo';
    statusEl.style.color='#fff';
    statusEl.style.opacity='0.85';
  }
  const gEl=document.getElementById('dashGastosVal');if(gEl)gEl.textContent=fmt(totalGastos);
  const eEl=document.getElementById('dashEntradasVal');if(eEl)eEl.textContent=fmt(totalEntradas);
  const mEl=document.getElementById('dashMetasVal');if(mEl)mEl.textContent=state.metas.length;
  const pEl=document.getElementById('dashParcelasVal');if(pEl)pEl.textContent=fmt(totalParcelas);

  // Gráfico donut no dashboard
  const sec=document.getElementById('dashChartSection');
  if(sec) { renderChartInto(gastosList, sec); }
}

function renderChartInto(gastos, sec){
  if(!gastos.length){sec.innerHTML='';return;}
  const totals={};gastos.forEach(g=>{totals[g.cat]=(totals[g.cat]||0)+g.valor;});
  const sorted=Object.entries(totals).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const total=sorted.reduce((a,[,v])=>a+v,0);
  const p1=getComputedStyle(document.documentElement).getPropertyValue('--p1').trim()||'#7C3AED';
  function hexToRgb(h){const r=/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(h.trim());return r?{r:parseInt(r[1],16),g:parseInt(r[2],16),b:parseInt(r[3],16)}:{r:124,g:58,b:237};}
  function mixColor(base,white,t){return`rgb(${Math.round(base.r+(white.r-base.r)*t)},${Math.round(base.g+(white.g-base.g)*t)},${Math.round(base.b+(white.b-base.b)*t)})`;}
  const base=hexToRgb(p1);const white={r:255,g:255,b:255};
  const mixes=[0,0.18,0.34,0.48,0.6,0.72];
  const COLORS=mixes.map(t=>mixColor(base,white,t));
  const R=54,cx=64,cy=64,circumference=2*Math.PI*R;
  let offset=0;
  const segs=sorted.map(([cat,val],i)=>{
    const pct=val/total;const dash=pct*circumference;const gap=circumference-dash;
    const seg=`<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${COLORS[i]}" stroke-width="20" stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}" stroke-dashoffset="${(-offset*circumference+circumference/4).toFixed(2)}" stroke-linecap="butt"/>`;
    offset+=pct;return seg;
  });
  const legend=sorted.map(([cat,val],i)=>{
    const info=catInfo(cat);const pct=Math.round((val/total)*100);
    return`<div class="donut-legend-item"><div class="donut-legend-dot" style="background:${COLORS[i]};"></div><span class="donut-legend-label">${info.label}</span><span class="donut-legend-val">${fmt(val).replace('R$ ','R$')}</span><span class="donut-legend-pct">${pct}%</span></div>`;
  }).join('');
  sec.innerHTML=`<div class="chart-wrap"><div class="chart-title"><svg class="ti ti-chart-donut-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v5m4 4h5" /> <path d="M8.929 14.582l-3.429 2.918" /> <path d="M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" /> <path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" /></svg> Gastos por categoria</div><div class="donut-wrap"><div style="position:relative;flex-shrink:0;"><svg class="donut-svg" width="128" height="128" viewBox="0 0 128 128"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--p-pale)" stroke-width="20"/>${segs.join('')}<circle cx="${cx}" cy="${cy}" r="34" fill="var(--glass)"/></svg><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;"><div class="donut-total-val">${fmt(total).replace('R$ ','R$')}</div><div class="donut-total-label">total</div></div></div><div class="donut-legend">${legend}</div></div></div>`;
}

// ── CENTRAL DE AJUDA ──
function toggleAjuda(id) {
  const body = document.getElementById('body-' + id);
  const arr  = document.getElementById('arr-'  + id);
  if (!body || !arr) return;
  const isOpen = body.style.display === 'block';
  body.style.display = isOpen ? 'none' : 'block';
  arr.classList.toggle('open', !isOpen);
}

function abrirWhatsApp() {
  const msg = encodeURIComponent('Olá! Preciso de ajuda com o app Fina.');
  window.open('https://wa.me/5588993426933?text=' + msg, '_blank');
}
