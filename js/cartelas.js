/* Cartelas: cuña soldada bajo una viga, junto al pilar (EN 1993-1-8 6.2.6.7). Un alma y un ala que prolongan las de la viga hacia abajo.
   Se guardan en los extremos de la barra, b.cai y b.caj: {s: 1, l, h, tw, tf}, en mm; lo que falta lo propone el programa.
   Solo cuentan donde la viga llega al ala de un pilar con una unión de las que se comprueban, o en una cumbrera o un empalme, igual en las dos vigas (nudosUnion). En el cálculo, ese tramo tiene la
   sección variable, con su centro más bajo que el eje de la viga. Unidades: N, mm y MPa en las comprobaciones; kN y m en el cálculo */
'use strict';
const RANGO_CART = { l: [100, 4000], h: [40, 1500], tw: [4, 40], tf: [5, 60] };
function validarCartela(c) { if (!c || typeof c !== 'object') return null; const o = { s: 1 }; for (const [k, [a, b]] of Object.entries(RANGO_CART)) if (Number.isFinite(c[k]) && c[k] >= a && c[k] <= b) o[k] = c[k]; return o; }
const cartelaDe = (b, lado) => (lado ? b.caj : b.cai) || null;

/* ---------- Medidas ---------- */
/* Distancia en m desde el nudo hasta el siguiente en que la viga se corta o acaba */
function vanoCartela(m, b, lado) {
  const l = m.pieza(b.id).bs; let L = 0; for (let k = l.findIndex(q => q.id === b.id); l[k]; k += lado ? -1 : 1) { L += m.largo(l[k]); if (corteDe(m, l[k], lado ? 0 : 1)) break; } return L;
}
/* Luz de una viga desde un nudo, en m: hasta el siguiente apoyo, pilar o corte, o hasta su final. Da la rigidez EI/L con la que se compara la de la unión (EN 1993-1-8 5.2.2.5) */
const luzViga = (m, b, lado) => tramosViga(m, b, lado, true).reduce((s, q) => s + m.largo(q.b), 0);
/* Nudos que sostienen una viga: con apoyo vertical o con pilar */
function nudosSosten(m) {
  const k = 'sosten'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const P = encuentros(m).pilares, S = new Set([...m.nudos.filter(n => n.ap[2]).map(n => n.id), ...enganches(m).de.keys()]); for (const b of m.barras) if (P.has(b.id)) { S.add(b.i); S.add(b.j); } if (m._memo) m._memo.set(k, S); return S;
}
/* Tramos de una viga desde un nudo hasta el primer sostén, o hasta donde se corta o acaba: [{b, id}], con el nudo en que termina cada uno.
   sigue: si acaba en otra viga que la continúa sin articular (un empalme, una cumbrera, un quiebro), sigue por ella */
function tramosViga(m, b, lado, sigue) {
  const S = nudosSosten(m), R = [], hechos = new Set(); let l = lado; while (b && !hechos.has(b.id)) {
    hechos.add(b.id); const id = l ? b.i : b.j, a = b; R.push({ b, id }); if (S.has(id)) break; b = corteDe(m, a, l ? 0 : 1) ? null : m.barras.find(q => q.pz === a.pz && q !== a && (l ? q.j : q.i) === id) || null; if (b || !sigue) continue;
    const en = m.barras.filter(q => (q.i === id || q.j === id) && !esTirante(q.sec)), par = parejaEmpalme(m, m.nudo(id), en, encuentros(m).nudos.get(id)); if (!par || !par.includes(a) || par.some(q => q.sec.mat !== a.sec.mat || (q.i === id ? q.ri : q.rj) || Math.abs(m.pos(q.j)[2] - m.pos(q.i)[2]) > 0.8 * m.largo(q))) break; b = par.find(q => q !== a); l = b.i === id ? 0 : 1;
  } return R;
}
/* Sitio para una cartela, en mm. luz: hasta el siguiente apoyo o pilar, o hasta donde la viga se corta o acaba; tope: lo más larga que puede ser, el 45 % de la luz o, si antes hay un empalme de la viga, sin llegar a él, o sin llegar a la suya; emp: su nudo. cara: distancia en m del nudo al principio de la cartela; 0 en un empalme. Entre lo que ocupan los pilares de los dos extremos caben las dos cartelas, o la única que haya.  por: lo que la limita, si no es el 45 % */
function sitioCartela(m, b, lado, cara = 0) {
  const T = tramosViga(m, b, lado, false), luz = T.reduce((s, q) => s + m.largo(q.b), 0) * 1000, u = T[T.length - 1], l2 = lado ? 0 : 1, c = corteDe(m, u.b, l2), dos = cara ? parejaEmpalme(m, m.nudo(u.id), m.barras.filter(q => (q.i === u.id || q.j === u.id) && !esTirante(q.sec)), encuentros(m).nudos.get(u.id)) : null, otra = !cara || (c && nudosSosten(m).has(u.id) && !(l2 ? u.b.rj : u.b.ri) && cartelaDe(u.b, l2)) || (dos && dos.includes(u.b) && dos.some(q => cartelaDe(q, q.i === u.id ? 0 : 1)));
  const libre = Math.max(10, (otra ? 0.45 : 0.9) * (luz - (cara + (c ? Math.max(0, c.c) : 0)) * 1000)), menos = libre < 0.45 * luz - 1e-6; let L = 0, r = { luz, tope: Math.min(0.45 * luz, libre), emp: 0, por: !menos ? '' : !cara ? 'el 45 % de la luz libre' : otra ? `para no tocar la cartela de N${u.id}` : `para no pasar de N${u.id}` };
  for (const q of T) { L += m.largo(q.b); const o = empalmaA(m.nudo(q.id), b.pz) && m.barras.find(x => x.pz === b.pz && x !== q.b && (lado ? x.j : x.i) === q.id); if (!o) continue; const t = Math.max(10, (L - cara) * 1000 * (cartelaDe(q.b, lado ? 0 : 1) || cartelaDe(o, lado) ? 0.45 : 0.9)); if (t < r.tope) r = { luz, tope: t, emp: q.id, por: '' }; break; } return r;
}
const textoCorta = k => `se queda en ${_fx(k.L, 0)} mm, ${k.emp ? `para no llegar al empalme de N${k.emp}` : k.por || 'el 45 % de la luz'}`;
/* L: largo desde la cara del pilar; h: lo que baja en esa cara, bajo la viga; tw y tf: alma y ala; al: garganta que une el alma de la cartela. abre(h): largo mínimo que propone el programa para que el ala no llegue demasiado inclinada; donde no cabe ese largo, propone una más baja */
function medidasCartela(m, b, lado, c, { luz, tope, emp, por } = sitioCartela(m, b, lado), abre = () => 0) {
  const d = datosAcero(b.sec), p = d.q, esp = min => ESP_UNI.find(t => t >= min - 1e-9) || 40, h = c.h || Math.max(50, Math.min(Math.round(p.h / 10), Math.floor(Math.min(c.l || 0.4 * luz, tope) / Math.max(1e-9, abre(1)) / 10 + 1e-9)) * 10);
  const pide = c.l || Math.min(0.4 * luz, Math.max(multiplo(0.1 * luz, 50), multiplo(1.5 * h, 50), multiplo(abre(h), 50))), L = Math.min(pide, tope), tan = h / L, k = { L, h, tan, cos: 1 / Math.hypot(1, tan), b: p.b, luz, emp, por, corta: pide > tope + 1e-6 };
  k.tf = c.tf || esp(Math.max(p.tf, (p.b - p.tw) / 2 / (10 * d.eps))); k.tw = c.tw || esp(Math.max(p.tw, h / (38 * d.eps))); k.fy = Math.min(d.fy, aceroPl(b.sec.grado, Math.max(k.tf, k.tw)).fy); k.al = Math.max(3, _mm5(0.5 * k.tw)); return k;
}
/* Largo mínimo de la cartela por cada mm de alto: que su ala no forme más de 45° con la de la viga (EN 1993-1-8 6.2.6.7(3)) y, entre dos vigas, que no se separe más de 30° de la perpendicular a la chapa */
const largoCartela = (v, emp) => Math.max(1 - v.tan, emp && v.tan < TAN_EMP ? 1 / (v.co * v.co * (TAN_EMP - v.tan)) : 0);
/* Añade a una viga de la unión, v, su cartela: nuevo borde inferior en la cara del pilar, con la inclinación del ala. tani: con la horizontal del nudo; tan: con la viga, que si la cara no es perpendicular a ella no es h/L */
function ponerCartela(m, v, c, sitio = sitioCartela(m, v.b, v.lado, v.cara), emp = false) {
  const k = medidasCartela(m, v.b, v.lado, c, sitio, h => h * largoCartela(v, emp)), h = v.d.q.h; k.zs = v.zs; k.tan = k.h / Math.max(1, k.L + k.h * v.tan); k.cos = 1 / Math.hypot(1, k.tan); k.tani = v.tan + k.h / (v.co * v.co * k.L); v.ca = k; v.inf = v.te - (h / 2 + k.h) / v.co; v.tfi = k.tf * Math.hypot(1, k.tani); v.z = v.sup - v.tf / 2 - v.inf - v.tfi / 2;
}
/* Contornos en el plano del nudo, en mm: x desde la cara del pilar hacia la viga, t en vertical. ch: chapas de la punta, de grosor e */
function contornoCartela(v, e = 0) {
  const k = v.ca, xL = k.L * v.co, a = v.inf, b = v.inf + v.tfi, xw = (v.inf0 - b) / (k.tani - v.tan), P = (t, m, x) => [x, t + m * x], u = [v.co, v.tan * v.co], n = [-u[1], u[0]], p = v.d.q, q = P(v.inf0, v.tan, xL), en = (s, h) => [q[0] + u[0] * s + n[0] * h, q[1] + u[1] * s + n[1] * h];
  return { xL, ala: xw > 1 ? [[0, a], P(a, k.tani, xL), P(b, k.tani, xw), [0, b]] : [[0, a], P(a, k.tani, xL), [0, v.inf0]], alma: xw > 1 ? [[0, b], P(b, k.tani, xw), [0, v.inf0]] : null, ch: e ? [en(-e / 2, p.tf), en(e / 2, p.tf), en(e / 2, p.h - p.tf), en(-e / 2, p.h - p.tf)] : null };
}
/* Alma y ala de una cartela en el espacio: prismas {B, h}, en metros */
function solidosCartela(J, v) {
  const c = contornoCartela(v), k = v.ca, P = (p, y) => V.add(J.O, V.add(V.add(V.mul(J.zc, v.s * (J.d.q.h / 2 + p[0]) / 1000), V.mul(J.up, p[1] / 1000)), V.mul(J.yc, (v.xo + y) / 1000))), s = (L, b) => ({ B: L.map(p => P(p, -b / 2)), h: V.mul(J.yc, b / 1000) }); return [...(c.alma ? [s(c.alma, k.tw)] : []), s(c.ala, k.b)];
}
const textoCartela = k => `${_fx(k.L, 0)} × ${_fx(k.h, 0)} mm`;

/* ---------- Sección a s mm de la cara del pilar ---------- */
/* Rigidez: la viga entera más el alma y el ala de la cartela. S: momento estático respecto al eje de la viga, hacia abajo */
function rigidezCartela(d, k, s) {
  const e = k.h * (1 - Math.max(0, s) / k.L); if (e < 1e-6) return null; const tv = Math.min(e, k.tf / k.cos), hw = e - tv, af = k.b * tv * k.cos ** 4, aw = hw * k.tw, zf = d.q.h / 2 + e - tv / 2, zw = d.q.h / 2 + hw / 2; // el ala, inclinada: cos³ por su longitud y su fuerza
  return { A: d.A + af + aw, S: af * zf + aw * zw, I: d.Iy + af * zf * zf + aw * (zw * zw + hw * hw / 12), Iz: d.Iz + af * k.b ** 2 / 12, J: d.It + (k.b * k.tf ** 3 + hw * k.tw ** 3) / 3 };
}
/* Resistencia, sin contar el ala de la viga que queda en medio. abajo: la compresión está abajo; N: axil de compresión */
function seccionCartela(d, k, s, abajo, N = 0) {
  const p = d.q, e = k.h * (1 - Math.max(0, s) / k.L), tv = k.tf / k.cos, hw = e - tv; if (hw <= 0) return null; const h2 = p.h / 2, bf = k.b * k.cos ** 2, f0 = k.fy / GM0_AC; // ancho del ala con el que tv·bf·fy es su fuerza horizontal
  const R = [[-h2, -h2 + p.tf, p.b], [-h2 + p.tf, h2, p.tw], [h2, h2 + hw, k.tw], [h2 + hw, h2 + e, bf]], A = R.reduce((t, [a, b, w]) => t + (b - a) * w, 0), zG = R.reduce((t, [a, b, w]) => t + (b * b - a * a) / 2 * w, 0) / A, I = R.reduce((t, [a, b, w]) => t + (b ** 3 - a ** 3) / 3 * w, 0) - A * zG * zG;
  let q = A / 2, zp = 0; for (const [a, b, w] of R) { if (q <= (b - a) * w) { zp = a + q / w; break; } q -= (b - a) * w; }
  const Wpl = R.reduce((t, [a, b, w]) => t + (zp <= a ? w * ((b - zp) ** 2 - (a - zp) ** 2) / 2 : zp >= b ? w * ((zp - a) ** 2 - (zp - b) ** 2) / 2 : w * ((zp - a) ** 2 + (b - zp) ** 2) / 2), 0), We = I / Math.max(h2 + e - zG, zG + h2);
  const mucho = N > 0.05 * A * f0, al = mucho ? 1 : Math.max(0, Math.min(1, abajo ? 0.5 - zp / d.c : 0.5 + zp / d.c)), ev = d.eps, cl2 = d.c / p.tw <= (al > 0.5 ? 456 * ev / (13 * al - 1) : al > 1e-6 ? 41.5 * ev / al : 1e9) && d.cf <= 10 * ev && (k.b - k.tw) / 2 / k.tf <= 10 * ev && (!(abajo || mucho) || hw / k.tw <= 38 * ev);
  return { A, zG, zp, Wpl, Wel: We, W: cl2 ? Wpl : We, pl: cl2, Av: d.Avz + hw * k.tw, hw, tv, f0, Rf: k.b * k.tf * k.cos * f0 };
}
/* Comprobación con los esfuerzos S = [N, Vy, Vz, T, My, Mz] en el eje de la viga: suma lineal, con el momento respecto al centro de la sección.
   La torsión y el cortante lateral los lleva la viga sola, y quitan resistencia igual que en ella */
function resistenciaCartela(d, k, s, S) {
  const M0 = S[4] * k.zs, N = S[0], g0 = seccionCartela(d, k, s, M0 > 0, -N); if (!g0) return null; const M = M0 + N * g0.zG, g = M * M0 >= 0 ? g0 : seccionCartela(d, k, s, M > 0, -N), sola = resistencia(d, S), ry = sola.vy > 0.5 ? Math.min(1, (2 * sola.vy - 1) ** 2) : 0, VR = g.Av * g.f0 / Math.sqrt(3) * Math.sqrt(Math.max(1e-6, 1 - sola.tau / (1.25 * sola.tR))), v = Math.abs(S[2]) / VR, ro = v > 0.5 ? Math.min(1, (2 * v - 1) ** 2) : 0, NR = g.A * g.f0, MR = Math.max(1, g.W * g.f0 * (1 - ro)), MzR = Math.max(1, (g.pl ? d.Wplz : d.Welz) * g.f0 * (1 - ry));
  return { eta: Math.abs(N) / NR + Math.abs(M) / MR + Math.abs(S[5]) / MzR, v, N, M, NR, MR, MR0: g.W * g.f0, VR, pl: g.pl, h: d.q.h + k.h * (1 - Math.max(0, s) / k.L) };
}

/* ---------- En el cálculo ---------- */
/* Cartelas que cuentan, por barra completa: Map(pz → [{nudo (m desde el principio de la barra), cara, fin, dir, c, d, id}]) */
function cartelasCalculo(m) {
  const k = 'cartelas'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const R = new Map();
  if (m.barras.some(b => b.cai || b.caj)) for (const J of nudosUnion(m).lista) for (const v of J.vigas) if (v.ca) {
    let s = 0; for (const b of m.pieza(v.b.id).bs) { if (b.id === v.b.id) break; s += m.largo(b); } if (v.lado) s += m.largo(v.b); const dir = v.lado ? -1 : 1, cara = s + dir * v.cara; if (!R.has(v.b.pz)) R.set(v.b.pz, []); R.get(v.b.pz).push({ nudo: s, cara, fin: cara + dir * v.ca.L / 1000, dir, c: v.ca, d: v.d, id: J.id });
  }
  if (m._memo) m._memo.set(k, R); return R;
}
/* La cartela que hay en el punto x (m) de una barra completa y su distancia en mm a la cara del pilar, o null */
function cartelaEn(l, x) { for (const q of l || []) { const a = (x - q.nudo) * q.dir, s = (x - q.cara) * q.dir * 1000; if (a > -1e-9 && s < q.c.L - 1e-3) return { q, s: Math.max(0, s) }; } return null; }
/* Rigidez a lo largo de un tramo flexible que empieza en o y mide L, o null si ninguna cartela lo toca */
function perfilVariable(l, o, L, c, sec) {
  if (esPantalla(sec)) { const p = propiedades(sec), GA = p.E * 1e3 / (2 * (1 + NU.hormigon)) * p.A * 1e-6 * 5 / 6, r = { ...c, GAy: GA, GAz: GA }; return { l: [], cortes: [], cortante: true, en: () => r }; } // un muro también se deforma por cortante, con 5/6 de su área
  const q = (l || []).filter(k => Math.max(k.nudo, k.fin) > o + 1e-6 && Math.min(k.nudo, k.fin) < o + L - 1e-6); if (!q.length) return null; const E = propiedades(sec).E * 1e3, G = E / (2 * (1 + NU.acero));
  const cortes = q.flatMap(k => [0, 0.25, 0.5, 0.75, 1].map(f => k.cara + (k.fin - k.cara) * f - o)).filter(x => x > 1e-9 && x < L - 1e-9).sort((a, b) => a - b);
  return { l: q, cortes, en: x => { const k = cartelaEn(q, o + x), r = k && rigidezCartela(k.q.d, k.q.c, k.s); return r ? { EA: E * r.A * 1e-6, EIy: E * r.I * 1e-12, EIz: E * r.Iz * 1e-12, GJ: G * r.J * 1e-12, ES: -k.q.c.zs * E * r.S * 1e-9 } : c; } };
}
/* Deformaciones de la sección [ε, γy, γz, θ', χy, χz] con unos esfuerzos: ε = u', χy = −w'', χz = v''. Las de cortante, solo si se dan GAy y GAz */
const _defSec = (r, S) => { const ES = r.ES || 0, D = r.EA * r.EIy - ES * ES; return [(r.EIy * S[0] - ES * S[4]) / D, r.GAy ? S[1] / r.GAy : 0, r.GAz ? S[2] / r.GAz : 0, S[3] / r.GJ, (r.EA * S[4] - ES * S[0]) / D, S[5] / r.EIz]; };
const GAUSS5 = [[-0.9061798459386640, 0.2369268850561891], [-0.5384693101056831, 0.4786286704993665], [0, 0.5688888888888889], [0.5384693101056831, 0.4786286704993665], [0.9061798459386640, 0.2369268850561891]], _SIN_CARGA = { s: [], p: [] }, _uno6 = k => Array.from({ length: 6 }, (_, i) => +(i === k));
function _puntosVar(L, va, mas = []) { const xs = [...new Set([0, L, ...va.cortes, ...mas.filter(x => x > 1e-9 && x < L - 1e-9)])].sort((a, b) => a - b), o = []; for (let i = 1; i < xs.length; i++) { const h = xs[i] - xs[i - 1]; if (h > 1e-12) for (const [g, w] of GAUSS5) o.push([xs[i - 1] + h * (g + 1) / 2, w * h / 2]); } return o; }
/* Matriz de rigidez local de un tramo de sección variable, por flexibilidades: con el final fijo, F = ∫Bᵀ·f·B dx sobre las fuerzas del inicio */
function rigidezVariable(L, va) {
  const F = Array.from({ length: 6 }, () => new Array(6).fill(0)); for (const [x, w] of _puntosVar(L, va)) { const B = [0, 1, 2, 3, 4, 5].map(k => esfuerzosEn(null, _uno6(k), _SIN_CARGA, x)), r = va.en(x), D = B.map(S => _defSec(r, S)); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (let k = 0; k < 6; k++) F[i][j] += w * B[i][k] * D[j][k]; }
  const K = va.K = _inversa(F), C = [0, 1, 2, 3, 4, 5].map(k => esfuerzosEn(null, _uno6(k), _SIN_CARGA, L)), G = new Float64Array(144); // C: fuerzas del final que equilibran a cada una del inicio
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { G[i * 12 + j] = K[i][j]; let v = 0; for (let k = 0; k < 6; k++) v += K[i][k] * C[k][j]; G[i * 12 + 6 + j] = G[(6 + j) * 12 + i] = v; }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { let v = 0; for (let k = 0; k < 6; k++) v += C[k][i] * G[k * 12 + 6 + j]; G[(6 + i) * 12 + 6 + j] = v; } return G;
}
/* Cargas nodales equivalentes de un tramo de sección variable, como las de equivalentes() */
function equivVariable(L, va, segs, puntos) {
  const cg = { s: segs, p: puntos }, D = new Array(6).fill(0), cero = [0, 0, 0, 0, 0, 0]; for (const [x, w] of _puntosVar(L, va, [...segs.flatMap(s => [s.a, s.b]), ...puntos.map(p => p.x)])) { const d = _defSec(va.en(x), esfuerzosEn(null, cero, cg, x)); for (let k = 0; k < 6; k++) { const B = esfuerzosEn(null, _uno6(k), _SIN_CARGA, x); for (let i = 0; i < 6; i++) D[k] += w * B[i] * d[i]; } }
  const Fi = va.K.map(f => -f.reduce((s, v, k) => s + v * D[k], 0)); return [...Fi, ...esfuerzosEn(null, Fi, cg, L)].map(v => -v);
}

/* ---------- En la unión ---------- */
/* Esfuerzos de una combinación en la barra b, a «dist» metros del nudo que tiene en «lado», aunque caiga en otro de sus tramos. En N y N·mm */
function esfuerzoA(R, b, lado, c, dist) {
  const l = R.P.dePz.get(b.pz), e0 = l.find(e => e.b.id === b.id), s = lado ? e0.o0 + e0.L0 - dist : e0.o0 + dist, e = l.find(q => s >= q.o0 - 1e-9 && s <= q.o0 + q.L0 + 1e-9) || e0; return esfuerzosEn(e, c.F[e.k], _cargasCaso(e, c), Math.max(0, Math.min(e.L, s - e.o))).map((v, k) => v * (k < 3 ? 1e3 : 1e6));
}
/* Lo que añade la cartela a la comprobación de la unión. w: soldaduras de la viga; Rst: chapas en la punta, a los dos lados del alma de la viga */
function comprobarCartela(v, i, w, fijo, Fz, pon, desde = 'del pilar') {
  const k = v.ca, d = v.d, p = d.q, n = v.nombre, G = 'Cartela', f0 = d.fy / GM0_AC, sen = k.tan * k.cos, zv = p.h - p.tf, dw = d.c, bn = (p.b - p.tw) / 2 - Math.ceil((p.r + 2) / 5) * 5, Rala = p.b * p.tf * f0, be = k.tf / sen + 2 * Math.SQRT2 * w.apu + 5 * (p.tf + p.r), om = omegaUnion(1, be * p.tw / d.Avz), lp = 0.932 * Math.sqrt(be * dw * d.fy / (E_AC * p.tw * p.tw)), ro = lp <= 0.72 ? 1 : (lp - 0.2) / (lp * lp);
  const pun = Fz.map(c => { const S = c.v[i].pt, M = S[4] * k.zs, F = Math.sign(-M / zv + S[0] / 2) * Math.min(Math.abs(-M / zv + S[0] / 2), Rala), T = Math.abs(F) * k.tan, sc = Math.abs(S[0]) / d.A + Math.abs(M) * dw / 2 / d.Iy, kw = sc > 0.7 * d.fy ? Math.max(0.1, 1.7 - sc / d.fy) : 1, R0 = om * be * p.tw * f0; return { c, S, F, T, R: F < 0 ? Math.min(kw * R0, om * kw * ro * be * p.tw * d.fy / GM1_AC) : R0 }; });
  w.rp = fijo ?? (pun.some(q => q.T > q.R) ? 1 : 0); w.trp = ESP_UNI.find(t => t >= Math.max(p.tw, bn / (14 * d.eps)) - 1e-9) || 40; w.arp = Math.max(3, _mm5(w.trp * d.fy / GM0_AC / (Math.SQRT2 * w.fwc))); const Rst = w.rp ? 2 * bn * w.trp * f0 : 0;
  for (const { c, S, F, T, R } of pun) {
    const r = resistencia(d, S), ev = Math.max(r.eta, r.vz), T1 = Math.abs(fuerzasAlas(v, c.v[i])[1]), fw = w.fwc;
    pon('cfin', G, 'La viga sola, donde acaba la cartela', 'EN 1993-1-1 6.2.9', ev, () => `N = ${_ekN(S[0])}, M = ${_ekNm(S[4])} (resiste ${_ekNm(r.MyR)}), V = ${_ekN(Math.abs(S[2]))}, a ${_fx(k.L, 0)} mm ${desde} (${n})`, c.nombre, 'cvig' + i);
    if (T > 1) pon('cpun', G, 'Alma de la viga en la punta de la cartela', 'EN 1993-1-8 6.2.6.2', T / (R + Rst), () => `${_ekN(T)} ≤ ${_ekN(R + Rst)}: el ala de la cartela ${F < 0 ? 'empuja' : 'tira de'} la viga al cambiar de dirección (${n}${w.rp ? `; con chapas de ${_fx(w.trp, 0)} mm en la viga, a los dos lados del alma` : ''})`, c.nombre, 'cpun' + i);
    if (Math.abs(F) > 1) pon('cpts', G, 'Soldadura del ala de la cartela en la punta', 'EN 1993-1-8 4.5.3', Math.SQRT2 * Math.abs(F) / (w.apu * w.lfi) / fw, () => `garganta ${_fx(w.apu, 1)} mm: ${_ekN(Math.abs(F))} en ${_fx(w.lfi, 0)} mm de cordón (${n})`, c.nombre, 'cpun' + i);
    if (T1 > 1) pon('csol', G, 'Soldadura del alma de la cartela', 'EN 1993-1-8 4.5.3', Math.sqrt(3) * T1 / (2 * k.al * k.L) / fw, () => `garganta ${_fx(k.al, 1)} mm: ${_ekN(T1)} en 2 cordones de ${_fx(k.L, 0)} mm, contra la viga y contra el ala de la cartela (${n})`, c.nombre, 'calm' + i);
  }
  const hw = k.h - k.tf / k.cos, li = 42 * d.eps, geo = (id, nombre, ref, eta, val) => pon(id, G, nombre, ref, eta, () => `${val} (${n})`, '');
  geo('cang', 'Inclinación de la cartela', 'EN 1993-1-8 6.2.6.7(3)', k.tan, `${_fx(Math.atan(k.tan) * 180 / Math.PI, 0)}° ≤ 45°`); geo('cala', 'Grosor del ala de la cartela', 'EN 1993-1-8 6.2.6.7(3)', p.tf / k.tf, `${_fx(k.tf, 1)} mm ≥ ala de la viga = ${_fx(p.tf, 1)} mm`); geo('calm', 'Grosor del alma de la cartela', 'EN 1993-1-8 6.2.6.7(3)', p.tw / k.tw, `${_fx(k.tw, 1)} mm ≥ alma de la viga = ${_fx(p.tw, 1)} mm`);
  geo('cesb', 'Esbeltez del alma de la cartela', 'EN 1993-1-1 tabla 5.2', Math.max(0, hw) / k.tw / li, `${_fx(Math.max(0, hw), 0)}/${_fx(k.tw, 1)} = ${_fx(Math.max(0, hw) / k.tw, 1)} ≤ 42·ε = ${_fx(li, 1)}`);
}

/* ---------- Sugerencia ---------- */
/* Lo que aprovecha la viga sola, con todas las ELU, a «dist» metros del nudo: si no se dice, en la cara del pilar */
const etaEnCara = (R, v, dist = v.cara) => Math.max(0, ...R.casos.filter(c => c.tipo === 'ELU').map(c => { const r = resistencia(v.d, esfuerzoA(R, v.b, v.lado, c, dist)); return Math.max(r.eta, r.vz); }));
const PERP_UNION = new Set(['ppan', 'pcar', 'pcha', 'psol', 'psolv', 'pviga', 'pgmax']);
/* Vigas de una unión, r, a las que una cartela podría ayudar: no cumplen por el momento que tienen junto al pilar, o no cumple su unión ni con los refuerzos automáticos.
   A: comprobación de las barras. [{v, eta}] */
function vigasConCartela(m, R, r, A) {
  const { J } = r; if (J.emp === 'rec') return []; /* en una viga recta no se propone: ahí no es habitual */ const gen = validarUni(m.uni), l = J.vigas.map((v, i) => { if (v.ca) return { v, i, eta: 0 }; const e = etaEnCara(R, v), p = A.barras.find(b => b.pz === v.b.pz), f = p ? p.comp.filter(c => /^(sec|est|vue)$/.test(c.id) && c.eta > 1.0001) : []; const o = J.emp && f.length ? otroExtremo(m, v) : null, otro = o && etaEnCara(R, o.v) > e; /* en una cumbrera, solo si es ahí donde más trabaja la viga: si es en el pilar, la cartela va en el pilar */ return { v, i, viga: e > 1.0001 ? 2 : 1, eta: f.length && !otro && e > 1.05 * etaEnCara(R, v, vanoCartela(m, v.b, v.lado) / 2) ? Math.max(e, ...f.map(c => c.eta)) : e }; }), mal = l.filter(q => q.eta > 1.0001); if (mal.length || r.cumple) return mal;
  const u = m.nudo(J.id).uni || {}, a = Object.keys(u).length ? dimensionarUnion(J, esfuerzosUnion(J, R), u.ti ? { ti: u.ti } : {}, gen) : r, f = a.comp.filter(c => c.eta > 1.0001 && !PERP_UNION.has(c.id)); if (a.cumple || !f.length) return [];
  const suyas = l.filter(q => !q.v.ca && ['viga-sup', 'viga-inf', 'sol-sup', 'sol-inf', 'alma-sup', 'alma-inf', 'ala-sup', 'ala-inf', 'solv', 'tes'].some(z => a.zonas[z + q.i] > 1.0001)); return (suyas.length ? suyas : l.filter(q => !q.v.ca)).map(q => ({ ...q, viga: 0, eta: Math.max(q.eta, ...f.map(c => c.eta)) }));
}
/* La misma viga en el nudo del otro extremo de su vano, si allí también puede llevar cartela */
function otroExtremo(m, v) {
  const l = m.pieza(v.b.id).bs; let k = l.findIndex(q => q.id === v.b.id); for (; l[k]; k += v.lado ? -1 : 1) if (corteDe(m, l[k], v.lado ? 0 : 1)) break; const b = l[k]; if (!b) return null; const id = v.lado ? b.i : b.j, J = nudosUnion(m).lista.find(q => q.id === id), w = J && J.vigas.find(q => q.b.id === b.id); return w ? { id, v: w } : null;
}
const PRUEBAS_CART = [[0.1, 0.5], [0.1, 0.75], [0.1, 1], [0.15, 1], [0.15, 1.25]]; // largo respecto a la luz y alto respecto al canto
/* Busca la cartela más pequeña con la que cumple todo, repitiendo el cálculo entero con cada una. Es un generador: para entre prueba y prueba, para no parar el programa.
   U y A: comprobaciones de ahora. Devuelve {bien, medidas, ext, antes, despues} o {bien: false, fallos} */
function* buscarCartela(m, R, U, A, id, casos) {
  const r0 = U.lista.find(q => q.id === id), l0 = r0 ? vigasConCartela(m, R, r0, A) : []; if (!l0.length) return null; const antesU = new Map(U.lista.map(q => [q.id, q.eta])), antesA = new Map(A.barras.map(b => [b.pz, b.eta])), antes = Math.max(...l0.map(q => q.eta)), viga = Math.max(...l0.map(q => q.viga)); // 2: la viga falla en la cara del pilar; 1: falla por pandeo o vuelco con su momento mayor ahí; 0: falla la unión
  // ext: extremos con cartela. Empieza por los que fallan en este nudo y crece si, al ponerlas, lo que falla es el otro extremo de la viga u otra viga de los mismos nudos
  const enNudo = new Map(U.lista.map(q => [q.id, q.J])), ext = [], pon = (n, v) => { if (v.ca || ext.length > 11 || ext.some(e => e.b === v.b.id && e.lado === v.lado)) return 0; const J = enNudo.get(n), vs = J.emp ? J.vigas : [v] /* en un empalme, las dos vigas llevan la misma */, luz = Math.min(...vs.map(w => sitioCartela(m, w.b, w.lado, w.cara).luz)); vs.forEach(w => ext.push({ id: n, b: w.b.id, lado: w.lado, pz: w.b.pz, h: w.d.q.h, luz, v: w })); return 1; }, peor = (e, a) => e > 1.0001 && e > (a || 0) + (a > 1.0001 ? 0.05 : 0) /* lo que ya no cumplía tiene su propia solución: solo cuenta si empeora */;
  l0.forEach(q => pon(id, q.v)); for (const q of l0) { const o = otroExtremo(m, q.v); if (o && etaEnCara(R, o.v) > 1.0001) pon(o.id, o.v); }
  const probar = ([kl, kh]) => {
    const q = new Modelo(); q.cargar(m.texto()); ext.forEach(e => { q.barra(e.b)[e.lado ? 'caj' : 'cai'] = { s: 1 }; }); q._memo = new Map(); const st = ext.map(e => sitioCartela(q, q.barra(e.b), e.lado, e.v.cara).tope); // el sitio que hay con todas las que se van a poner
    const med = ext.map((e, i) => { const emp = enNudo.get(e.id).emp, tope = emp ? Math.min(...st.filter((_, k) => ext[k].id === e.id)) : st[i], r = largoCartela(e.v, emp), h = Math.max(50, Math.min(multiplo(kh * e.h, 10), Math.floor(tope / r / 10 + 1e-6) * 10)) /* ni más alta de lo que pide el sitio que hay */, l = Math.floor(Math.min(tope, Math.max(multiplo(kl * e.luz, 50), multiplo(1.5 * h, 50), multiplo(r * h, 50))) + 1e-6); q.barra(e.b)[e.lado ? 'caj' : 'cai'] = { s: 1, l, h }; return { l, h, tope }; }); q._memo = new Map();
    let S; try { S = calcularEstructura(q, casos); } catch { return { fallos: [{ t: 'calculo', eta: 9 }], med }; } const V2 = comprobarUniones(q, S), C = contextoAcero(q), nudos = new Set(ext.map(e => e.id)), vigas = new Set(ext.map(e => e.pz)), F = []; let des = 0;
    for (const u of V2.lista) { if (nudos.has(u.id)) des = Math.max(des, u.eta); if (nudos.has(u.id) ? !u.cumple : peor(u.eta, antesU.get(u.id))) F.push(...u.comp.filter(c => c.eta > 1.0001).map(c => ({ t: 'union', id: u.id, suya: nudos.has(u.id), c, eta: c.eta }))); }
    for (const z of q.piezas()) { if (z.sec.mat !== 'acero') continue; const suya = vigas.has(z.pz); if (!suya && !z.bs.some(b => nudos.has(b.i) || nudos.has(b.j)) && F.length) continue; const p = comprobarPieza(C, S, z); if (suya) des = Math.max(des, p.eta); if (suya ? !p.cumple : peor(p.eta, antesA.get(z.pz))) F.push(...p.comp.filter(c => c.eta > 1.0001).map(c => ({ t: 'barra', pz: z.pz, nombre: 'B' + z.id, pilar: p.pilar, suya, c, eta: c.eta, L: p.L / 1000 }))); }
    return { fallos: F, med, des };
  };
  const amplia = f => { let n = 0; for (const e of [...ext]) { const o = otroExtremo(m, e.v), J = U.lista.find(u => u.id === e.id).J; if (o && f.some(x => (x.t === 'union' && x.id === o.id) || (x.t === 'barra' && x.suya && x.pz === e.pz && /^(sec|est|vue)$/.test(x.c.id)))) n += pon(o.id, o.v); if (f.some(x => x.t === 'union' && x.id === e.id)) for (const v of J.vigas) if (etaEnCara(R, v) > 0.85) n += pon(e.id, v); } return n; };
  // primero la mayor: si tampoco basta por algo que con menos cartela va peor, no hay más que probar
  const ultima = PRUEBAS_CART[PRUEBAS_CART.length - 1]; let g = probar(ultima); yield; for (let k = 0; k < 4 && g.fallos.length && amplia(g.fallos); k++) { g = probar(ultima); yield; } let mejor = g;
  const sinRemedio = g.fallos.some(f => f.t === 'barra' && f.suya); if (!sinRemedio) for (const p of PRUEBAS_CART.slice(0, -1)) { const x = probar(p); yield; if (!x.fallos.length) { g = x; break; } if (mejor.fallos.length && Math.max(...x.fallos.map(f => f.eta)) < Math.max(...mejor.fallos.map(f => f.eta))) mejor = x; }
  if (!g.fallos.length) return { bien: true, viga, antes, despues: g.des, ext: ext.map((e, i) => ({ ...e, ...g.med[i] })) }; return { bien: false, viga, antes, fallos: mejor.fallos, ext: ext.map((e, i) => ({ ...e, ...mejor.med[i] })) };
}
