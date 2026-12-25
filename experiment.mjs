// Запуск: node experiment.mjs  (Node.js 18+)
// Оцінки експертів (0–3) вписати в experts.csv і запустити повторно.
import fs from 'node:fs';

let seed = 2026;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = p => rnd() < p;

// Вакансія: Junior Frontend Developer
const MANDATORY = ['HTML', 'CSS', 'JavaScript', 'React'];
const DESIRED = ['TypeScript', 'Next.js', 'Git', 'Jest', 'Tailwind'];
const W = [0.5, 0.3, 0.2], T = [0.6, 0.4, 0.6]; // зафіксовані до оцінювання
const QUERY = [...MANDATORY, ...DESIRED, 'remote', 'English'];
const ENG = { A2: 3, B1: 5, B2: 7, C1: 9 };

const all = Array.from({ length: 20 }, (_, i) => {
  const skills = [...MANDATORY.filter(() => pick(0.92)), ...DESIRED.filter(() => pick(0.5))];
  const months = int(0, 36), eng = Object.keys(ENG)[int(0, 3)], remote = pick(0.9);
  const extra = ['Vue', 'PHP', 'Figma', 'Python', 'SQL', 'Docker'].filter(() => pick(0.25));
  const text = `Навички: ${[...skills, ...extra].join(', ')}. Досвід: ${months} міс. ` +
    `English: ${eng}. Формат: ${remote ? 'remote' : 'office only'}.`;
  const x = [
    Math.max(1, skills.filter(s => DESIRED.includes(s)).length * 2),
    Math.max(1, Math.min(10, Math.round(months / 36 * 10))),
    ENG[eng],
  ];
  return { id: 'K' + String(i + 1).padStart(2, '0'), text, x, ok: remote && MANDATORY.every(s => skills.includes(s)) };
});

const tokens = s => s.toLowerCase().match(/[a-z0-9.]*[a-z0-9]/g) || [];
function bm25(c) {
  const docs = c.map(d => tokens(d.text)), avg = docs.reduce((s, d) => s + d.length, 0) / docs.length;
  return docs.map(d => QUERY.flatMap(tokens).reduce((sum, q) => {
    const n = docs.filter(o => o.includes(q)).length, f = d.filter(t => t === q).length;
    return sum + Math.log(1 + (docs.length - n + 0.5) / (n + 0.5)) * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * d.length / avg));
  }, 0));
}
const saw = (c, w) => c.map(d => d.x.reduce((s, v, j) => s + w[j] * v / Math.max(...c.map(o => o.x[j])), 0));
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
function topsis(c, w) {
  const V = c.map(d => d.x.map((v, j) => w[j] * v / Math.hypot(...c.map(o => o.x[j]))));
  const best = w.map((_, j) => Math.max(...V.map(r => r[j]))), worst = w.map((_, j) => Math.min(...V.map(r => r[j])));
  return V.map(r => dist(r, worst) / (dist(r, best) + dist(r, worst) || 1));
}
const proposed = (c, w) => c.map(d => {
  const v = d.x.map((x, j) => w[j] * x / 10);
  const C = dist(v, [0, 0, 0]) / (dist(v, w) + dist(v, [0, 0, 0]));
  return C * (1 - d.x.reduce((s, x, j) => s + w[j] * Math.max(0, T[j] - x / 10), 0));
});

const METHODS = {
  M1_BM25: [c => bm25(c), false], M2_SAW: [saw, false], M3_TOPSIS: [topsis, false],
  M4_Filter_TOPSIS: [topsis, true], M5_Proposed: [proposed, true],
};
function rank(name, c, w = W) {
  const [fn, filter] = METHODS[name];
  const pool = filter ? c.filter(d => d.ok) : c;
  const s = fn(pool, w);
  return pool.map((d, i) => ({ d, s: s[i] })).sort((a, b) => b.s - a.s || a.d.id.localeCompare(b.d.id)).map(r => r.d.id);
}
const swaps = (a, b) => {
  const k = a.filter(id => b.includes(id)), pos = k.map(id => b.indexOf(id));
  let n = 0;
  pos.forEach((p, i) => pos.slice(i + 1).forEach(q => { if (q < p) n++; }));
  return n;
};

// Ваги: кожну змінюємо на ±10 і ±20 %, потім нормуємо
const weightSets = [-0.2, -0.1, 0.1, 0.2].flatMap(k => W.map((_, j) => {
  const w = W.map((v, i) => (i === j ? v * (1 + k) : v)), s = w.reduce((a, b) => a + b);
  return w.map(v => v / s);
}));
// Склад: 100 випадкових видалень 1–5 кандидатів (однакові для всіх методів)
const subsets = Array.from({ length: 100 }, () => {
  const c = [...all];
  for (let n = int(1, 5); n > 0; n--) c.splice(int(0, c.length - 1), 1);
  return c;
});
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

// Експертні метрики
const csv = 'experts.csv';
if (!fs.existsSync(csv)) {
  fs.writeFileSync(csv, '\ufeffid;резюме;експерт1;експерт2;експерт3\n' + all.map(d => `${d.id};"${d.text}";;;`).join('\n'));
}
const gold = {};
for (const line of fs.readFileSync(csv, 'utf8').trim().split(/\r?\n/).slice(1)) {
  const cells = line.split(/[;,](?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const r = cells.slice(2).filter(v => v.trim() !== '').map(Number).filter(v => v >= 0 && v <= 3).sort((a, b) => a - b);
  if (r.length) gold[cells[0]] = (r[Math.floor((r.length - 1) / 2)] + r[Math.ceil((r.length - 1) / 2)]) / 2;
}
const rated = Object.keys(gold).length === all.length;
const dcg = v => v.slice(0, 5).reduce((s, g, i) => s + (2 ** g - 1) / Math.log2(i + 2), 0);
function tauB(order) { // відсіяні кандидати мають спільне останнє місце
  const score = id => (order.includes(id) ? order.length - order.indexOf(id) : 0);
  let num = 0, a = 0, b = 0;
  all.forEach((p, i) => all.slice(i + 1).forEach(q => {
    const x = Math.sign(score(p.id) - score(q.id)), y = Math.sign(gold[p.id] - gold[q.id]);
    num += x * y; a += x * x; b += y * y;
  }));
  return num / Math.sqrt(a * b);
}

const res = Object.keys(METHODS).map(name => {
  const base = rank(name, all), top = base.slice(0, 5);
  const row = {
    method: name,
    'відповідність@5': top.filter(id => all.find(d => d.id === id).ok).length / 5,
    'зміни_ваги': mean(weightSets.map(w => swaps(base, rank(name, all, w)))),
    'зміни_склад': mean(subsets.map(c => swaps(base, rank(name, c)))),
    'топ5': top.join(' '),
  };
  if (rated) Object.assign(row, {
    'NDCG@5': dcg(top.map(id => gold[id])) / dcg(Object.values(gold).sort((a, b) => b - a)),
    'Precision@5': top.filter(id => gold[id] >= 2).length / 5,
    tau: tauB(base),
  });
  return row;
});
console.log(`Кандидатів: ${all.length}, пройшли фільтр: ${all.filter(d => d.ok).length}`);
console.table(res);
const keys = Object.keys(res[0]);
fs.writeFileSync('results.csv', '\ufeff' + [keys, ...res.map(r => keys.map(k => r[k]))].map(r => r.join(';')).join('\n'));
