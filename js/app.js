// =============================================================
// app.js — Her şeyi birbirine bağlayan ana dosya
// -------------------------------------------------------------
// Akış: niyet yaz → /api/intent → tarif (JSON) → şema kontrolü
//       → önizleme kutusu → "Saklayayım mı?" → Evet: tuvale sabitle
// =============================================================

import { initClockFromUrl, now, todayStr } from './clock.js';
import { normalizeUser, getSession, setSession, clearSession, loadCanvas, saveCanvas } from './store.js';
import { askForBox, UserFacingError, isMockMode } from './llm.js';
import { renderBlocks } from './render.js';
import { describeTarif, describeStyle } from './describe.js';
import { suggestFor } from './maturity.js';
import { fitHeight } from './layout.js';
import { stampDaily } from './daily.js';
import { rollCounters } from './period.js';
import { LIMITS } from './schema.js';
import { resolveStyle, cardVars, decorPath, canvasTheme } from './style.js';

initClockFromUrl(location.search);

const $ = (sel) => document.querySelector(sel);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

// ---------- durum ----------
let user = null;
let data = { items: [], dismissed: {}, theme: null };
let grid = null;
const cards = new Map(); // kutu id → kart nesnesi
let preview = null;      // { kind: 'create'|'update', card, tarif, itemId? }
let target = null;       // düzenlenmek üzere seçilen kutu id'si
let pendingClarify = null; // { intent, question }
let busy = false;

// =============================================================
// GİRİŞ (Z1)
// =============================================================
function start() {
  const session = getSession();
  const u = session && normalizeUser(session);
  if (u) openCanvas(u);
  else showLogin();
}

function showLogin() {
  $('#login-view').hidden = false;
  $('#app-view').hidden = true;
  $('#login-form').onsubmit = (e) => {
    e.preventDefault();
    const u = normalizeUser($('#username').value);
    if (!u) {
      $('#login-error').textContent = 'Kullanıcı adı 2-24 karakter olmalı (harf, rakam, . _ -).';
      return;
    }
    setSession(u);
    openCanvas(u);
  };
  $('#username').focus();
}

function openCanvas(u) {
  user = u;
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;
  $('#who').textContent = u;
  $('#mock-badge').hidden = !isMockMode();
  $('#logout').onclick = () => { clearSession(); location.reload(); };

  const loaded = loadCanvas(u);
  data = { items: loaded.items, dismissed: loaded.dismissed, theme: loaded.theme };
  loaded.problems.forEach((p) => toast(p));

  grid = GridStack.init({
    column: 12,
    cellHeight: 80,
    margin: 6,
    float: true,
    animate: true,
    draggable: { handle: '.card-head' },
    resizable: { handles: 'se' },
    columnOpts: { breakpoints: [{ w: 640, c: 1 }] },
  }, '#grid');

  // Z5 + Z7: taşıma/boyutlandırma sonrası yeni yerleri kaydet
  grid.on('change', (_e, nodes) => {
    if (grid.getColumn() !== 12) return; // telefonda tek sütun görünümü kalıcı düzeni bozmasın
    let touched = false;
    for (const n of nodes || []) {
      const it = data.items.find((x) => x.id === n.id);
      if (it) { Object.assign(it, { x: n.x, y: n.y, w: n.w, h: n.h }); touched = true; }
    }
    if (touched) persist();
  });

  grid.batchUpdate();
  data.items.forEach((it) => mountCard(it));
  grid.batchUpdate(false);

  setupComposer();
  updateEmptyHint();
  applyCanvasTheme();
  setInterval(tickAll, 1000);
  tickAll();
}

function persist() {
  if (!saveCanvas(user, data)) toast('Tuval kaydedilemedi (tarayıcı depolaması dolu ya da kapalı olabilir).');
  applyCanvasTheme();
}

// Tuval arkaplanı: kutulardan renk alarak gelişir (ya da kullanıcının seçtiği tema)
let themePreview = null;
function applyCanvasTheme() {
  const th = canvasTheme(data.items, now(), themePreview ?? data.theme);
  const wrap = $('.canvas-wrap');
  wrap.style.background = th.background;
  wrap.classList.toggle('canvas-dark', th.dark);
  wrap.dataset.stage = String(th.stage);
  $('#theme-chip').textContent = `🎨 ${th.label}`;
}

// Kutulara gönderilen kısa görünüm özeti (yeni kutu onların aynısı olmasın)
function canvasSummary(exceptId) {
  return data.items.filter((it) => it.id !== exceptId).slice(0, 30).map((it) => {
    const st = resolveStyle(it.tarif);
    return { title: it.tarif.title.slice(0, 40), hue: st.hue, surface: st.surface, shape: st.shape };
  });
}

function previewTheme(theme) {
  themePreview = theme.auto ? { auto: true } : theme;
  applyCanvasTheme();
  setStatus(theme.auto ? 'Arkaplan yine kutularından renk alacak. Böyle kalsın mı?' : 'Yeni arkaplan önizlemede. Saklayayım mı?', 'question', [
    ['Evet', () => { data.theme = theme.auto ? null : theme; themePreview = null; persist(); setStatus('Arkaplan kaydedildi.', 'ok'); }],
    ['Hayır', () => { themePreview = null; applyCanvasTheme(); setStatus('Arkaplanı eski haline getirdim.', 'info'); }],
  ]);
}

// =============================================================
// KART (bir kutunun ekrandaki hali)
// =============================================================
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function createCard(id) {
  const item = el('div', 'grid-stack-item');
  item.setAttribute('gs-id', id);
  const content = el('div', 'grid-stack-item-content card');
  const inner = el('div', 'card-inner');
  const front = el('div', 'card-face card-front');
  const back = el('div', 'card-face card-back');
  const bar = el('div', 'card-bar');
  const decor = el('div', 'card-decor');
  bar.hidden = true;
  inner.append(front, back);
  content.append(decor, inner, bar);
  item.append(content);

  let renderer = null;
  const card = {
    id,
    el: item,
    barKind: null, // 'preview' | 'suggest' | null

    render(tarif, { previewMode = false } = {}) {
      const st = resolveStyle(tarif);
      content.className = `grid-stack-item-content card shape-${st.shape} surface-${st.surface} mood-${st.mood}${previewMode ? ' is-preview' : ''}${target === id ? ' is-target' : ''}`;
      Object.entries(cardVars(st)).forEach(([k, v]) => content.style.setProperty(k, v));
      item.classList.toggle('clip-shape', st.shape === 'kesik' || st.shape === 'bilet');
      decor.replaceChildren();
      if (st.decor === 'emoji') {
        decor.className = 'card-decor decor-emoji';
        decor.textContent = tarif.emoji ?? '';
      } else if (decorPath(st.decor)) {
        decor.className = `card-decor decor-${st.decor}`;
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', decorPath(st.decor));
        svg.append(path);
        decor.append(svg);
      } else {
        decor.className = 'card-decor';
      }

      // ön yüz
      const head = el('div', 'card-head');
      head.append(el('span', 'card-emoji', tarif.emoji ?? '▫️'), el('span', 'card-title', tarif.title));
      if (!previewMode) {
        const actions = el('div', 'card-actions');
        actions.append(
          button('✎', 'Bu kutuyu iyileştir', () => setTarget(id)),
          button('⟲', 'Kutuyu çevir: tarifi göster', () => item.classList.toggle('flipped')),
          button('🗑', 'Kutuyu sil', () => deleteItem(id)),
        );
        head.append(actions);
      } else {
        head.append(el('span', 'preview-tag', 'önizleme'));
      }
      renderer = renderBlocks(tarif, {
        interactive: !previewMode,
        onState: (t, opts) => onItemState(id, t, opts),
      });
      front.replaceChildren(head, renderer.el);

      // arka yüz: tarif (tersine mühendislik)
      card.renderBack(tarif);

      renderer.tick(now());
    },

    renderBack(tarif) {
      const st = resolveStyle(tarif);
      const bhead = el('div', 'card-head');
      bhead.append(el('span', 'card-title', 'Bu kutunun tarifi'));
      const flipBack = el('div', 'card-actions');
      flipBack.append(button('⟲', 'Ön yüze dön', () => item.classList.remove('flipped')));
      bhead.append(flipBack);
      const lines = describeTarif(tarif);
      const intro = el('p', 'back-intro', lines[0]);
      const ol = el('ol', 'back-list');
      lines.slice(1).forEach((l) => ol.append(el('li', null, l.replace(/^\d+\.\s*/, ''))));
      const look = el('p', 'back-look', describeStyle(st));
      const details = el('details', 'back-json');
      details.append(el('summary', null, 'Yapay zekânın yazdığı JSON'), el('pre', null, JSON.stringify(tarif, null, 2)));
      back.replaceChildren(bhead, intro, ol, look, details);
    },

    tick(t) { renderer?.tick(t); },

    showBar(kind, text, yesLabel, noLabel, onYes, onNo) {
      card.barKind = kind;
      bar.className = `card-bar bar-${kind}`;
      const yes = button(yesLabel, yesLabel, onYes, 'bar-yes');
      const no = button(noLabel, noLabel, onNo, 'bar-no');
      bar.replaceChildren(el('span', 'bar-text', text), yes, no);
      bar.hidden = false;
    },

    hideBar() {
      card.barKind = null;
      bar.hidden = true;
      bar.replaceChildren();
    },
  };
  return card;
}

function button(label, title, onClick, cls = 'icon-btn') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.onclick = (e) => { e.stopPropagation(); onClick(); };
  return b;
}

function mountCard(it) {
  const card = createCard(it.id);
  card.render(it.tarif);
  grid.makeWidget(card.el, { x: it.x, y: it.y, w: it.w, h: it.h, id: it.id });
  cards.set(it.id, card);
  return card;
}

// Sayaç artırma, madde işaretleme gibi etkileşimler tarifi günceller
function onItemState(id, tarif, { inPlace = false } = {}) {
  const it = data.items.find((x) => x.id === id);
  if (!it) return;
  it.tarif = tarif;
  persist();
  const card = cards.get(id);
  if (inPlace) { card?.renderBack(tarif); card?.tick(now()); return; }
  card?.render(tarif);
}

// Tuval şu an 12 sütunlu mu (masaüstü), yoksa tek sütun mu (telefon)?
const isWide = () => grid.getColumn() === 12;

// Kullanıcı kutuyu elle boyutlandırmış olabilir: modele tarifteki değil, ekrandaki boyu gönder
function withRealSize(it) {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  return { ...it.tarif, w: clamp(it.w, LIMITS.wMin, LIMITS.wMax), h: clamp(it.h, LIMITS.hMin, LIMITS.hMax) };
}

// 12 sütunlu düzende w×h'lik ilk boş yer (yukarıdan aşağı, soldan sağa)
function freeSpot(w, h) {
  const hits = (x, y) => data.items.some((o) => x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y);
  for (let y = 0; ; y++) for (let x = 0; x + w <= 12; x++) if (!hits(x, y)) return { x, y };
}

// =============================================================
// ÖNİZLEME VE ONAY (Z3, Z4)
// =============================================================
function showCreatePreview(tarif) {
  const card = createCard(`preview-${uid()}`);
  card.render(tarif, { previewMode: true });
  // Önizlemede altta onay çubuğu var; içerik sığsın diye geçici olarak 1 satır uzun
  grid.makeWidget(card.el, { w: tarif.w, h: Math.min(tarif.h + 1, 7), autoPosition: true, id: card.id });
  preview = { kind: 'create', card, tarif };
  card.showBar('preview', 'Saklayayım mı?', 'Evet', 'Hayır', acceptPreview, rejectPreview);
  card.el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  updateEmptyHint();
  setStatus('Önizleme hazır. Beğendiysen “Evet” de.', 'info');
}

function showUpdatePreview(itemId, tarif) {
  const card = cards.get(itemId);
  const it = data.items.find((x) => x.id === itemId);
  if (!card || !it) return;
  card.el.classList.remove('flipped');
  card.render(tarif, { previewMode: true });
  // Modele kutunun ekrandaki gerçek boyu gitti; dönen w/h de gerçek boydur ("küçült" gerçekten küçültür)
  if (tarif.w !== it.w || tarif.h !== it.h) grid.update(card.el, isWide() ? { w: tarif.w, h: tarif.h } : { h: tarif.h });
  preview = { kind: 'update', card, tarif, itemId };
  card.showBar('preview', 'Bu değişikliği saklayayım mı?', 'Evet', 'Hayır', acceptPreview, rejectPreview);
  setStatus('Değişiklik önizlemede. Beğendiysen “Evet” de.', 'info');
}

function acceptPreview() {
  if (!preview) return;
  if (preview.kind === 'create') {
    const n = preview.card.el.gridstackNode ?? {};
    const h = n.h === Math.min(preview.tarif.h + 1, 7) ? preview.tarif.h : (n.h ?? preview.tarif.h); // kullanıcı boyutlandırmadıysa asıl boy
    const it = { id: uid(), x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? preview.tarif.w, h, tarif: preview.tarif };
    // Telefonda tuval tek sütun: oradaki genişliği (1) kaydetmeyiz, masaüstü için boş yer hesaplarız
    if (!isWide()) Object.assign(it, freeSpot(preview.tarif.w, h), { w: preview.tarif.w });
    grid.removeWidget(preview.card.el, true, false);
    data.items.push(it);
    mountCard(it);
    setStatus('Kutu tuvale sabitlendi.', 'ok');
  } else {
    const it = data.items.find((x) => x.id === preview.itemId);
    if (it) {
      const n = preview.card.el.gridstackNode ?? {};
      it.tarif = preview.tarif;
      Object.assign(it, isWide() ? { x: n.x ?? it.x, y: n.y ?? it.y, w: n.w ?? it.w, h: n.h ?? it.h } : { w: preview.tarif.w, h: preview.tarif.h });
      preview.card.hideBar();
      preview.card.render(it.tarif);
    }
    setStatus('Kutu güncellendi.', 'ok');
  }
  preview = null;
  clearTarget();
  persist();
  updateEmptyHint();
}

function rejectPreview() {
  if (!preview) return;
  if (preview.kind === 'create') {
    grid.removeWidget(preview.card.el, true, false);
    setStatus('Tamam, o kutuyu attım. İstersen farklı anlat.', 'info');
  } else {
    const it = data.items.find((x) => x.id === preview.itemId);
    preview.card.hideBar();
    if (it) {
      preview.card.render(it.tarif);
      grid.update(preview.card.el, isWide() ? { w: it.w, h: it.h } : { h: it.h });
    }
    setStatus('Değişikliği uygulamadım, kutu eski halinde.', 'info');
  }
  preview = null;
  updateEmptyHint();
}

// =============================================================
// DÜZENLE VE SİL (Z6)
// =============================================================
function setTarget(id) {
  const it = data.items.find((x) => x.id === id);
  if (!it) return;
  target = id;
  pendingClarify = null;
  $('#target-chip').hidden = false;
  $('#target-name').textContent = it.tarif.title;
  $('#intent').placeholder = `“${it.tarif.title}” kutusunu nasıl değiştireyim? (örn. ilerleme çubuğu ekle, büyüt)`;
  cards.forEach((c, cid) => c.el.querySelector('.card')?.classList.toggle('is-target', cid === id));
  $('#intent').focus();
}

function clearTarget() {
  target = null;
  $('#target-chip').hidden = true;
  $('#intent').placeholder = defaultPlaceholder();
  cards.forEach((c) => c.el.querySelector('.card')?.classList.remove('is-target'));
}

function deleteItem(id) {
  if (preview?.itemId === id) rejectPreview();
  const idx = data.items.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const [removed] = data.items.splice(idx, 1);
  const card = cards.get(id);
  if (card) grid.removeWidget(card.el, true, false);
  cards.delete(id);
  if (target === id) clearTarget();
  persist();
  updateEmptyHint();
  toast(`“${removed.tarif.title}” silindi.`, 'Geri al', () => {
    data.items.push(removed);
    mountCard(removed);
    persist();
    updateEmptyHint();
  });
}

// =============================================================
// NİYET GÖNDERME
// =============================================================
const defaultPlaceholder = () => 'Ne görmek istersin?';

function setupComposer() {
  const form = $('#composer');
  const ta = $('#intent');
  ta.placeholder = defaultPlaceholder();
  form.onsubmit = (e) => { e.preventDefault(); submit(ta.value); };
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(ta.value); }
  });
  $('#target-clear').onclick = clearTarget;
  setupVoice();
}

async function submit(raw, { forceTarget } = {}) {
  const text = String(raw ?? '').trim();
  if (!text || busy) return;
  if (preview || themePreview) {
    setStatus(preview ? 'Önce önizlemedeki kutu için “Evet” ya da “Hayır” de.' : 'Önce arkaplan önizlemesi için “Evet” ya da “Hayır” de.', 'error');
    return;
  }

  const targetId = forceTarget ?? target;
  const it = targetId ? data.items.find((x) => x.id === targetId) : null;
  let intent = text;
  if (pendingClarify && !it) intent = `${pendingClarify.intent}\n(Soru: ${pendingClarify.question} Cevap: ${text})`;

  setBusy(true);
  setStatus(it ? 'Kutu düzenleniyor…' : 'Kutu kuruluyor…', 'loading');
  let env;
  try {
    env = await askForBox({ intent, widget: it ? withRealSize(it) : undefined, canvas: canvasSummary(it?.id) });
  } catch (e) {
    setStatus(e instanceof UserFacingError ? e.message : 'Beklenmeyen bir hata oldu. Sayfa çalışmaya devam ediyor; tekrar dener misin?', 'error');
    if (!(e instanceof UserFacingError)) console.error(e);
    return;
  } finally {
    setBusy(false);
  }

  $('#intent').value = '';
  switch (env.action) {
    case 'clarify':
      pendingClarify = { intent, question: env.question };
      setStatus(env.question, 'question');
      $('#intent').placeholder = 'Cevabını yaz…';
      $('#intent').focus();
      break;
    case 'reject':
      pendingClarify = null;
      setStatus(env.message, 'info');
      break;
    case 'theme':
      pendingClarify = null;
      previewTheme(env.theme);
      break;
    case 'update':
    case 'create':
    default: {
      pendingClarify = null;
      if (!target) $('#intent').placeholder = defaultPlaceholder();
      // içerik sığsın (örtük kahin: taşma olmasın) + günlük destenin başlangıcını biz basarız
      const tarif = rollCounters(stampDaily(fitHeight(env.widget), it?.tarif, todayStr()), todayStr());
      if (it) showUpdatePreview(it.id, tarif);
      else showCreatePreview(tarif);
    }
  }
}

function setBusy(b) {
  busy = b;
  $('#send').disabled = b;
  $('#composer').classList.toggle('busy', b);
}

function setStatus(text, kind = 'info', actions = []) {
  const s = $('#status');
  s.replaceChildren(el('span', null, text));
  actions.forEach(([label, fn], i) => {
    const b = el('button', i === 0 ? 'bar-yes' : 'bar-no', label);
    b.type = 'button';
    b.onclick = () => fn();
    s.append(b);
  });
  s.className = `status status-${kind}${actions.length ? ' has-actions' : ''}`;
  s.hidden = !text;
}

// İsteğe bağlı: sesle söyleme (Web Speech API, destekleyen tarayıcılarda)
function setupVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $('#mic');
  if (!SR) { mic.hidden = true; return; }
  mic.hidden = false;
  let rec = null;
  mic.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = 'tr-TR';
    rec.interimResults = true;
    mic.classList.add('listening');
    rec.onresult = (e) => {
      $('#intent').value = Array.from(e.results).map((r) => r[0].transcript).join(' ');
    };
    rec.onerror = () => setStatus('Ses alınamadı. Mikrofon izni verdiğinden emin ol ya da yazarak dene.', 'error');
    rec.onend = () => { mic.classList.remove('listening'); rec = null; };
    rec.start();
  };
}

// =============================================================
// SAAT VE OLGUNLAŞMA ÖNERİLERİ
// =============================================================
let lastThemeMinute = -1;
function tickAll() {
  const t = now();
  const minute = Math.floor(t / 60000);
  if (minute !== lastThemeMinute) { lastThemeMinute = minute; if (grid) applyCanvasTheme(); }
  cards.forEach((c) => c.tick(t));
  if (preview || busy) return;
  for (const it of data.items) {
    const card = cards.get(it.id);
    const rolled = rollCounters(it.tarif, todayStr(t)); // yeni gün/hafta: sayaç sıfırdan
    if (rolled !== it.tarif) onItemState(it.id, rolled);
    if (!card || card.barKind) continue;
    const s = suggestFor(it.tarif, t);
    if (!s || (data.dismissed[it.id] || []).includes(s.key)) continue;
    card.showBar('suggest', `💡 ${s.text}`, 'Evet', 'Şimdilik hayır',
      () => { card.hideBar(); submit(s.intent, { forceTarget: it.id }); },
      () => {
        card.hideBar();
        (data.dismissed[it.id] ||= []).push(s.key);
        persist();
      });
  }
}

// =============================================================
// YARDIMCILAR
// =============================================================
function updateEmptyHint() {
  $('#empty-hint').hidden = data.items.length > 0 || !!preview;
}

function toast(text, actionLabel, onAction) {
  const t = el('div', 'toast');
  t.append(el('span', null, text));
  if (actionLabel) {
    const b = el('button', 'toast-btn', actionLabel);
    b.type = 'button';
    b.onclick = () => { onAction(); t.remove(); };
    t.append(b);
  }
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 7000);
}

// Z9: Yakalanmamış hata olsa bile sayfa beyaza dönmez, kullanıcı bilgilendirilir
window.addEventListener('error', (e) => { console.error(e.error || e.message); toast('Bir şeyler ters gitti ama sayfa çalışmaya devam ediyor.'); });
window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast('Bir işlem tamamlanamadı. Tekrar dener misin?'); });

start();
