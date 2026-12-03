// 📅 Publicar, POR CUENTA: reparte los vídeos terminados de cada avatar en sus horas (hora de EE. UU. de su ciudad),
// con la rampa de la cuenta (2/día la 1.ª semana, luego 3, luego 4-5) y 2 h mínimo entre vídeos. Tú los programas en IG/FB.
const store = require('./store');
const settings = require('./settings');
const avatars = require('./avatars');
const config = require('../config.json');

const P = config.publish || {};
// Vídeos al día según los días que lleva la cuenta: [{1:2},{4:3},{8:4},{15:5}] → desde el día 1, 2; desde el 4, 3…
function perDay(av, when = new Date()) {
  const day = avatars.accountDay(av, when);
  let n = 2;
  for (const step of P.ramp || []) { const [d, v] = Object.entries(step)[0]; if (day >= +d) n = v; }
  return (av.publish && av.publish.maxPerDay) ? Math.min(n, av.publish.maxPerDay) : n;
}
// Horas candidatas en la hora de la cuenta (por defecto 7:00, 12:00, 17:00, 19:00, 21:00)
function hours(av) {
  const h = (av.publish && av.publish.hours) || ['07:00', '12:00', '17:00', '19:00', '21:00'];
  return h.map((x) => String(x).match(/^(\d{1,2})(?::(\d{2}))?/)).filter(Boolean).map((m) => [+m[1], +(m[2] || 0)]).sort((a, b) => a[0] * 60 + a[1] - b[0] * 60 - b[1]);
}
// Hora local de la cuenta → instante real
function at(av, y, mo, d, h, mi) {
  const tz = avatars.timezone(av);
  const guess = Date.UTC(y, mo, d, h, mi);
  const loc = new Date(new Date(guess).toLocaleString('en-US', { timeZone: tz }));
  const utc = new Date(new Date(guess).toLocaleString('en-US', { timeZone: 'UTC' }));
  return guess - (loc - utc);
}
function localParts(av, t) {
  const s = new Date(t).toLocaleString('en-US', { timeZone: avatars.timezone(av), hour12: false });
  const [md, hm] = s.split(', ');
  const [mo, d, y] = md.split('/').map(Number);
  return { y, mo: mo - 1, d, h: +hm.split(':')[0] };
}
function slots(av, n) {
  const now = Date.now();
  const gap = (P.minGapHours || 2) * 3600000;
  const out = [];
  const t0 = localParts(av, now);
  for (let dd = 0; dd < 30 && out.length < n; dd++) {
    const day = new Date(Date.UTC(t0.y, t0.mo, t0.d + dd));
    const want = perDay(av, day);
    const hs = hours(av);
    // reparte "want" horas entre las candidatas, separadas al menos 2 h
    const picked = [];
    const step = hs.length / want;
    for (let i = 0; i < want && i * step < hs.length; i++) picked.push(hs[Math.floor(i * step)]);
    for (const [h, m] of picked) {
      const t = at(av, day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m);
      if (t - now > 20 * 60000 && (!out.length || t - out[out.length - 1] >= gap)) out.push(t);
      if (out.length >= n) break;
    }
  }
  return out;
}

function queue(avId) {
  const res = {};
  for (const av of avatars.list()) {
    if (avId && av.id !== avId) continue;
    const all = store.list().filter((j) => j.status === 'done' && j.finalFile && (j.avatar || 'emily') === av.id);
    const items = all.filter((j) => !j.published).sort((a, b) => (a.finishedAt || a.createdAt) - (b.finishedAt || b.createdAt))
      .map((j) => ({ id: j.id, title: j.title, videoType: j.videoType, kit: j.kit || null, file: j.finalFile, finalName: j.finalName || null, cover: j.kit && j.kit.cover ? `/files/${j.id}/${j.kit.cover}` : null }));
    const sl = slots(av, items.length);
    items.forEach((it, i) => { it.at = sl[i] || null; it.local = it.at ? new Date(it.at).toLocaleString('en-US', { timeZone: avatars.timezone(av), weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null; });
    res[av.id] = {
      avatar: { id: av.id, name: av.displayName, handle: (av.accounts && av.accounts.instagram) || '' },
      day: avatars.accountDay(av), perDay: perDay(av), tz: avatars.timezone(av),
      hours: hours(av).map(([h, m]) => `${h}:${String(m).padStart(2, '0')}`),
      items,
      published: all.filter((j) => j.published).sort((a, b) => b.published.at - a.published.at).slice(0, 10).map((j) => ({ id: j.id, title: j.title, at: j.published.at })),
    };
  }
  return avId ? res[avId] : res;
}

function mark(id, on, when) {
  const j = store.load(id);
  if (!j) return null;
  j.published = on ? { at: Number(when) || Date.now() } : null;
  store.save(j);
  return j.published;
}

// 🔔 Aviso al móvil 10 minutos antes de cada hora de publicar
const sent = new Set();
function remind() {
  if (settings.get().publishReminders === false) return;
  const now = Date.now();
  for (const q of Object.values(queue())) for (const it of q.items) {
    if (!it.at || it.at - now > 10 * 60000 || it.at - now < -5 * 60000) continue;
    const key = `${it.id}:${it.at}`;
    if (sent.has(key)) continue;
    sent.add(key);
    require('./notify').send(`📅 ${q.avatar.name} · ${it.local}: ${it.title}`,
      `Sube ${it.finalName || 'el vídeo'} a ${q.avatar.handle || 'la cuenta'}. Texto en 📅 Publicar · etiqueta de IA activada.`, { tags: 'calendar' });
  }
}

module.exports = { queue, mark, hours, perDay, remind };
