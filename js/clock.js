// =============================================================
// clock.js — "Şu an" tek bir yerden gelir
// -------------------------------------------------------------
// Derste: Date.now() determinizmin gizli düşmanı. Bugün yeşil olan
// test yarın kırmızı olur. Çözüm: zamanı DIŞARIDAN parametre yap.
// Uygulamadaki her kod saati buradan sorar; testler ve demolar
// adres çubuğundan ?now=2027-01-15T09:00 vererek zamanı sabitler.
//   ?now=...            → o andan başlar, akmaya devam eder
//   ?now=...&freeze=1   → o anda durur (ekran görüntüsü testleri için)
// =============================================================

let offsetMs = 0;
let frozenAt = null;

export function initClockFromUrl(search) {
  const p = new URLSearchParams(search);
  const raw = p.get('now');
  if (!raw) return;
  const t = new Date(raw).getTime();
  if (Number.isNaN(t)) return;
  if (p.get('freeze') === '1') frozenAt = t;
  else offsetMs = t - Date.now();
}

export function now() {
  return frozenAt ?? Date.now() + offsetMs;
}

const pad = (n) => String(n).padStart(2, '0');

// Kullanıcının yerel takvimine göre "YYYY-AA-GG"
export function todayStr(ms = now()) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "YYYY-AA-GGTSS:DD" (yerel)
export function localDateTimeStr(ms = now()) {
  const d = new Date(ms);
  return `${todayStr(ms)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function userTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
  } catch {
    return 'Europe/Istanbul';
  }
}
