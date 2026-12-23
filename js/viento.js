/* Acción del viento según CTE DB SE-AE: qe = qb · ce · cp.
   Valores de las tablas 3.5, D.2, D.3, D.4, D.5, D.6 y D.10, para áreas de influencia de 10 m² o más.
   Cada plano recibe la resultante de sus zonas (art. 3.3.5.2): la media de cp ponderada por el área de cada zona.
   No incluye presión interior ni rozamiento. */
'use strict';

const QB_VIENTO = { simple: 0.5, A: 0.42, B: 0.45, C: 0.52 };                     // art. 3.3.2 y D.1
const ASPEREZA = {                                                                 // tabla D.2: k, L, Z
  I:   { nombre: 'I. Borde del mar o de un lago', k: 0.156, L: 0.003, Z: 1 },
  II:  { nombre: 'II. Terreno rural llano, sin obstáculos', k: 0.17, L: 0.01, Z: 1 },
  III: { nombre: 'III. Zona rural accidentada o con obstáculos aislados', k: 0.19, L: 0.05, Z: 2 },
  IV:  { nombre: 'IV. Zona urbana, industrial o forestal', k: 0.22, L: 0.3, Z: 5 },
  V:   { nombre: 'V. Centro de grandes ciudades, con edificios altos', k: 0.24, L: 1, Z: 10 },
};
const TIPOS_VIENTO = { fachada: 'Fachada', plana: 'Cubierta plana', un_agua: 'Faldón a un agua', dos_aguas: 'Faldón a dos aguas', marquesina: 'Marquesina o voladizo', no: 'No recibe viento' };
const DIRS_VIENTO = { 'X+': '+X', 'X-': '−X', 'Y+': '+Y', 'Y-': '−Y' };
const VIENTO_INICIAL = () => ({ zona: 'simple', asp: 'IV', ceFijo: 0, cota: null, pisos: 0, phi: 0, dirs: ['X+', 'X-', 'Y+', 'Y-'], tipos: {} });

/* Coeficiente de exposición, expresiones D.2 y D.3 */
function ceViento(asp, z) { const { k, L, Z } = ASPEREZA[asp], F = k * Math.log(Math.max(z, Z) / L); return F * (F + 7 * k); }

/* Interpolación lineal por filas [[x, ...valores]], constante fuera de los extremos */
function _interp(T, x) {
  if (x <= T[0][0]) return T[0].slice(1); const u = T[T.length - 1]; if (x >= u[0]) return u.slice(1);
  const i = T.findIndex(f => f[0] >= x), a = T[i - 1], b = T[i], t = (x - a[0]) / (b[0] - a[0]); return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
}
const T35 = [[0.25, 0.7, -0.3], [0.5, 0.7, -0.4], [0.75, 0.8, -0.4], [1, 0.8, -0.5], [1.25, 0.8, -0.6], [5, 0.8, -0.7]]; // esbeltez: presión, succión
const TD3 = [[0.25, 0.7, -0.3], [1, 0.8, -0.5], [5, 0.8, -0.7]];                   // h/d: D, E
const TD3L = [-1.2, -0.8, -0.5];                                                   // A, B, C
const TD4 = { min: [-1.8, -1.2, -0.7, -0.2], max: [-1.8, -1.2, -0.7, 0.2] };       // aristas vivas: F, G, H, I
// un agua. a: viento hacia el alero bajo; b: hacia el alero alto (F, G, H); c: paralelo a los aleros (Finf, Fsup, G, H, I)
const TD5 = {
  aMin: [[5, -1.7, -1.2, -0.6], [15, -0.9, -0.8, -0.3], [30, -0.5, -0.5, -0.2], [45, 0, 0, 0], [60, 0.7, 0.7, 0.7], [75, 0.8, 0.8, 0.8]],
  aMax: [[5, 0, 0, 0], [15, 0.2, 0.2, 0.2], [30, 0.7, 0.7, 0.4], [45, 0.7, 0.7, 0.6], [60, 0.7, 0.7, 0.7], [75, 0.8, 0.8, 0.8]],
  b: [[5, -2.3, -1.3, -0.8], [15, -2.5, -1.3, -0.9], [30, -1.1, -0.8, -0.8], [45, -0.6, -0.5, -0.7], [60, -0.5, -0.5, -0.5], [75, -0.5, -0.5, -0.5]],
  c: [[5, -2.1, -2.1, -1.8, -0.6, -0.5], [15, -1.6, -2.4, -1.9, -0.8, -0.7], [30, -1.3, -2.1, -1.5, -1, -0.8], [45, -1.3, -1.5, -1.4, -1, -0.9], [60, -1.2, -1.2, -1.2, -1, -0.7], [75, -1.2, -1.2, -1.2, -1, -0.5]],
};
// dos aguas. a: perpendicular a la cumbrera (barlovento F, G, H; sotavento I, J); b: paralelo a la cumbrera (F, G, H, I)
const TD6 = {
  aMin: [[5, -1.7, -1.2, -0.6, -0.6, -0.6], [15, -0.9, -0.8, -0.3, -0.4, -1], [30, -0.5, -0.5, -0.2, -0.4, -0.5], [45, 0, 0, 0, -0.2, -0.3], [60, 0.7, 0.7, 0.7, -0.2, -0.3], [75, 0.8, 0.8, 0.8, -0.2, -0.3]],
  aMax: [[5, 0, 0, 0, -0.6, 0.2], [15, 0.2, 0.2, 0.2, 0, 0], [30, 0.7, 0.7, 0.4, 0, 0], [45, 0.7, 0.7, 0.6, 0, 0], [60, 0.7, 0.7, 0.7, -0.2, -0.3], [75, 0.8, 0.8, 0.8, -0.2, -0.3]],
  b: [[5, -1.6, -1.3, -0.7, -0.6], [15, -1.3, -1.3, -0.6, -0.5], [30, -1.1, -1.4, -0.8, -0.5], [45, -1.1, -1.4, -0.9, -0.5], [60, -1.1, -1.2, -0.8, -0.5], [75, -1.1, -1.2, -0.8, -0.5]],
};
// marquesina a un agua, efecto conjunto de las dos caras: A, B, C. Hacia abajo, y hacia arriba con obstrucción 0 y 1
const TD10 = {
  abajo: [[0, 0.5, 1.8, 1.1], [5, 0.8, 2.1, 1.3], [10, 1.2, 2.4, 1.6], [15, 1.4, 2.7, 1.8], [20, 1.7, 2.9, 2.1], [25, 2, 3.1, 2.3], [30, 2.2, 3.2, 2.4]],
  arriba0: [[0, -0.6, -1.3, -1.4], [5, -1.1, -1.7, -1.8], [10, -1.5, -2, -2.1], [15, -1.8, -2.4, -2.5], [20, -2.2, -2.8, -2.9], [25, -2.6, -3.2, -3.2], [30, -3, -3.8, -3.6]],
  arriba1: [[0, -1.5, -1.8, -2.2], [5, -1.6, -2.2, -2.5], [10, -2.1, -2.6, -2.7], [15, -1.6, -2.9, -3], [20, -1.6, -2.9, -3], [25, -1.5, -2.5, -2.8], [30, -1.5, -2.2, -2.7]],
};

/* Medidas del edificio y tipo que corresponde a cada plano por su posición */
function datosViento(m, P) {
  const eje = k => m.nudos.map(n => n[k]), lim = k => [Math.min(...eje(k)), Math.max(...eje(k))], [x0, x1] = lim('x'), [y0, y1] = lim('y'), [z0, z1] = lim('z'), cota = Number.isFinite(P.cota) ? P.cota : z0;
  const pl = []; for (const p of m.planos) { let G; try { G = m.geometriaPlano(p); } catch { continue; } const inc = Math.acos(Math.min(1, Math.abs(G.n[2]))) / _rad, hz = Math.hypot(G.n[0], G.n[1]); pl.push({ p, G, inc, u: hz > 1e-6 ? [G.n[0] / hz, G.n[1] / hz] : [0, 0], cen: V.mul(G.P.reduce(V.add), 1 / G.P.length) }); }
  const techo = pl.filter(q => q.inc < 75);
  // dos faldones forman cumbrera si comparten un borde y los dos bajan desde él
  const lados = q => q.G.P.map((a, i) => [a, q.G.P[(i + 1) % q.G.P.length]]), toca = (q, p) => lados(q).some(([a, b]) => { const d = V.sub(b, a), t = Math.max(0, Math.min(1, V.dot(V.sub(p, a), d) / V.dot(d, d))); return V.len(V.sub(p, V.add(a, V.mul(d, t)))) < 0.01; });
  const cumbrera = (q, r) => [[q, r], [r, q]].some(([a, b]) => lados(a).some(([x, y]) => { const c = V.mul(V.add(x, y), 0.5); return a.cen[2] < c[2] - 0.01 && b.cen[2] < c[2] - 0.01 && toca(b, c); }));
  for (const q of pl) {
    const tapado = techo.some(r => r !== q && _p2.dentro(r.G.P.map(v => [v[0], v[1]]), q.cen[0], q.cen[1]) && r.G.p[2] - ((q.cen[0] - r.G.p[0]) * r.G.n[0] + (q.cen[1] - r.G.p[1]) * r.G.n[1]) / r.G.n[2] > q.cen[2] + 0.5);
    q.auto = q.inc >= 75 ? 'fachada' : tapado ? 'no' : q.inc <= 5 + 1e-6 ? 'plana' : techo.some(r => r !== q && r.inc > 5 && r.u[0] * q.u[0] + r.u[1] * q.u[1] < -0.7 && cumbrera(q, r)) ? 'dos_aguas' : 'un_agua';
    q.tipo = P.tipos[q.p.id] in TIPOS_VIENTO ? P.tipos[q.p.id] : q.auto;
  }
  return { x: [x0, x1], y: [y0, y1], cota, h: z1 - cota, pl };
}

/* cp de un plano para una dirección de viento: {min, max, ref, barlovento} */
function cpPlano(q, dir, D, P) {
  const w = DIRS[dir], ex = dir[0] === 'X', d = ex ? D.x[1] - D.x[0] : D.y[1] - D.y[0], b = ex ? D.y[1] - D.y[0] : D.x[1] - D.x[0], h = D.h, e = Math.min(b, 2 * h), cos = q.u[0] * w[0] + q.u[1] * w[1];
  const uno = (v, ref, o) => ({ min: v, max: v, ref, ...o });
  // media ponderada por área: zona(s, t, sp, tp) devuelve el índice; s = avance con el viento y t = distancia al borde lateral del edificio; sp y tp, respecto al propio plano
  const { pol } = q.G, X = pol.map(v => v[0]), Y = pol.map(v => v[1]), ax = Math.min(...X), ay = Math.min(...Y), lx = Math.max(...X) - ax, ly = Math.max(...Y) - ay, sw = p => p[0] * w[0] + p[1] * w[1], tw = p => ex ? p[1] : p[0];
  const sE = Math.min(...[D.x[0], D.x[1]].flatMap(x => [D.y[0], D.y[1]].map(y => sw([x, y])))), sP = Math.min(...q.G.P.map(sw)), dP = Math.max(...q.G.P.map(sw)) - sP, tE = ex ? D.y : D.x, tP = [Math.min(...q.G.P.map(tw)), Math.max(...q.G.P.map(tw))];
  const pesos = (n, zona) => { const N = 160, c = Array(n).fill(0); let T = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = ax + lx * (i + 0.5) / N, y = ay + ly * (j + 0.5) / N; if (!_p2.dentro(pol, x, y)) continue; const p = V.add(q.G.p, V.add(V.mul(q.G.e, x), V.mul(q.G.f, y))), s = sw(p), t = tw(p); c[zona({ p, s: s - sE, sp: s - sP, t: Math.min(t - tE[0], tE[1] - t), tp: Math.min(t - tP[0], tP[1] - t) })]++; T++; } return c.map(v => v / T); };
  const media = (z, v) => z.reduce((s, a, k) => s + a * v[k], 0);
  if (q.tipo === 'no') return null;
  if (q.tipo === 'fachada') {
    const T = P.pisos ? T35 : TD3, [pr, su] = _interp(T, h / d), ref = P.pisos ? 'tabla 3.5' : 'tabla D.3';
    if (cos < -0.7071) return uno(pr, `${ref}, barlovento`, { barlovento: true }); if (cos > 0.7071) return uno(su, `${ref}, sotavento`); if (P.pisos) return null;
    return uno(media(pesos(3, z => z.s < e / 10 ? 0 : z.s < e ? 1 : 2), TD3L), 'tabla D.3, lateral');
  }
  if (q.tipo === 'plana') { if (P.pisos) return null; const z = pesos(4, z => z.s < e / 10 ? (z.t < e / 4 ? 0 : 1) : z.s < e / 2 ? 2 : 3); return { min: media(z, TD4.min), max: media(z, TD4.max), ref: 'tabla D.4' }; }
  if (q.tipo === 'marquesina') {
    const z = pesos(3, z => z.sp < dP / 10 || z.sp > dP * 0.9 ? 2 : z.tp < (tP[1] - tP[0]) / 10 ? 1 : 0), a0 = _interp(TD10.arriba0, q.inc), a1 = _interp(TD10.arriba1, q.inc);
    return { min: media(z, a0.map((v, k) => v + (a1[k] - v) * P.phi)), max: media(z, _interp(TD10.abajo, q.inc)), ref: 'tabla D.10' };
  }
  const perp = Math.abs(cos) > 0.7071, fg = z => z.sp < e / 10 ? (z.t < e / 4 ? 0 : 1) : 2;
  if (q.tipo === 'dos_aguas') {
    if (!perp) return uno(media(pesos(4, z => z.s < e / 10 ? (z.t < e / 4 ? 0 : 1) : z.s < e / 2 ? 2 : 3), _interp(TD6.b, q.inc)), 'tabla D.6 b');
    const a = _interp(TD6.aMin, q.inc), c = _interp(TD6.aMax, q.inc); if (cos < 0) { const z = pesos(3, fg); return { min: media(z, a), max: media(z, c), ref: 'tabla D.6 a, barlovento', barlovento: true, dos: true }; }
    const z = pesos(2, z => z.sp < e / 10 ? 1 : 0), i = media(z, a.slice(3)), j = media(z, c.slice(3)); return { min: Math.min(i, j), max: Math.max(i, j), ref: 'tabla D.6 a, sotavento', dos: true };
  }
  if (perp && cos < 0) { const z = pesos(3, fg); return { min: media(z, _interp(TD5.aMin, q.inc)), max: media(z, _interp(TD5.aMax, q.inc)), ref: 'tabla D.5 a, hacia el alero bajo', barlovento: true }; }
  if (perp) return uno(media(pesos(3, fg), _interp(TD5.b, q.inc)), 'tabla D.5 b, hacia el alero alto');
  const zMed = (Math.max(...q.G.P.map(v => v[2])) + Math.min(...q.G.P.map(v => v[2]))) / 2;
  return uno(media(pesos(5, z => z.s < e / 10 ? (z.t < e / 4 ? (z.p[2] < zMed ? 0 : 1) : 2) : z.s < e / 2 ? 3 : 4), _interp(TD5.c, q.inc)), 'tabla D.5 c, paralelo a los aleros');
}

/* Calcula todas las direcciones. casos: [{dir, caso, nombre, cargas: [{plano, q, nota}]}]; filas: detalle por plano y dirección */
function calcularViento(m, P) {
  if (!m.planos.length) throw new Error('Define antes los planos de carga de fachadas y cubiertas.'); if (!P.dirs.length) throw new Error('Elige al menos una dirección de viento.');
  const D = datosViento(m, P), qb = QB_VIENTO[P.zona]; if (!(D.h > 0)) throw new Error('La altura sobre el terreno debe ser mayor que cero. Revisa la cota del terreno.');
  const lado = Math.min(D.x[1] - D.x[0], D.y[1] - D.y[0]); if (lado < 0.1) throw new Error('La estructura es plana: no se pueden obtener las dimensiones del edificio para aplicar las tablas.');
  const filas = [], casos = [];
  for (const dir of P.dirs) {
    const r = D.pl.map(q => { const c = cpPlano(q, dir, D, P); if (!c) return null; const z = Math.max(...q.G.P.map(v => v[2])) - D.cota, ce = P.ceFijo ? 2 : ceViento(P.asp, z); return { q, ...c, z, ce, dir }; }).filter(Boolean); filas.push(...r);
    const pon = (caso, f) => casos.push({ dir, caso, nombre: `Viento ${DIRS_VIENTO[dir]}${caso ? ', ' + caso : ''}`, cargas: r.map(x => ({ plano: x.q.p.id, cp: f(x), q: _red(qb * x.ce * f(x), 1e3), nota: `qb ${qb} · ce ${x.ce.toFixed(2)} · cp ${f(x).toFixed(2)} (${x.ref})`.replace(/(\d)\.(\d)/g, '$1,$2').replace(/D,(\d)/g, 'D.$1').replace(/tabla 3,5/, 'tabla 3.5') })).filter(c => Math.abs(c.q) > 5e-4) });
    const doble = r.some(x => x.max - x.min > 0.005); if (!doble) { pon('', x => x.min); continue; }
    pon('succión', x => x.min); pon('presión', x => x.max);
    const b = r.filter(x => x.dos && x.barlovento), s = r.filter(x => x.dos && !x.barlovento); if (b.some(x => x.max > 0.005 && x.max - x.min > 0.005) && s.some(x => x.max - x.min > 0.005)) pon('presión y succión', x => x.dos && !x.barlovento ? x.min : x.max);
  }
  const avisos = []; if (D.h / lado > 6) avisos.push('La esbeltez supera 6: el DB SE-AE no cubre los efectos dinámicos que pueden aparecer.'); if (D.h > 200) avisos.push('La altura supera los 200 m que admite la expresión del coeficiente de exposición.');
  if (D.pl.some(q => q.tipo === 'marquesina' && q.inc > 30)) avisos.push('La tabla D.10 llega hasta 30° de pendiente: en la marquesina más inclinada se usa el valor de 30°.');
  return { D, qb, filas, casos, avisos };
}
/* Crea las hipótesis con sus cargas. sustituir: retira antes las de viento que ya hay */
function aplicarViento(m, P, sustituir) {
  const r = calcularViento(m, P); if (sustituir) { const f = new Set(m.hip.filter(h => h.tipo === 'viento').map(h => h.id)); m.hip = m.hip.filter(h => !f.has(h.id)); m.cargas = m.cargas.filter(c => !f.has(c.hip)); }
  let id = m.hip.reduce((s, h) => Math.max(s, h.id), 0); const ids = [];
  for (const c of r.casos) { if (!c.cargas.length) continue; m.hip.push({ id: ++id, nombre: c.nombre, tipo: 'viento', pp: 0 }); ids.push(id); for (const q of c.cargas) m.cargas.push({ id: m._idCarga(), hip: id, t: 'sup', plano: q.plano, q: q.q, dir: { t: 'n' }, ref: 'real', nota: q.nota }); }
  m.viento = JSON.parse(JSON.stringify(P)); return ids;
}
function validarViento(v) {
  if (!v) return null; const o = VIENTO_INICIAL(); if (v.zona in QB_VIENTO) o.zona = v.zona; if (v.asp in ASPEREZA) o.asp = v.asp; o.ceFijo = v.ceFijo ? 1 : 0; o.pisos = v.pisos ? 1 : 0; if (Number.isFinite(v.cota)) o.cota = v.cota; if (v.phi >= 0 && v.phi <= 1) o.phi = v.phi;
  if (Array.isArray(v.dirs)) o.dirs = Object.keys(DIRS_VIENTO).filter(d => v.dirs.includes(d)); for (const k in v.tipos || {}) if (v.tipos[k] in TIPOS_VIENTO) o.tipos[k] = v.tipos[k]; return o;
}
