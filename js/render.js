// =============================================================
// render.js — Tarifi ekrana çizen HAZIR yapı taşları
// -------------------------------------------------------------
// LLM'in yazdığı JSON burada DOM'a dönüşür. Hiçbir yerde
// innerHTML kullanılmaz; metinler textContent ile basılır.
// Böylece LLM çıktısı sayfaya kod sokamaz (XSS yok).
// =============================================================

import { isSafeUrl } from './schema.js';
import { deckState, verifyUrl } from './daily.js';
import { todayStr } from './clock.js';

function h(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- hesaplamalar (saf, test edilebilir) ----------
export function progressRatio(block, blocks, nowMs) {
  if (block.of !== undefined) {
    const ref = blocks.find((b) => b.id === block.of);
    if (!ref) return 0;
    if (ref.type === 'counter') {
      const min = ref.min ?? 0;
      return clamp01((ref.value - min) / (ref.max - min));
    }
    if (ref.type === 'checklist') {
      return ref.items.length ? ref.items.filter((i) => i.done).length / ref.items.length : 0;
    }
    return 0;
  }
  const from = new Date(block.from).getTime();
  const to = new Date(block.to).getTime();
  return clamp01((nowMs - from) / (to - from));
}

export function countdownParts(targetIso, nowMs) {
  let diff = Math.floor((new Date(targetIso).getTime() - nowMs) / 1000);
  if (diff <= 0) return null;
  const d = Math.floor(diff / 86400); diff -= d * 86400;
  const hh = Math.floor(diff / 3600); diff -= hh * 3600;
  const mm = Math.floor(diff / 60);
  const ss = diff - mm * 60;
  return { d, hh, mm, ss };
}

const clamp01 = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);

// ---------- hava durumu (Open-Meteo, anahtarsız) ----------
const WMO = [
  [[0], '☀️', 'Açık'], [[1, 2], '🌤️', 'Az bulutlu'], [[3], '☁️', 'Bulutlu'], [[45, 48], '🌫️', 'Sisli'],
  [[51, 53, 55, 56, 57], '🌦️', 'Çisenti'], [[61, 63, 65, 66, 67, 80, 81, 82], '🌧️', 'Yağmurlu'],
  [[71, 73, 75, 77, 85, 86], '🌨️', 'Karlı'], [[95, 96, 99], '⛈️', 'Fırtınalı'],
];
const weatherCache = new Map(); // şehir → { t, value }

async function fetchJson(url, ms = 8000) {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

// Yedek servis: MET Norway (anahtarsız). Sembol adları "lightrain_day" gibi gelir.
const MET = [
  [/thunder/, '⛈️', 'Fırtınalı'], [/snow|sleet/, '🌨️', 'Karlı'], [/rain/, '🌧️', 'Yağmurlu'], [/fog/, '🌫️', 'Sisli'],
  [/partlycloudy|fair/, '🌤️', 'Az bulutlu'], [/cloudy/, '☁️', 'Bulutlu'], [/clearsky/, '☀️', 'Açık'],
];

export function parseMet(json) {
  const now = json.properties.timeseries[0].data;
  const symbol = (now.next_1_hours ?? now.next_6_hours)?.summary?.symbol_code ?? '';
  const [, icon, desc] = MET.find(([re]) => re.test(symbol)) ?? [null, '🌡️', ''];
  return { temp: Math.round(now.instant.details.air_temperature), icon, desc };
}

async function getWeather(city) {
  const hit = weatherCache.get(city);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return hit.value;
  const geo = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=tr&name=${encodeURIComponent(city)}`);
  const place = geo?.results?.[0];
  if (!place) throw new Error('şehir bulunamadı');
  let w;
  try {
    const fc = await fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`, 4000);
    const [, icon, desc] = WMO.find(([codes]) => codes.includes(fc.current.weather_code)) ?? [null, '🌡️', ''];
    w = { temp: Math.round(fc.current.temperature_2m), icon, desc };
  } catch {
    w = parseMet(await fetchJson(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${place.latitude.toFixed(3)}&lon=${place.longitude.toFixed(3)}`));
  }
  const value = { ...w, place: place.name };
  weatherCache.set(city, { t: Date.now(), value });
  return value;
}

// ---------- tek tek yapı taşları ----------
// Her biri { el, tick? } döndürür. tick(now) saniyede bir çağrılır.
const BUILDERS = {
  text(b) {
    return { el: h('p', `blk-text size-${b.size ?? 'm'}`, b.text) };
  },

  counter(b, ctx) {
    const el = h('div', 'blk-counter');
    el.append(h('span', 'blk-label', b.label));
    const row = h('div', 'counter-row');
    const minus = h('button', 'icon-btn', '−');
    const val = h('span', 'counter-value');
    const show = (c) => { val.textContent = `${c.value}${Number.isInteger(c.max) ? ' / ' + c.max : ''}${c.unit ? ' ' + c.unit : ''}`; };
    show(b);
    const plus = h('button', 'icon-btn', '+');
    minus.type = plus.type = 'button';
    minus.setAttribute('aria-label', `${b.label} azalt`);
    plus.setAttribute('aria-label', `${b.label} artır`);
    const change = (dir) => {
      const t = clone(ctx.tarif);
      const blk = t.blocks[ctx.index];
      let v = blk.value + dir * blk.step;
      if (Number.isInteger(blk.min)) v = Math.max(blk.min, v);
      if (Number.isInteger(blk.max)) v = Math.min(blk.max, v);
      // inPlace: kart yeniden kurulmaz; hızlı basışlar ve klavye odağı kaybolmaz
      if (v !== blk.value) { blk.value = v; ctx.tarif = t; show(blk); ctx.onState(t, { inPlace: true }); }
    };
    minus.onclick = () => change(-1);
    plus.onclick = () => change(1);
    if (!ctx.interactive) minus.disabled = plus.disabled = true;
    row.append(minus, val, plus);
    el.append(row);
    return { el };
  },

  countdown(b) {
    const el = h('div', 'blk-countdown');
    el.append(h('span', 'blk-label', b.label));
    const big = h('div', 'cd-big');
    const small = h('div', 'cd-small');
    el.append(big, small);
    const tick = (now) => {
      const p = countdownParts(b.target, now);
      if (!p) { big.textContent = 'Zamanı geldi'; small.textContent = ''; el.classList.add('done'); return; }
      big.textContent = p.d > 0 ? `${p.d} gün` : `${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}:${String(p.ss).padStart(2, '0')}`;
      small.textContent = p.d > 0 ? `${p.hh} sa ${p.mm} dk ${p.ss} sn` : 'kaldı';
    };
    return { el, tick };
  },

  progress(b, ctx) {
    const el = h('div', 'blk-progress');
    const top = h('div', 'progress-top');
    const pct = h('span', 'progress-pct');
    top.append(h('span', 'blk-label', b.label ?? 'İlerleme'), pct);
    const bar = h('div', 'progress-bar');
    const fill = h('div', 'progress-fill');
    bar.append(fill);
    bar.setAttribute('role', 'progressbar');
    el.append(top, bar);
    const tick = (now) => {
      const r = progressRatio(b, ctx.tarif.blocks, now);
      fill.style.width = `${(r * 100).toFixed(1)}%`;
      pct.textContent = `%${Math.round(r * 100)}`;
      bar.setAttribute('aria-valuenow', String(Math.round(r * 100)));
    };
    return { el, tick };
  },

  checklist(b, ctx) {
    const el = h('div', 'blk-checklist');
    const ul = h('ul');
    b.items.forEach((it, j) => {
      const li = h('li', it.done ? 'done' : '');
      const label = h('label');
      const cb = h('input');
      cb.type = 'checkbox';
      cb.checked = it.done;
      cb.disabled = !ctx.interactive;
      cb.onchange = () => {
        const t = clone(ctx.tarif);
        t.blocks[ctx.index].items[j].done = cb.checked;
        ctx.onState(t);
      };
      label.append(cb, h('span', null, it.text));
      li.append(label);
      if (ctx.interactive) {
        const del = h('button', 'mini-x', '×');
        del.type = 'button';
        del.title = 'Maddeyi kaldır';
        del.onclick = () => {
          const t = clone(ctx.tarif);
          t.blocks[ctx.index].items.splice(j, 1);
          ctx.onState(t);
        };
        li.append(del);
      }
      ul.append(li);
    });
    el.append(ul);
    if (ctx.interactive && b.items.length < 20) {
      const form = h('form', 'add-item');
      const inp = h('input');
      inp.placeholder = '+ madde ekle';
      inp.maxLength = 120;
      form.append(inp);
      form.onsubmit = (e) => {
        e.preventDefault();
        const text = inp.value.trim();
        if (!text) return;
        const t = clone(ctx.tarif);
        t.blocks[ctx.index].items.push({ text, done: false });
        ctx.onState(t);
      };
      el.append(form);
    }
    return { el };
  },

  link(b) {
    const el = h('div', 'blk-link');
    if (isSafeUrl(b.url)) {
      const a = h('a', null, `${b.label} ↗`);
      a.href = b.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      el.append(a);
    } else {
      el.append(h('span', 'muted', 'Güvensiz bağlantı gösterilmedi'));
    }
    return { el };
  },

  clock(b) {
    const el = h('div', 'blk-clock');
    if (b.label) el.append(h('span', 'blk-label', b.label));
    const time = h('div', 'clock-time');
    const date = h('div', 'clock-date');
    el.append(time, date);
    const fmtT = new Intl.DateTimeFormat('tr-TR', { timeZone: b.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const fmtD = new Intl.DateTimeFormat('tr-TR', { timeZone: b.timezone, weekday: 'long', day: 'numeric', month: 'long' });
    const tick = (now) => {
      time.textContent = fmtT.format(now);
      date.textContent = fmtD.format(now);
    };
    return { el, tick };
  },

  weather(b) {
    const el = h('div', 'blk-weather');
    const load = () => {
      el.replaceChildren(h('span', 'muted', `${b.city} için hava durumu alınıyor…`));
      getWeather(b.city)
        .then((w) => {
          const info = h('div', 'wx-info');
          info.append(h('div', 'wx-temp', `${w.temp}°C`), h('div', 'muted', `${w.place} · ${w.desc}`));
          el.replaceChildren(h('div', 'wx-icon', w.icon), info);
        })
        .catch(() => {
          const again = h('button', 'daily-btn', 'Tekrar dene');
          again.type = 'button';
          again.onclick = load;
          el.replaceChildren(h('span', 'muted', `${b.city} için hava durumu şu an alınamadı.`), again);
        });
    };
    load();
    return { el };
  },
};

// ---------- günlük kart (daily) ----------
BUILDERS.daily = (b, ctx) => {
  const el = h('div', 'blk-daily');
  const top = h('div', 'daily-top');
  const label = h('span', 'blk-label');
  const dots = h('div', 'daily-dots');
  const body = h('div', 'daily-body');
  top.append(label, dots);
  el.append(top, body);

  let today = null; // hangi güne göre çizildi
  let shown = 0;    // ekrandaki kart (geçmiş günlere dönülebilir, geleceğe bakılamaz)
  let open = false;

  const btn = (text, cls, fn) => {
    const x = h('button', cls, text);
    x.type = 'button';
    x.disabled = !ctx.interactive;
    x.onclick = fn;
    return x;
  };
  const mark = (value) => {
    const t = clone(ctx.tarif);
    t.blocks[ctx.index].cards[shown].mark = value;
    ctx.onState(t);
  };

  function draw() {
    const s = deckState(b, today);
    const card = b.cards[shown];
    label.textContent = `${b.topic} · ${shown + 1}. gün`;
    dots.replaceChildren(...b.cards.map((c, i) => {
      const d = btn('', `dot${i === shown ? ' is-shown' : ''}${c.mark ? ` is-${c.mark}` : ''}`, () => { shown = i; open = !!b.cards[i].mark; draw(); });
      d.disabled = !ctx.interactive || i > s.index;
      d.setAttribute('aria-label', i > s.index ? `${i + 1}. gün, henüz açılmadı` : `${i + 1}. günün kartı`);
      return d;
    }));
    const parts = [h('p', 'daily-q', card.q)];
    if (!ctx.interactive) {
      // Önizlemede çalışmayan düğme göstermeyiz: ilk deneyen kullanıcı ona basıp duruyordu
      parts.push(h('p', 'muted daily-wait', 'Cevap, kutuyu sakladıktan sonra açılır.'));
    } else if (!open) {
      parts.push(btn('Cevabı gör', 'daily-btn is-main', () => { open = true; draw(); }));
    } else {
      parts.push(h('p', 'daily-a', card.a));
      const row = h('div', 'daily-row');
      if (card.mark) row.append(h('span', 'muted', card.mark === 'yeni' ? 'Yeni öğrendin' : 'Biliyordun'));
      else row.append(btn('Biliyordum', 'daily-btn', () => mark('biliyordum')), btn('Yeni öğrendim', 'daily-btn', () => mark('yeni')));
      const a = h('a', 'daily-verify', 'Doğrula ↗');
      a.href = verifyUrl(card);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = 'Bu cevabı yapay zekâ yazdı. Emin olmak için ara.';
      row.append(a);
      parts.push(row);
    }
    body.replaceChildren(...parts);
  }

  // Gece yarısı geçince ertesi günün kartı kendiliğinden açılır
  const tick = (now) => {
    const t = todayStr(now);
    if (t === today) return;
    today = t;
    shown = deckState(b, today).index;
    open = !!b.cards[shown].mark;
    draw();
  };
  return { el, tick };
};

// ---------- bütün kutunun gövdesi ----------
// Bir yapı taşı çizilirken hata olursa sadece o taş "çizilemedi" der;
// kutu ve sayfa çökmez (Z9).
export function renderBlocks(tarif, { onState = () => {}, interactive = true } = {}) {
  const root = h('div', 'blocks');
  const ticks = [];
  let current = tarif; // kutunun en güncel tarifi (sayaç yerinde değişince ilerleme çubuğu da bunu okur)
  tarif.blocks.forEach((b, index) => {
    try {
      const ctx = { index, onState, interactive, get tarif() { return current; }, set tarif(t) { current = t; } };
      const built = BUILDERS[b.type](b, ctx);
      root.append(built.el);
      if (built.tick) ticks.push(built.tick);
    } catch (e) {
      console.error('Yapı taşı çizilemedi', b, e);
      root.append(h('div', 'blk-error', 'Bu parça çizilemedi.'));
    }
  });
  return {
    el: root,
    tick(now) {
      ticks.forEach((t) => { try { t(now); } catch { /* tek parça hatası sayfayı durdurmaz */ } });
    },
  };
}
