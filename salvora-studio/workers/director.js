// 🎬 DIRECTOR: adapta el reel de referencia al avatar, revisa las reglas de la agencia, reparte en clips de 4/6/8 s y escribe los prompts
const fs = require('fs');
const path = require('path');
const store = require('../lib/store');
const claude = require('../lib/claude');
const avatars = require('../lib/avatars');
const config = require('../config.json');

const P = (f) => fs.readFileSync(path.join(store.ROOT, 'prompts', f), 'utf8');

// {{TARGET}} (el público) y la memoria de lo que funciona están disponibles en todos los prompts
function fill(text, vars) {
  // PLAYBOOK de ESA cuenta (cada avatar aprende solo de sus virales) si se pasa AVATAR_ID
  const pb = vars && vars.AVATAR_ID ? require('../lib/playbook').read(vars.AVATAR_ID) : '';
  // Público + playbook del productor (cómo llegar al espectador): va en TODOS los prompts que usan {{TARGET}}
  let viewer = '';
  try { viewer = fs.readFileSync(path.join(store.ROOT, 'prompts', 'viewer_playbook_en.md'), 'utf8'); } catch {}
  const all = { TARGET: [config.target || '', viewer].filter(Boolean).join('\n\n'), SEASON: require('../lib/calendar').upcoming(), PLAYBOOK: pb || '(still learning: no data yet for this account)', ...vars };
  return text.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in all ? all[k] : m));
}

// Duración mínima del clip según las palabras (4 s ≤ 8, 6 s ≤ 14, 8 s ≤ 22)
function secondsFor(line) {
  const n = String(line || '').split(/\s+/).filter(Boolean).length;
  const W = config.clipWords || { 4: 8, 6: 14, 8: 22 };
  if (n <= W[4]) return 4;
  if (n <= W[6]) return 6;
  return 8;
}

function typeRules(job) {
  if (job.videoType !== 'venta') {
    return `   - GROWTH video: maximum views, shares and comments. Do NOT mention or show Salvora or any product.
   - 20 to 45 seconds in total. The last clip is the growth CTA: "Comment YES if you want more like this, and follow me so you don't miss the next one." (you may put a short state question like "Texas or Florida?" in the clip before). ctaWord = YES. "bottle" is always null.`;
  }
  return `   - SALES video: a story or recipe that touches her pain, then the bridge to cortisol, then the mandatory Salvora CTA (exact order in the agency rules). Write every CTA sentence as its own clip(s) with "bottle": "hand" or "counter" so the bottle is on screen 20+ seconds in total (sum of those clips at speed 1.15). The two "Search Salvora on Amazon" lines are mandatory. Do NOT say there is a discount (we have not verified it) unless the producer's notes confirm it. Last line: "Or you can also find the link in my bio." ctaWord = "SALVORA".
   - Product look for the frames: ${config.product.look}.`;
}

async function run(job) {
  const dir = store.jobDir(job.id);
  const av = avatars.get(job);
  if (!av) throw new Error('No hay avatar para este video');
  const set = avatars.setFor(av, job.setting);
  const imgs = [avatars.sheet(av), avatars.setImage(av, job.setting), avatars.masterImage(av, set && set.id)].filter(Boolean);
  const play = require('../lib/playbook').read(av.id);
  const vars = {
    JOB_DIR: dir,
    SHEETS: (job.sheets || []).map((s) => path.join(dir, 'ref', s)).join(', '),
    AVATAR_NAME: av.displayName || av.id,
    AVATAR_DESC: av.description || '',
    AVATAR_OUTFIT: av.outfit || '',
    AVATAR_SET: set ? set.text : '',
    AVATAR_CITY: av.location ? `${av.location.city}, ${av.location.state}` : '',
    AVATAR_IMAGES: imgs.join(', ') || '(none)',
    SCRIPT: job.script || '(none: use the reference words)',
    VOICE: (av.voice && av.voice.omniHint) || 'a warm, confident American woman in her forties',
    VIDEO_TYPE: job.videoType === 'venta' ? 'VENTA (sales: story + mandatory Salvora CTA)' : 'CRECIMIENTO (growth: maximum virality, no product)',
    TYPE_RULES: typeRules(job),
    HOOK_STYLE: config.hookStyle,
    MAX_CLIPS: config.maxClips[job.videoType] || 12,
    AGENCY_RULES: P('agency_rules_en.md'),
    PLAYBOOK: play || '(still learning: no viral videos on this account yet)',
    RECENT_HOOKS: store.list().filter((x) => x.id !== job.id && x.avatar === av.id && x.plan && x.plan.hook).slice(0, 12).map((x) => `- ${x.plan.hook.replace(/\*/g, '')}`).join('\n') || '(none yet)',
    REF_TONE: (() => { try { return fs.readFileSync(path.join(dir, 'ref', 'tono.txt'), 'utf8'); } catch { return '(not available: read the words from the burned-in subtitles of the contact sheets)'; } })(),
  };
  vars.NANO_RULES = fill(P('nano_rules.md'), vars) + '\n\nLESSONS LEARNED IN FLOW (write prompts that avoid these problems from the start):\n' + fs.readFileSync(require('./flow').lessonsFile(), 'utf8');
  vars.OMNI_RULES = fill(P('omni_rules.md'), vars);
  const results = require('./results').memory(av.id);
  const userNotes = job.userNotes ? `\n\n## PRODUCER'S NOTES FOR THIS VIDEO (follow them; they override the defaults)\n${job.userNotes}` : '';
  const prompt = fill(P('director.md'), vars) + userNotes + (results ? '\n\n## WHAT WORKS ON THIS ACCOUNT (real views of our published videos)\n' + results : '') +
    '\n\n## Examples of prompts that worked very well in production (style reference)\n' + P('ejemplos.md');

  store.log(job, 'director', `Leyendo la referencia y escribiendo el plan para ${av.displayName}…`);
  const text = await claude.run({ job, worker: 'director', prompt, tools: ['Read', 'Write'] });
  const planFile = path.join(dir, 'plan.json');
  const plan = fs.existsSync(planFile) ? JSON.parse(fs.readFileSync(planFile, 'utf8')) : claude.extractJson(text);

  const j = store.load(job.id);
  const PB = require('../lib/playbook');
  j.plan = { hook: plan.hook, format: PB.FORMATS[plan.format] ? plan.format : null, hookType: PB.HOOKS[plan.hookType] ? plan.hookType : null, ctaWord: plan.ctaWord || (job.videoType === 'venta' ? 'SALVORA' : 'YES'), changes: plan.changes || [] };
  j.notes = [...(plan.changes || []).map((c) => '🔀 ' + c), ...(plan.notes || [])];
  j.hookB = null;
  j.clips = plan.clips.map((c, i) => {
    const line = String(c.line || '').trim();
    // La duración nunca por debajo de lo que piden las palabras (si no, se corta la frase)
    const need = secondsFor(line);
    const sec = [4, 6, 8].includes(Number(c.clipSeconds)) ? Math.max(Number(c.clipSeconds), need) : need;
    return {
      n: i + 1, line, refTime: c.refTime, frameMode: i === 0 ? 1 : 2, clipSeconds: sec,
      shot: ['hook', 'in', 'face', 'flat', 'cta'].includes(c.shot) ? c.shot : (i === 0 ? 'hook' : 'in'),
      voiceOver: !!c.voiceOver,
      bottle: job.videoType === 'venta' && ['hand', 'counter'].includes(c.bottle) ? c.bottle : null,
      framePrompt: c.framePrompt, clipPrompt: c.clipPrompt,
      sameFrameAs: c.sameFrameAs && c.sameFrameAs < i + 1 ? c.sameFrameAs : null,
      frame: null, frameStatus: 'pending', frameNote: '', feedback: '',
      clip: null, clipStatus: 'pending', clipNote: '',
    };
  });
  store.save(j);
  const secs = j.clips.reduce((a, c) => a + c.clipSeconds, 0);
  store.log(j, 'director', `✅ Plan listo: ${j.clips.length} clips (${secs} s de clips: ${[4, 6, 8].map((s) => `${j.clips.filter((c) => c.clipSeconds === s).length}×${s}s`).join(', ')}). Hook: "${j.plan.hook}"`);
  for (const n of j.notes) store.log(j, 'director', '📝 ' + n);
  return j;
}

// Segunda pasada opcional: mira cada referencia a tamaño completo y ajusta la composición del prompt
async function layout(job) {
  const dir = store.jobDir(job.id);
  const list = job.clips.filter((c) => c.ref && !c.sameFrameAs);
  if (!list.length) return;
  const clips = list.map((c) => `### Clip ${c.n}\nReference: ${path.join(dir, c.ref)}\nCurrent prompt:\n${c.framePrompt}`).join('\n\n');
  store.log(job, 'director', '📐 Ajustando tamaños y distancias de cada escena con las referencias a tamaño completo…');
  try {
    const text = await claude.run({ job, worker: 'director', prompt: fill(P('layout.md'), { CLIPS: clips, JOB_DIR: dir }), tools: ['Read', 'Write'] });
    const f = path.join(dir, 'layout.json');
    const res = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : claude.extractJson(text);
    for (const c of list) if (res[c.n]) c.framePrompt = res[c.n];
    store.save(job);
    store.log(job, 'director', `✅ Composición ajustada en ${Object.keys(res).length} frames`);
  } catch (e) {
    store.log(job, 'director', '⚠️ No pude ajustar la composición, sigo con los prompts del plan: ' + e.message.slice(0, 120));
  }
}

module.exports = { run, fill, layout, secondsFor };
