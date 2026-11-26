/* SudokuGame — gerador com solução única, anotações, dicas, desfazer e jogo salvo */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const banco = {
  ler(k, padrao) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? padrao; } catch { return padrao; } },
  salvar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } }
};

const NIVEIS = { facil: { nome: 'Fácil', pistas: 40 }, medio: { nome: 'Médio', pistas: 32 }, dificil: { nome: 'Difícil', pistas: 27 }, expert: { nome: 'Expert', pistas: 23 } };
const linha = (i) => Math.floor(i / 9), coluna = (i) => i % 9, caixa = (i) => Math.floor(linha(i) / 3) * 3 + Math.floor(coluna(i) / 3);
const VIZ = Array.from({ length: 81 }, (_, i) => Array.from({ length: 81 }, (_, k) => k).filter((k) => k !== i && (linha(k) === linha(i) || coluna(k) === coluna(i) || caixa(k) === caixa(i))));
const embaralhar = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- Gerador ---------- */
function candidatos(g, i) { const usados = new Set(VIZ[i].map((k) => g[k])); return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => !usados.has(n)); }
function resolver(g, contar = false, limite = 2) {
  // escolhe a casa com menos candidatos (MRV) — rápido o bastante para contar soluções
  let melhor = -1, cands = null;
  for (let i = 0; i < 81; i++) if (!g[i]) { const c = candidatos(g, i); if (!c.length) return 0; if (!cands || c.length < cands.length) { melhor = i; cands = c; if (c.length === 1) break; } }
  if (melhor < 0) return 1;
  let total = 0;
  for (const n of contar ? cands : embaralhar(cands)) {
    g[melhor] = n; total += resolver(g, contar, limite);
    if (!contar && total) return total;
    if (total >= limite) break;
  }
  g[melhor] = 0; return total;
}
function gerar(nivel) {
  // níveis difíceis: algumas tentativas e fica com a que chegou mais perto do alvo de pistas
  let melhor = null;
  for (let t = 0; t < (nivel === 'expert' ? 12 : nivel === 'dificil' ? 4 : 1); t++) {
    const g = gerarUma(nivel), n = g.quebra.filter(Boolean).length;
    if (!melhor || n < melhor.n) melhor = { ...g, n };
    if (n <= NIVEIS[nivel].pistas) break;
  }
  return melhor;
}
function gerarUma(nivel) {
  const sol = Array(81).fill(0); resolver(sol);
  const quebra = [...sol];
  let pistas = 81;
  for (const i of embaralhar([...Array(81).keys()])) {
    if (pistas <= NIVEIS[nivel].pistas) break;
    const v = quebra[i]; quebra[i] = 0;
    if (resolver([...quebra], true) !== 1) quebra[i] = v; else pistas--;
  }
  return { sol, quebra };
}

/* ---------- Estado ---------- */
let jogo = banco.ler('sdk_jogo', null), sel = -1, modoNotas = false, timer = null;
const melhores = banco.ler('sdk_melhores', {});
function novoJogo(nivel) {
  const { sol, quebra } = gerar(nivel);
  jogo = { nivel, sol, fixas: quebra.map(Boolean), valores: [...quebra], notas: Array.from({ length: 81 }, () => []), erros: 0, segundos: 0, dicas: 3, hist: [], fim: false, pausado: false };
  sel = jogo.fixas.indexOf(false); salvar(); montar(); iniciarTimer();
}
const salvar = () => banco.salvar('sdk_jogo', jogo);
function registrar() { jogo.hist.push({ v: [...jogo.valores], n: jogo.notas.map((x) => [...x]) }); if (jogo.hist.length > 80) jogo.hist.shift(); }

function colocar(n) {
  if (!jogo || jogo.fim || jogo.pausado || sel < 0 || jogo.fixas[sel]) return;
  if (jogo.valores[sel] === jogo.sol[sel] && !modoNotas) return; // casa já correta
  registrar();
  if (modoNotas) {
    if (jogo.valores[sel]) return void jogo.hist.pop();
    const ns = jogo.notas[sel]; jogo.notas[sel] = ns.includes(n) ? ns.filter((x) => x !== n) : [...ns, n].sort();
  } else {
    jogo.valores[sel] = n; jogo.notas[sel] = [];
    if (n !== jogo.sol[sel]) {
      jogo.erros++; vibrar(80);
      if (jogo.erros >= 3) toast('3 erros — continue tentando, mas o recorde não conta');
    } else VIZ[sel].forEach((k) => { jogo.notas[k] = jogo.notas[k].filter((x) => x !== n); }); // limpa notas vizinhas
  }
  salvar(); render(); verificarFim();
}
function apagar() {
  if (!jogo || jogo.fim || sel < 0 || jogo.fixas[sel] || (!jogo.valores[sel] && !jogo.notas[sel].length)) return;
  if (jogo.valores[sel] === jogo.sol[sel]) return;
  registrar(); jogo.valores[sel] = 0; jogo.notas[sel] = []; salvar(); render();
}
function desfazer() { if (!jogo?.hist.length || jogo.fim) return; const h = jogo.hist.pop(); jogo.valores = h.v; jogo.notas = h.n; salvar(); render(); }
function dica() {
  if (!jogo || jogo.fim || !jogo.dicas) return;
  let alvo = sel >= 0 && !jogo.fixas[sel] && jogo.valores[sel] !== jogo.sol[sel] ? sel : -1;
  if (alvo < 0) { // casa vazia com menos candidatos
    const vazias = jogo.valores.map((v, i) => (v === jogo.sol[i] ? -1 : i)).filter((i) => i >= 0);
    alvo = vazias.sort((a, b) => candidatos(jogo.valores, a).length - candidatos(jogo.valores, b).length)[0];
  }
  if (alvo === undefined) return;
  registrar(); jogo.valores[alvo] = jogo.sol[alvo]; jogo.notas[alvo] = []; jogo.dicas--;
  VIZ[alvo].forEach((k) => { jogo.notas[k] = jogo.notas[k].filter((x) => x !== jogo.sol[alvo]); });
  sel = alvo; salvar(); render(); cels[alvo].classList.add('dica-anim'); setTimeout(() => cels[alvo]?.classList.remove('dica-anim'), 1000);
  verificarFim();
}
function verificarFim() {
  if (!jogo.valores.every((v, i) => v === jogo.sol[i])) return;
  jogo.fim = true; clearInterval(timer);
  const t = jogo.segundos, rec = melhores[jogo.nivel];
  let msg = `${NIVEIS[jogo.nivel].nome} em ${fmt(t)} · ${jogo.erros} erro${jogo.erros === 1 ? '' : 's'}`;
  if (jogo.erros < 3 && (rec == null || t < rec)) { melhores[jogo.nivel] = t; banco.salvar('sdk_melhores', melhores); msg += ' · novo recorde!'; }
  $('#vitoria-txt').textContent = msg; salvar(); render();
  cels.forEach((c, i) => setTimeout(() => c.classList.add('dica-anim'), (linha(i) + coluna(i)) * 40));
  setTimeout(() => { $('#vitoria').hidden = false; }, 900);
}

/* ---------- Timer ---------- */
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
function iniciarTimer() {
  clearInterval(timer);
  timer = setInterval(() => { if (!jogo || jogo.fim || jogo.pausado) return; jogo.segundos++; $('#tempo').textContent = fmt(jogo.segundos); if (jogo.segundos % 5 === 0) salvar(); }, 1000);
}
function pausar(on = !jogo.pausado) { if (!jogo || jogo.fim) return; jogo.pausado = on; $('#cortina').hidden = !on; $('#pausa').textContent = on ? '▶' : '❚❚'; salvar(); }

/* ---------- Tela ---------- */
let cels = [];
function montar() {
  $('#grade').innerHTML = Array.from({ length: 81 }, (_, i) => `<button class="cel" data-i="${i}" role="gridcell" tabindex="${i === sel ? 0 : -1}"></button>`).join('');
  cels = $$('.cel');
  $('#teclado').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="tecla" data-n="${n}">${n}<small></small></button>`).join('');
  $('#vitoria').hidden = true; $('#cortina').hidden = !jogo.pausado; $('#tempo').textContent = fmt(jogo.segundos);
  render();
}
function render() {
  const vSel = sel >= 0 ? jogo.valores[sel] : 0;
  cels.forEach((c, i) => {
    const v = jogo.valores[i];
    const conflito = v && VIZ[i].some((k) => jogo.valores[k] === v);
    c.className = 'cel' + (jogo.fixas[i] ? ' fixa' : '') + (i === sel ? ' sel' : '') +
      (sel >= 0 && i !== sel && (linha(i) === linha(sel) || coluna(i) === coluna(sel) || caixa(i) === caixa(sel)) ? ' regiao' : '') +
      (vSel && v === vSel && i !== sel ? ' mesmo' : '') + (v && !jogo.fixas[i] && v !== jogo.sol[i] ? ' erro' : '') + (conflito && !jogo.fixas[i] ? ' conflito' : '');
    c.tabIndex = i === sel ? 0 : -1;
    c.innerHTML = v ? v : jogo.notas[i].length ? `<span class="notas">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<span class="${n === vSel ? 'match' : ''}">${jogo.notas[i].includes(n) ? n : ''}</span>`).join('')}</span>` : '';
    c.setAttribute('aria-label', `Linha ${linha(i) + 1}, coluna ${coluna(i) + 1}: ${v || 'vazia'}${jogo.fixas[i] ? ' (fixa)' : ''}`);
  });
  // quantos de cada número ainda faltam
  $$('.tecla').forEach((t) => {
    const n = +t.dataset.n, falta = 9 - jogo.valores.filter((v, i) => v === n && v === jogo.sol[i]).length;
    t.querySelector('small').textContent = falta; t.disabled = falta === 0;
  });
  $('#erros').textContent = `${jogo.erros}/3`; $('#erros').style.color = jogo.erros >= 3 ? 'var(--vermelho)' : '';
  $('#nivel-tag').textContent = NIVEIS[jogo.nivel].nome;
  $('#dicas-rest').textContent = jogo.dicas; $('#dica').disabled = !jogo.dicas || jogo.fim;
  $('#desfazer').disabled = !jogo.hist.length || jogo.fim;
  $('#notas').setAttribute('aria-pressed', modoNotas); $('#notas-on').textContent = modoNotas ? 'on' : 'off';
  $('#melhores').textContent = Object.keys(NIVEIS).filter((k) => melhores[k] != null).map((k) => `${NIVEIS[k].nome}: ${fmt(melhores[k])}`).join(' · ').replace(/^(.)/, 'Melhores tempos — $1');
}
function selecionar(i, foco = true) { sel = i; render(); if (foco) cels[i].focus(); }

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); }
const vibrar = (p) => { try { navigator.vibrate?.(p); } catch { /* sem vibração */ } };

/* ---------- Eventos ---------- */
$('#grade').addEventListener('click', (e) => { const c = e.target.closest('.cel'); if (c) selecionar(+c.dataset.i); });
$('#teclado').addEventListener('click', (e) => { const t = e.target.closest('.tecla'); if (t) colocar(+t.dataset.n); });
document.addEventListener('keydown', (e) => {
  if (!jogo || e.target.closest('select') || e.ctrlKey && e.key !== 'z' || e.metaKey && e.key !== 'z') return;
  if (/^[1-9]$/.test(e.key)) { e.preventDefault(); colocar(+e.key); }
  else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { e.preventDefault(); apagar(); }
  else if (e.key === 'n' || e.key === 'N') { modoNotas = !modoNotas; render(); }
  else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); desfazer(); }
  else if (e.key.startsWith('Arrow') && sel >= 0) {
    e.preventDefault();
    const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    let n = sel + d; if (e.key === 'ArrowLeft' && coluna(sel) === 0) n = sel + 8; if (e.key === 'ArrowRight' && coluna(sel) === 8) n = sel - 8;
    selecionar((n + 81) % 81);
  }
});
$('#apagar').addEventListener('click', apagar);
$('#desfazer').addEventListener('click', desfazer);
$('#notas').addEventListener('click', () => { modoNotas = !modoNotas; render(); });
$('#dica').addEventListener('click', dica);
$('#pausa').addEventListener('click', () => pausar());
$('#retomar').addEventListener('click', () => pausar(false));
$('#de-novo').addEventListener('click', () => novoJogo(jogo.nivel));
let novoT;
$('#novo').addEventListener('click', (e) => {
  const b = e.currentTarget, emAndamento = jogo && !jogo.fim && jogo.valores.some((v, i) => v && !jogo.fixas[i]);
  if (emAndamento && !b.classList.contains('confirmar')) { b.classList.add('confirmar'); b.textContent = 'Abandonar?'; novoT = setTimeout(() => { b.classList.remove('confirmar'); b.textContent = 'Gerar'; }, 3000); return; }
  clearTimeout(novoT); b.classList.remove('confirmar'); b.textContent = 'Gerar';
  banco.salvar('sdk_nivel', $('#nivel').value); novoJogo($('#nivel').value);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && jogo && !jogo.fim) pausar(true); });

$('#nivel').value = banco.ler('sdk_nivel', 'medio');
if (jogo?.sol?.length === 81) { sel = jogo.fixas.indexOf(false); montar(); iniciarTimer(); } else novoJogo($('#nivel').value);
