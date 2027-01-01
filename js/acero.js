/* Comprobación de barras de acero (EN 1993-1-1 / Código Estructural, Anejo 22; longitudes de pandeo de pilares, CTE DB SE-A 6.3.2.5).
   Solo comprueba: no cambia ningún perfil. Unidades: N, mm y MPa. N positivo a tracción.
   Tensiones con los momentos del cálculo: σ = N/A + My·z/Iy − Mz·y/Iz */
'use strict';
const GM0_AC = 1.05, GM1_AC = 1.05, GM2_AC = 1.25, E_AC = 210000, G_AC = 80770;
/* Datos generales: tx, ty 1 si la estructura es traslacional en X o en Y; fl y ds, límites L/fl de flecha y H/ds de desplome (0: no); zg: carga en el ala superior */
const ACE_DEF = () => ({ tx: 1, ty: 1, fi: 400, fc: 350, fa: 300, ant: 'pp', ds: 250, zg: 1 }); // fi: L/fi de integridad (500 tabiques frágiles, 400 ordinarios, 300 el resto, 0 no); fc confort; fa apariencia
function validarAce(a) {
  const d = ACE_DEF(); if (!a || typeof a !== 'object') return d; for (const k of ['tx', 'ty', 'zg']) if (a[k] === 0 || a[k] === 1) d[k] = a[k];
  if (a.fl !== undefined && a.fa === undefined) a = { ...a, fa: a.fl }; if ([0, 300, 400, 500].includes(a.fi)) d.fi = a.fi; if (a.ant === 'perm') d.ant = 'perm';
  for (const k of ['fc', 'fa', 'ds']) if (a[k] === 0 || (Number.isFinite(a[k]) && a[k] >= 50 && a[k] <= 2000)) d[k] = a[k]; return d;
}
/* Datos de una barra (sin definir: automático): by, bz coeficientes de pandeo; lt separación de arriostramientos contra el vuelco, en m;
   un: unión de los perfiles dobles; pa, pb, pt: separación, ancho y grosor de las presillas, en mm */
const UNION_DOBLE = { pres: 'Con presillas o forros', cont: 'Soldados en continuo' };
const UNION_ANGULAR = { mayor: 'Por el ala mayor', menor: 'Por el ala menor', no: 'Centrada (por las dos alas)' };
const RANGO_ACE = { by: [0.1, 20], bz: [0.1, 20], lt: [0.05, 100], pa: [50, 20000], pb: [20, 1000], pt: [3, 60] };
function validarBarraAce(a) {
  if (!a || typeof a !== 'object') return null; const o = {}; for (const [k, [lo, hi]] of Object.entries(RANGO_ACE)) if (Number.isFinite(a[k]) && a[k] >= lo && a[k] <= hi) o[k] = a[k];
  if (UNION_DOBLE[a.un]) o.un = a.un; if ([0, 300, 400, 500].includes(a.fi)) o.fi = a.fi; if (UNION_ANGULAR[a.ua]) o.ua = a.ua; return Object.keys(o).length ? o : null;
}

/* ---------- Sección ---------- */
const _recorte = (P, eje, c, s) => {
  const o = [], d = q => s * (q[eje] - c); P.forEach((a, i) => { const b = P[(i + 1) % P.length], u = d(a), v = d(b); if (u >= 0) o.push(a); if ((u > 0 && v < 0) || (u < 0 && v > 0)) o.push([a[0] + (b[0] - a[0]) * u / (u - v), a[1] + (b[1] - a[1]) * u / (u - v)]); }); return o;
};
function moduloPlastico(pol, eje) {
  const v = pol.flatMap(p => p.ext.map(q => q[eje])), parte = (c, s) => pol.reduce((t, p) => { const Q = _recorte(p.ext, eje, c, s); if (Q.length < 3) return t; const g = integrales(Q); return [t[0] + g.A, t[1] + (eje ? g.Sy : g.Sz)]; }, [0, 0]);
  let a = Math.min(...v), b = Math.max(...v); for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (parte(c, 1)[0] > parte(c, -1)[0]) a = c; else b = c; }
  const c = (a + b) / 2, S = parte(c, 1), I = parte(c, -1); return S[1] - c * S[0] - I[1] + c * I[0];
}
/* ∫z·(y² + z²)dA, para la asimetría en el vuelco de las secciones en T */
function _asimetria(pol) {
  let t = 0; const g = Math.sqrt(0.6), G = [[-g, 5 / 9], [0, 8 / 9], [g, 5 / 9]];
  for (const { ext } of pol) ext.forEach((a, i) => { const b = ext[(i + 1) % ext.length], c = a[0] * b[1] - a[1] * b[0]; for (const [u, w] of G) { const s = (u + 1) / 2, y = a[0] + (b[0] - a[0]) * s, z = a[1] + (b[1] - a[1]) * s; t += w / 2 * c * z * (y * y + z * z) / 5; } }); return t;
}
const _datosAc = new Map();
function datosAcero(sec) {
  const k = JSON.stringify(sec); if (_datosAc.has(k)) return _datosAc.get(k);
  const p = propiedades(sec), pol = geometriaSeccion(sec, 16), q = PERFILES[sec.tipo][sec.perfil], n = sec.doble ? 2 : 1, D = sec.doble && sec.doble.disp, I = FAM_I.includes(sec.tipo), U = FAM_U.includes(sec.tipo), tb = FAM_TUBO.includes(sec.tipo), cf = FAM_CONF.includes(sec.tipo);
  const tf = q.tf || q.t, tw = q.tw || q.t, { fy, fu } = aceroPl(sec.grado, Math.max(tf, tw)), hw = q.h - 2 * tf;
  const d = { sec, tipo: sec.tipo, n, D, I, U, tb, conf: cf, q, pol, A: p.A, Iy: p.Iy, Iz: p.Iz, Iyz: p.Iyz, Imin: p.Imin, h: p.h, b: p.b, fy, fu, eps: Math.sqrt(235 / fy), It: torsionJ(sec), tmax: Math.max(tf, tw), vert: pol.flatMap(g => g.ext), tw };
  d.iy = Math.sqrt(p.Iy / p.A); d.iz = Math.sqrt(p.Iz / p.A); d.imin = Math.sqrt(p.Imin / p.A); d.Wely = p.Wy; d.Welz = p.Wz; d.Wply = moduloPlastico(pol, 1); d.Wplz = moduloPlastico(pol, 0);
  if (I) { d.Avz = n * Math.max(p.A / n - 2 * q.b * tf + (tw + 2 * q.r) * tf, hw * tw); d.Avy = n * 2 * q.b * tf; }
  else if (U) { d.Avz = n * Math.max(p.A / n - 2 * q.b * tf + (tw + q.r) * tf, hw * tw); d.Avy = n * 2 * (q.b - tw) * tf; }
  else if (sec.tipo === 'CHS') d.Avz = d.Avy = 2 * p.A / Math.PI;
  else if (tb) { d.Avz = p.A * q.h / (q.b + q.h); d.Avy = p.A * q.b / (q.b + q.h); }
  else if (cf) { d.Avz = (q.h - q.t) * q.t; d.Avy = 2 * (q.b - q.t) * q.t; }
  else { const e = D === 'espaldaC'; d.Avz = n * 0.9 * (e ? q.b : q.h) * tw; d.Avy = n * 0.9 * (e ? q.h : q.b) * tw; }
  d.c = I || U ? hw - 2 * q.r : tb && sec.tipo !== 'CHS' ? q.h - 3 * q.t : 0; d.cf = I ? (q.b - tw - 2 * q.r) / 2 / tf : U ? (q.b - tw - q.r) / tf : tb && sec.tipo !== 'CHS' ? (q.b - 3 * q.t) / q.t : 0;
  // alabeo y centro de esfuerzos cortantes, desde el centro de gravedad; sim: eje de simetría cuyo pandeo se acopla con la torsión
  d.Iw = 0; d.ys = d.zs = 0; d.sim = null;
  if (I) d.Iw = n * propiedades({ ...sec, doble: null }).Iz * (q.h - tf) ** 2 / 4;
  else if (U && !D) { const b = q.b - tw / 2, h = q.h - tf; d.ys = p.y0 + tw / 2 - 3 * b * b * tf / (6 * b * tf + h * tw); d.Iw = tf * b ** 3 * h * h / 12 * (3 * b * tf + 2 * h * tw) / (6 * b * tf + h * tw); d.sim = 'y'; }
  else if (U && D === 'espalda') d.Iw = p.Iz * (q.h - tf) ** 2 / 4;
  else if (sec.tipo === 'T' && !D) { d.zs = p.z1 - q.t / 2; d.sim = 'z'; }
  else if (sec.tipo === 'L' && !D) { d.ys = p.y0 + q.t / 2; d.zs = p.z0 + q.t / 2; d.sim = 'u'; }
  else if (sec.tipo === 'L' && D !== 'cruz') { d.zs = p.z0 + q.t / 2; d.sim = 'z'; }
  else if (cf) { const g = sectorial(lineaConformado(q, sec.tipo), q.t); d.Iw = g.Iw; d.ys = g.ys; d.zs = g.zs; d.sim = sec.tipo === 'C' ? 'y' : null; d.ef = efectivaConformado(d); }
  d.psi = d.sim === 'z' ? d.zs - 0.5 * _asimetria(pol) / p.Iy : 0; d.i02 = d.iy ** 2 + d.iz ** 2 + d.ys ** 2 + d.zs ** 2;
  d.cerrado = tb; d.caja = tb || D === 'cajon' || D === 'lado'; d.menor = (sec.tipo === 'L' && !D) || sec.tipo === 'Z'; // con las presillas, los dobles trabajan a torsión como un cajón; L y Z pandean alrededor de su eje de menor inercia
  // curvas de pandeo (tabla 6.2; tubos conformados en frío: c; EN 1993-1-3 tabla 6.3: b) y de vuelco (tabla 6.4; conformados: b)
  d.cy = I ? (q.h / q.b > 1.2 && tf <= 40 ? 'a' : 'b') : sec.tipo === 'L' || cf ? 'b' : 'c'; d.cz = I && !D ? (q.h / q.b > 1.2 && tf <= 40 ? 'b' : 'c') : (sec.tipo === 'L' && !D) || cf ? 'b' : 'c'; d.clt = I ? (q.h / q.b <= 2 ? 'a' : 'b') : cf ? 'b' : 'd';
  _datosAc.set(k, d); return d;
}
/* Ancho eficaz (EN 1993-1-5 4.4): interior con ψ y kσ, o volado */
const rhoInterior = (l, ps = 1) => l <= 0.5 + Math.sqrt(0.085 - 0.055 * ps) ? 1 : Math.min(1, (l - 0.055 * (3 + ps)) / (l * l)), rhoVolado = l => l <= 0.748 ? 1 : Math.min(1, (l - 0.188) / (l * l));
const esbChapa = (bt, e, k) => bt / (28.4 * e * Math.sqrt(k));
/* Clase con el axil de compresión N de toda la barra; en clase 4, área eficaz */
function claseAcero(d, N) {
  const e = d.eps;
  if (d.conf) return { cl: 4, Aef: N > 0 ? d.ef.A : d.A };
  if (d.tipo === 'CHS') { const r = d.q.d / d.q.t; return { cl: r <= 50 * e * e ? 1 : r <= 70 * e * e ? 2 : r <= 90 * e * e ? 3 : 4, Aef: d.A }; } // la clase 4 de tubos redondos (EN 1993-1-6) no se calcula: se avisa en el texto
  if (!d.I && !d.U && !d.tb) { if (d.tipo !== 'L' || N <= 0) return { cl: 3, Aef: d.A }; const s = Math.max(d.q.h, d.q.b) / d.q.t; if (s <= 15 * e && (d.q.h + d.q.b) / (2 * d.q.t) <= 11.5 * e) return { cl: 3, Aef: d.A }; return { cl: 4, Aef: rhoVolado(esbChapa(s, e, 0.43)) * d.A }; }
  const n = Math.max(0, N) / d.n, s = d.c / d.tw, w2 = d.tb ? 2 : 1, al = Math.min(1, 0.5 * (1 + n / (w2 * d.c * d.tw * d.fy))), ps = Math.min(1, 2 * n / (d.A / d.n * d.fy) - 1);
  const w = s <= (al > 0.5 ? 396 * e / (13 * al - 1) : 36 * e / al) ? 1 : s <= (al > 0.5 ? 456 * e / (13 * al - 1) : 41.5 * e / al) ? 2 : s <= 42 * e / (0.67 + 0.33 * ps) ? 3 : 4;
  const f = d.tb ? (N > 0 ? (d.cf <= 33 * e ? 1 : d.cf <= 38 * e ? 2 : d.cf <= 42 * e ? 3 : 4) : 1) : d.cf <= 9 * e ? 1 : d.cf <= 10 * e ? 2 : 3, cl = Math.max(w, f); if (cl < 4) return { cl, Aef: d.A };
  const rw = rhoInterior(esbChapa(s, e, 4)), quita = d.n * w2 * (1 - rw) * d.c * d.tw + (d.tb ? 2 * (1 - rhoInterior(esbChapa(d.cf, e, 4))) * d.cf * d.q.t * d.q.t : 0); return { cl, Aef: d.A - quita };
}

/* ---------- Conformados de chapa fina (EN 1993-1-3) ---------- */
/* Línea media de C y Z: labio, ala, alma, ala, labio. Dimensiones a eje de chapa, con esquinas vivas (5.1(3)) */
function lineaConformado(q, tipo) { const t = q.t, h = q.h - t, b = q.b - t, c = q.c - t / 2, s = tipo === 'Z' ? -1 : 1; return [[s * b, -h / 2 + c], [s * b, -h / 2], [0, -h / 2], [0, h / 2], [b, h / 2], [b, h / 2 - c]]; }
/* Propiedades de una sección de pared delgada como líneas: tramos {p, q, partes: [[f0, f1, factor de espesor]]} */
function _propLinea(E, t) {
  let A = 0, Sy = 0, Sz = 0, Iyy = 0, Izz = 0, Iyz = 0, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const { p, q, partes } of E) for (const [f0, f1, k] of partes) {
    const a = [p[0] + (q[0] - p[0]) * f0, p[1] + (q[1] - p[1]) * f0], b = [p[0] + (q[0] - p[0]) * f1, p[1] + (q[1] - p[1]) * f1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) , w = t * k * l; if (w <= 0) continue;
    A += w; Sy += w * (a[1] + b[1]) / 2; Sz += w * (a[0] + b[0]) / 2; Iyy += w * (a[1] ** 2 + a[1] * b[1] + b[1] ** 2) / 3; Izz += w * (a[0] ** 2 + a[0] * b[0] + b[0] ** 2) / 3; Iyz += w * (2 * a[0] * a[1] + a[0] * b[1] + b[0] * a[1] + 2 * b[0] * b[1]) / 6;
    z0 = Math.min(z0, a[1], b[1]); z1 = Math.max(z1, a[1], b[1]); y0 = Math.min(y0, a[0], b[0]); y1 = Math.max(y1, a[0], b[0]);
  }
  const cy = Sz / A, cz = Sy / A; return { A, cy, cz, Iy: Iyy - A * cz * cz, Iz: Izz - A * cy * cy, Iyz: Iyz - A * cy * cz, z0: z0 - cz - t / 2, z1: z1 - cz + t / 2, y0: y0 - cy - t / 2, y1: y1 - cy + t / 2 };
}
/* Coordenada sectorial: centro de esfuerzos cortantes (ys, zs, respecto al centro de gravedad) y módulo de alabeo Iw */
function sectorial(P, t) {
  const g = _propLinea(P.slice(1).map((q, i) => ({ p: P[i], q, partes: [[0, 1, 1]] })), t), Q = P.map(([y, z]) => [y - g.cy, z - g.cz]), w = [0]; for (let i = 1; i < Q.length; i++) w.push(w[i - 1] + Q[i - 1][0] * Q[i][1] - Q[i - 1][1] * Q[i][0]);
  const S = (f, h) => { let s = 0; for (let i = 1; i < Q.length; i++) { const l = Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]), a0 = f(i - 1), a1 = f(i), b0 = h(i - 1), b1 = h(i); s += t * l * (2 * a0 * b0 + a0 * b1 + a1 * b0 + 2 * a1 * b1) / 6; } return s; };
  const W = i => w[i], Y = i => Q[i][0], Z = i => Q[i][1], uno = () => 1, Iwy = S(W, Y), Iwz = S(W, Z), Iy = S(Z, Z), Iz = S(Y, Y), Iyz = S(Y, Z), D = Iz * Iy - Iyz * Iyz;
  // ∫ωs·y = ∫ωs·z = 0 con ωs = ω − ys·z + zs·y
  const ys = (Iwz * Iz - Iwy * Iyz) / D, zs = (Iwz * Iyz - Iwy * Iy) / D, ws = i => w[i] - ys * Q[i][1] + zs * Q[i][0], A = S(uno, uno), m = S(ws, uno) / A;
  return { ys, zs, Iw: S(i => ws(i) - m, i => ws(i) - m) };
}
/* Sección eficaz de C o Z: compresión (área y desplazamiento del centro) y flexión alrededor de y con el ala de arriba o la de abajo comprimida.
   Abolladura de cada chapa (EN 1993-1-5) y pandeo por distorsión del conjunto ala-labio (EN 1993-1-3 5.5.3) */
function efectivaConformado(d) {
  const q = d.q, t = q.t, e = d.eps, P = lineaConformado(q, d.tipo), h = q.h - t, b = q.b - t, c = q.c - t / 2, nu = 0.3, kc = c / b <= 0.35 ? 0.5 : 0.5 + 0.83 * Math.cbrt((Math.min(c / b, 0.6) - 0.35) ** 2);
  const tr = (i, partes) => ({ p: P[i], q: P[i + 1], partes }), base = _propLinea([0, 1, 2, 3, 4].map(i => tr(i, [[0, 1, 1]])), t), info = {};
  // ala y labio comprimidos: [partes del labio, partes del ala] con el ala ordenada desde el alma hacia el labio; K muelle del alma
  const ala = (doble, clave) => {
    const rf = rhoInterior(esbChapa(b / t, e, 4)), bf = rf * b, rl = rhoVolado(esbChapa(c / t, e, kc)), cef = rl * c, be2 = bf / 2, As = t * (be2 + cef), zs = t * cef * cef / 2 / As, Is = t * cef ** 3 / 12 + t * cef * (cef / 2 - zs) ** 2 + t * be2 * zs * zs, b1 = (be2 * (b - be2 / 2) + cef * b) / (be2 + cef);
    const K = E_AC * t ** 3 / (4 * (1 - nu * nu)) / (b1 * b1 * h + b1 ** 3 + (doble ? 0.5 * b1 * b1 * h : 0)), scr = 2 * Math.sqrt(K * E_AC * Is) / As, ld = Math.sqrt(d.fy / scr), x = ld <= 0.65 ? 1 : ld < 1.38 ? 1.47 - 0.723 * ld : 0.66 / ld;
    info[clave] = { rf, rl, x, scr }; return { lab: [[1 - cef / c, 1, x]], ala: [[0, bf / 2 / b, 1], [1 - be2 / b, 1, x]] };
  };
  const inv = l => l.map(([a, f, k]) => [1 - f, 1 - a, k]); // el tramo va del labio al alma (abajo) o del alma al labio (arriba)
  // compresión: las dos alas, alma con ψ = 1
  const fN = ala(true, 'N'), rw = rhoInterior(esbChapa(h / t, e, 4)), aw = rw / 2, N = _propLinea([tr(0, fN.lab), tr(1, inv(fN.ala)), tr(2, [[0, aw, 1], [1 - aw, 1, 1]]), tr(3, fN.ala), tr(4, inv(fN.lab))], t);
  // flexión: ala comprimida arriba (tramos 3 y 4) o abajo (0 y 1); alma con ψ = −1 (kσ = 23,9): be1 = 0,4·beff junto al ala, be2 = 0,6·beff junto a la fibra neutra
  const W = arriba => {
    const fM = ala(false, arriba ? 'Ms' : 'Mi'), rb = rhoInterior(esbChapa(h / t, e, 23.9), -1), be = rb * h / 2, b1 = 0.4 * be / h, b2 = 0.5 - 0.6 * be / h, todo = [[0, 1, 1]];
    const alma = arriba ? [[0, 0.5 + 0.6 * be / h, 1], [1 - b1, 1, 1]] : [[0, b1, 1], [b2, 1, 1]], L = arriba ? [tr(0, todo), tr(1, todo), tr(2, alma), tr(3, fM.ala), tr(4, inv(fM.lab))] : [tr(0, fM.lab), tr(1, inv(fM.ala)), tr(2, alma), tr(3, todo), tr(4, todo)], g = _propLinea(L, t);
    return g.Iy / Math.max(g.z1, -g.z0);
  };
  const rz = Math.min(info.N.rf, rhoVolado(esbChapa(c / t, e, kc)));
  return { A: N.A, eNy: N.cy - base.cy, eNz: N.cz - base.cz, Wys: W(true), Wyi: W(false), Wy: Math.min(W(true), W(false)), Wz: rz * base.Iz / Math.max(base.y1, -base.y0), info, base };
}

/* ---------- Pandeo ---------- */
const ALFA_AC = { a: 0.21, b: 0.34, c: 0.49, d: 0.76 };
const chiAc = (l, c) => { if (l <= 0.2) return 1; const f = 0.5 * (1 + ALFA_AC[c] * (l - 0.2) + l * l); return Math.min(1, 1 / (f + Math.sqrt(f * f - l * l))); };
const eulerAc = (I, L) => Math.PI ** 2 * E_AC * I / (L * L);
/* Axil crítico de pandeo por torsión o por flexión y torsión (6.3.1.4); Infinity si no es posible */
function ncrTorsion(d, Ly, Lz, Lt) {
  if (d.caja) return Infinity; const NT = (G_AC * d.It + Math.PI ** 2 * E_AC * d.Iw / Lt ** 2) / d.i02; if (!d.sim) return NT;
  const Ns = d.sim === 'y' ? eulerAc(d.Iy, Ly) : d.sim === 'z' ? eulerAc(d.Iz, Lz) : eulerAc(d.Iy + d.Iz - d.Imin, Math.max(Ly, Lz)), r = (d.ys ** 2 + d.zs ** 2) / d.i02, x = NT / Ns; return Ns / (2 * (1 - r)) * (1 + x - Math.sqrt((1 - x) ** 2 + 4 * r * x));
}
/* Momento crítico de vuelco. C2zg: C2·zg de una carga sobre el ala comprimida, en mm; arriba: la compresión está arriba */
function mcrAcero(d, L, C1, C2zg, arriba) {
  if (d.D === 'cajon' || d.cerrado) return Infinity; const Iz = d.menor ? d.Imin : d.Iz, g = C2zg - d.psi * (arriba ? 1 : -1);
  return C1 * Math.PI ** 2 * E_AC * Iz / L ** 2 * (Math.sqrt(d.Iw / Iz + L * L * G_AC * d.It / (Math.PI ** 2 * E_AC * Iz) + g * g) - g);
}
/* Factor de momento equivalente (tabla B.3), con los momentos en el inicio, el centro y el final entre arriostramientos */
function cmAcero([a, s, b]) {
  const m = Math.max(Math.abs(a), Math.abs(s), Math.abs(b)); if (m < 1) return 0.9; const [Mh, Mo] = Math.abs(a) >= Math.abs(b) ? [a, b] : [b, a], ps = Mh ? Mo / Mh : 1; if (Math.abs(s - (a + b) / 2) < 0.02 * m) return Math.max(0.4, 0.6 + 0.4 * ps);
  if (Math.abs(Mh) >= Math.abs(s)) { const x = s / Mh; return Math.max(0.4, x >= 0 ? 0.2 + 0.8 * x : ps >= 0 ? 0.1 - 0.8 * x : 0.1 * (1 - ps) - 0.8 * x); }
  const x = Mh / s; return x >= 0 || ps >= 0 ? 0.95 + 0.05 * x : 0.95 + 0.05 * x * (1 + 2 * ps);
}
/* Flexión y compresión con pandeo (6.3.3, anejo B; conformados, EN 1993-1-3 6.2.5). N ≥ 0 a compresión. Sirve también para el cordón de un pilar empresillado.
   o: {Ly, Lz, Lt, C1, C2zg, arriba, Cmy, Cmz, CmLT, Mcr, l1} */
function estabilidad(d, N, My, Mz, o) {
  const { cl, Aef } = claseAcero(d, N), pl = cl <= 2 && (d.I || d.U || d.tb), NRk = Aef * d.fy, Wy = d.conf ? d.ef.Wy : pl ? d.Wply : d.Wely, Wz = d.conf ? d.ef.Wz : pl && (d.I || d.tb) && !d.D ? d.Wplz : d.Welz, lx = Nc => Math.sqrt(NRk / Nc), Ny = eulerAc(d.Iy, o.Ly), Nz = eulerAc(d.Iz, o.Lz);
  let lz = lx(Nz); if (o.l1) lz = Math.hypot(lz, o.l1 / (Math.PI * Math.sqrt(E_AC / d.fy))); // forros demasiado separados: esbeltez equivalente
  let ly = lx(Ny), lv = d.menor ? lx(eulerAc(d.Imin, Math.max(o.Ly, o.Lz))) : 0; if (o.bb) { ly = 0.5 + 0.7 * ly; lz = 0.5 + 0.7 * lz; lv = 0.35 + 0.7 * lv; } // angular unido por un ala (anejo BB.1.2)
  let xz = chiAc(lz, d.cz); const xy = chiAc(ly, d.cy); if (d.menor) { xz = Math.min(xz, chiAc(lv, 'b')); lz = Math.max(lz, lv); } // L y Z: eje de menor inercia
  const NT = ncrTorsion(d, o.Ly, o.Lz, o.Lt), xt = NT === Infinity ? 1 : chiAc(lx(NT), d.cz), xzt = Math.min(xz, xt), Mcr = o.Mcr || mcrAcero(d, o.Lt, o.C1, o.C2zg || 0, o.arriba), llt = Mcr === Infinity ? 0 : Math.sqrt(Wy * d.fy / Mcr), xlt = llt <= 0.2 ? 1 : chiAc(llt, d.clt);
  const ny = N / (xy * NRk / GM1_AC), nz = N / (xzt * NRk / GM1_AC), { Cmy, Cmz } = o, t = Math.max(0.15, o.CmLT - 0.25); let kyy, kyz, kzy, kzz;
  if (pl) { kyy = Cmy * (1 + Math.min(ly - 0.2, 0.8) * ny); kzz = Cmz * (1 + (d.I ? Math.min(2 * lz - 0.6, 1.4) : Math.min(lz - 0.2, 0.8)) * nz); kzy = lz < 0.4 ? Math.min(0.6 + lz, 1 - 0.1 * lz / t * nz) : 1 - 0.1 * Math.min(lz, 1) / t * nz; }
  else { kyy = Cmy * (1 + 0.6 * Math.min(ly, 1) * ny); kzz = Cmz * (1 + 0.6 * Math.min(lz, 1) * nz); kzy = 1 - 0.05 * Math.min(lz, 1) / t * nz; }
  kyy = Math.max(kyy, Cmy); kzz = Math.max(kzz, Cmz); kyz = pl ? 0.6 * kzz : kzz; if (d.cerrado) kzy = 0.6 * kyy; // sin deformación por torsión (tabla B.1)
  const NbRd = Math.min(xy, xzt) * NRk / GM1_AC, dM = d.conf && N > 0 ? N * Math.abs(d.ef.eNz) : 0, dMz = d.conf && N > 0 ? N * Math.abs(d.ef.eNy) : 0, MbRd = xlt * Wy * d.fy / GM1_AC, MzRd = Wz * d.fy / GM1_AC, my = (My + dM) / MbRd, mz = (Mz + dMz) / MzRd;
  const e1 = d.conf ? (N / NbRd) ** 0.8 + my ** 0.8 + mz : ny + kyy * my + kyz * mz, e2 = d.conf ? e1 : nz + kzy * my + kzz * mz; // conformados: interacción simplificada (6.36) más la flexión lateral
  return { cl, ly, lz, lm: Math.max(ly, lz), xy, xz, xt, llt, xlt, Mcr, Ny, Nz, NT, NbRd, MbRd, MzRd, kyy, kyz, kzy, kzz, Cmy, Cmz, n: N / NbRd, m: my, e1, e2 };
}

/* ---------- Resistencia de la sección (6.2) ---------- */
function resistencia(d, S, At = d.A) {
  const [N, Vy, Vz, T, My, Mz] = S, { cl, Aef } = claseAcero(d, Math.max(0, -N)), pl = cl <= 2 && (d.I || d.U || d.tb), f0 = d.fy / GM0_AC, tR = f0 / Math.sqrt(3), q = d.q;
  // torsión uniforme: perfiles abiertos τ = T·t/It; tubos τ = T/(2·Am·t)
  const tau = d.tipo === 'CHS' ? Math.abs(T) * q.d / 2 / d.It : d.tb ? Math.abs(T) / (2 * (q.b - q.t) * (q.h - q.t) * q.t) : Math.abs(T) * d.tmax / d.It, rt = Math.sqrt(Math.max(1e-6, 1 - tau / (1.25 * tR)));
  // conformados: abolladura del alma por cortante sin rigidizar (EN 1993-1-3 6.1.5)
  const lw = d.conf ? 0.346 * (q.h - q.t) / q.t * Math.sqrt(d.fy / E_AC) : 0, fbv = d.conf ? (lw <= 0.83 ? 0.58 * d.fy : 0.48 * d.fy / lw) / GM0_AC : tR, VzR = d.Avz * fbv * rt, VyR = d.Avy * tR * rt, vz = Math.abs(Vz) / VzR, vy = Math.abs(Vy) / VyR;
  const rho = v => v > 0.5 ? Math.min(1, (2 * v - 1) ** 2) : 0, rz = rho(vz), ry = rho(vy), NR = Math.max(1, (N < 0 ? Aef : At) - rz * d.Avz - ry * d.Avy) * f0, n = Math.abs(N) / NR, hw = q.h - 2 * (q.tf || 0);
  const Wy = d.conf ? (My < 0 ? d.ef.Wys : d.ef.Wyi) * (1 - rz) : Math.max(1, (pl ? d.Wply : d.Wely) - (d.I || d.U ? rz * d.n * hw * hw * d.tw / 4 : 0)) * (d.tb ? 1 - rz : 1), Wz = Math.max(1, (d.conf ? d.ef.Wz : pl && (d.I || d.tb) && !d.D ? d.Wplz : d.Welz) * (1 - ry)), MyR = Wy * f0, MzR = Wz * f0; let eta, forma;
  if (d.I && !d.D && pl) {
    const a = Math.min(0.5, (d.A - 2 * q.b * q.tf) / d.A), ky = n < 1 ? Math.min(1, (1 - n) / (1 - 0.5 * a)) : 1e-3, kz = n <= a ? 1 : n < 1 ? 1 - ((n - a) / (1 - a)) ** 2 : 1e-3, u = Math.abs(My) / (MyR * ky), v = Math.abs(Mz) / (MzR * kz);
    eta = Math.max(n, u, v, Math.sqrt(u ** 2 + v ** Math.max(1, 5 * n))); forma = 'plástica';
  } else if (d.tb && pl) { // tubos (6.2.9.1(6)): RHS con MN y exponente 1,66/(1 − 1,13·n²); CHS con MN = Mpl·(1 − n^1,7)
    if (d.tipo === 'CHS') { const k = n < 1 ? 1 - n ** 1.7 : 1e-3; eta = Math.max(n, Math.hypot(My, Mz) / (MyR * k)); }
    else { const aw = Math.min(0.5, (d.A - 2 * q.b * q.t) / d.A), af = Math.min(0.5, (d.A - 2 * q.h * q.t) / d.A), u = Math.abs(My) / (MyR * (n < 1 ? Math.min(1, (1 - n) / (1 - 0.5 * aw)) : 1e-3)), v = Math.abs(Mz) / (MzR * (n < 1 ? Math.min(1, (1 - n) / (1 - 0.5 * af)) : 1e-3)), x = Math.min(6, 1.66 / Math.max(1e-3, 1 - 1.13 * n * n)); eta = Math.max(n, u, v, u ** x + v ** x); }
    forma = 'plástica';
  } else if (d.conf) { const nef = N < 0 ? Math.abs(N) / (d.ef.A * f0) : N / (d.A * f0), dM = N < 0 ? Math.abs(N) * Math.abs(d.ef.eNz) : 0, dMz = N < 0 ? Math.abs(N) * Math.abs(d.ef.eNy) : 0; eta = nef + (Math.abs(My) + dM) / MyR + (Math.abs(Mz) + dMz) / MzR; forma = `sección eficaz (alas ×${_fx(d.ef.info.N.rf, 2)}, distorsión χd = ${_fx(Math.min(d.ef.info.Ms.x, d.ef.info.N.x), 2)})`; }
  else if (d.I || d.U || d.tb) { eta = n + Math.abs(My) / MyR + Math.abs(Mz) / MzR; forma = pl ? 'plástica con suma lineal' : 'elástica'; }
  else { const D = d.Iy * d.Iz - d.Iyz ** 2, a = (My * d.Iz + Mz * d.Iyz) / D, b = (-Mz * d.Iy - My * d.Iyz) / D, s = Math.max(...d.vert.map(([y, z]) => Math.abs(N / (N < 0 ? Aef : d.A) + a * z + b * y))); eta = s / f0 / Math.max(1e-3, 1 - Math.max(rz, ry)); forma = 'elástica'; }
  if (d.tipo === 'CHS' && cl === 4) forma += '; tubo de clase 4: hay que comprobar la abolladura (EN 1993-1-6)';
  return { eta, n, vy, vz, NR, VyR, VzR, MyR, MzR, cl, tau, tR, forma };
}

/* ---------- Perfiles dobles unidos con presillas o forros ---------- */
/* L: longitud de la barra, en mm. tipo: 'cont', trabajan como uno; 'forro', muy próximos o en cruz (6.4.4); 'pres', pilar empresillado (6.4.3) */
function unionDoble(z, L) {
  const s = z.sec; if (!s.doble) return null; const u = z.ac || {}, un = u.un || (s.doble.sep > 0 ? 'pres' : 'cont'), uno = datosAcero({ ...s, doble: null }), imin = uno.imin;
  const c = geometriaSeccion(s, 8).map(p => { const g = integrales(p.ext); return { A: g.A, y: g.Sz / g.A, z: g.Sy / g.A, Iz: g.Iz - g.Sz ** 2 / g.A }; }), h0 = Math.hypot(c[1].y - c[0].y, c[1].z - c[0].z), base = { h0, uno, Ich: c[0].Iz, Ach: c[0].A, imin };
  if (un === 'cont') return { tipo: 'cont', ...base };
  const cruz = s.doble.disp === 'cruz', forro = cruz || (/^espalda/.test(s.doble.disp) && s.doble.sep <= 20), lim = forro ? (cruz ? 70 : 15) * imin : 50 * imin, n = u.pa ? Math.max(1, Math.ceil(L / u.pa - 1e-9)) : Math.max(3, Math.ceil(L / lim - 1e-9));
  return { tipo: forro ? 'forro' : 'pres', ...base, lim, n, a: L / n, bp: u.pb || Math.max(60, multiplo(0.75 * h0, 10)), tp: u.pt || 0 };
}
/* Cordón más cargado de un pilar empresillado (6.4.1 y 6.4.3). N: compresión; M: flector que da axil a los cordones; V: cortante del cálculo; t: grosor de la presilla */
function cordonPresillas(q, N, M, V, Lz, t) {
  const Ib = t * q.bp ** 3 / 12, I1 = 0.5 * q.h0 ** 2 * q.Ach + 2 * q.Ich, l = Lz / Math.sqrt(I1 / (2 * q.Ach)), mu = l >= 150 ? 0 : l > 75 ? 2 - l / 75 : 1, Ie = 0.5 * q.h0 ** 2 * q.Ach + 2 * mu * q.Ich, Ncr = eulerAc(Ie, Lz);
  const Sv = Math.min(24 * E_AC * q.Ich / (q.a ** 2 * (1 + 2 * q.Ich * q.h0 / (2 * Ib * q.a))), 2 * Math.PI ** 2 * E_AC * q.Ich / q.a ** 2), r = 1 - N / Ncr - N / Sv; if (r <= 0.01) return { mal: true, Ncr, Sv, mu, Ie };
  const MEd = (N * Lz / 500 + M) / r, VEd = V + Math.PI * (MEd - M) / Lz; return { Nch: 0.5 * N + MEd * q.h0 * q.Ach / (2 * Ie), MEd, VEd, Ncr, Sv, mu, Ie, Mch: VEd * q.a / 4 };
}
/* Presilla (una en cada cara): cortante y flexión de la chapa, y su soldadura con garganta 0,7·t */
function presilla(q, VEd, t, ac) {
  const T = VEd * q.a / (2 * q.h0), M = VEd * q.a / 4, s = 6 * M / (t * q.bp ** 2), v = 1.5 * T / (t * q.bp), a = 0.7 * t; return { T, M, a, chapa: Math.sqrt(s * s + 3 * v * v) / (ac.fy / GM0_AC), sold: Math.hypot(6 * M / (a * q.bp ** 2), T / (a * q.bp)) / (ac.fu / (Math.sqrt(3) * ac.bw * GM2_AC)) };
}

/* ---------- Longitudes de pandeo ---------- */
function contextoAcero(m) { const en = new Map(m.nudos.map(n => [n.id, []])); for (const b of m.barras) { en.get(b.i).push([b, 1]); en.get(b.j).push([b, -1]); } return { m, en, pil: tramosPilar(m) }; }
/* Tramos entre nudos que impiden moverse según los ejes locales z (y: pandeo alrededor de y) e y (z: alrededor de z). En m */
function tramosPandeo(C, z, E) {
  const { m, en, pil } = C, ej = E[0].ej, nd = [{ id: E[0].b.i, s: 0 }, ...E.map(e => ({ id: e.b.j, s: e.o0 + e.L0 }))];
  const fija = (q, u) => apoyoDe(m, q.id).slice(0, 3).some((a, k) => a && Math.abs(u[k]) > 0.5) || en.get(q.id).some(([b, s]) => { if (b.pz === z.pz) return false; const d = V.mul(V.norm(V.sub(m.pos(b.j), m.pos(b.i))), s); if (Math.abs(V.dot(d, u)) <= 0.5 || sueltaEn(m, b, s > 0 ? 0 : 1, u)) return false; const l = m.pieza(b.id).bs; return !sueltaEn(m, s > 0 ? l[l.length - 1] : l[0], s > 0 ? 1 : 0, u); }); // una barra que desliza hacia u, ahí o en su otra punta, no sujeta
  // apoyo en una viga que cruza bastante más rígida (correas sobre dinteles): sigue al otro lado del nudo y su I/L³ es más del triple
  const kv = (s, l) => { const p = propiedades(s.sec), e = ejesLocales(m.pos(s.i), m.pos(s.j), s.giro); return p.E * (p.Iy * e.z[2] ** 2 + p.Iz * e.y[2] ** 2) / l ** 3; }, k0 = kv(z, m.largo(z)), sale = ([b, s]) => V.mul(V.norm(V.sub(m.pos(b.j), m.pos(b.i))), s);
  const cruza = q => { const l = en.get(q.id).filter(r => r[0].pz !== z.pz && !esTirante(r[0].sec) && Math.abs(sale(r)[2]) < 0.8); return l.some((r, i) => l.some((t, j) => j > i && V.dot(sale(r), sale(t)) < -0.5 && (() => { const a = m.pieza(r[0].id), b = m.pieza(t[0].id), L = m.largo(a) + (a.pz === b.pz ? 0 : m.largo(b)); return Math.min(kv(a, L), kv(b, L)) > 3 * k0; })())); };
  const corta = u => { const l = nd.filter((q, i) => i === 0 || i === nd.length - 1 || fija(q, u) || (Math.abs(u[2]) > 0.5 && cruza(q))); return l.slice(1).map((q, i) => ({ a: l[i], b: q, s0: l[i].s, s1: q.s, L: q.s - l[i].s })); };
  return { y: corta(ej.z), z: corta(ej.y), nd, fija, cruza, pilar: pil.has(z.bs[0].id) };
}
/* Vanos en que se mide la flecha de una barra: [{ a, b, s0, s1, vol, duda }]. Las vigas, de apoyo a apoyo en vertical; los pilares y las barras muy inclinadas, entre los nudos sujetos en las dos direcciones.
   vol: voladizo con la punta en el final (1) o en el inicio (-1); duda: a la punta llegan otras barras, y en cada caso hay que mirar si la sostienen (esVoladizo) */
function tramosFlecha(C, z, E, T = tramosPandeo(C, z, E)) {
  const { m, en, pil } = C, { nd, fija } = T, pz = z.pz, cer = C.cercha || (C.cercha = encuentros(m).cercha), ej = E[0].ej, n = nd.length - 1, viga = !T.pilar && Math.abs(ej.x[2]) < 0.7;
  const sale = ([b, s]) => V.mul(V.norm(V.sub(m.pos(b.j), m.pos(b.i))), s), fin = ([b, s]) => s > 0 ? b.j : b.i, barra = ([b]) => !esTirante(b.sec), otras = id => en.get(id).filter(([b]) => b.pz !== pz), ap = id => apoyoDe(m, id);
  // apoyado: hay un apoyo, un pilar o una barra que baja hasta ellos; no lo es una barra colgada. firme: lo sostiene además una cercha, un tirante desde arriba u otra viga con apoyos a los dos lados
  const baja = (id, v = new Set()) => !!ap(id)[2] || en.get(id).some(([b]) => pil.has(b.id)) || (!v.has(id) && !!v.add(id) && en.get(id).some(r => r[0].pz !== pz && barra(r) && sale(r)[2] < -0.5 && baja(fin(r), v)));
  const cuelga = id => otras(id).some(r => !barra(r) && sale(r)[2] > 0.4), entre = (p, id, no, k) => { const l = m.pieza(p.id).bs, ids = [l[0].i, ...l.map(b => b.j)], i = ids.indexOf(id); return ids.slice(0, i).some(q => firme(q, no, k)) && ids.slice(i + 1).some(q => firme(q, no, k)); };
  const firme = (id, no, k) => baja(id) || cuelga(id) || en.get(id).some(([b]) => !no.has(b.pz) && cer.has(b.pz)) || (k > 0 && lleva(id, no, k)), lleva = (id, no, k) => en.get(id).some(r => !no.has(r[0].pz) && barra(r) && Math.abs(sale(r)[2]) < 0.8 && entre(r[0], id, new Set([...no, r[0].pz]), k - 1));
  const gira = i => { const f = i ? E[E.length - 1].b : E[0].b; return !(i ? f.rj : f.ri) && (ap(nd[i].id).slice(3).some(Boolean) || otras(nd[i].id).some(r => barra(r) && !(r[1] > 0 ? r[0].ri : r[0].rj))); }; // el extremo no puede girar suelto
  // punta: 0, extremo sostenido o con una barra que lo continúa; 1, libre; 2, solo llegan barras de través o la sigue otra tras una rótula
  const punta = i => { const id = nd[i].id, l = otras(id), a = ap(id), x = V.mul(ej.x, i ? 1 : -1), f = i ? E[E.length - 1].b.rj : E[0].b.ri; if (!viga) return !a.some(Boolean) && !l.length ? 1 : 0; if (a[2] || a[3] || a[4]) return 0; if (!l.length) return 1;
    return firme(id, new Set([pz]), 2) || l.some(r => { const c = V.dot(sale(r), x); return barra(r) && Math.abs(c) > 0.5 && !(c > 0.97 && (f || (r[1] > 0 ? r[0].ri : r[0].rj))); }) ? 0 : 2; };
  const cortes = new Set([0, n]); for (let i = 1; i < n; i++) { const q = nd[i]; if (viga ? baja(q.id) || cuelga(q.id) || (cer.has(pz) && otras(q.id).some(r => cer.has(r[0].pz) && sale(r)[2] < -0.5)) || T.cruza(q) : fija(q, ej.y) && fija(q, ej.z)) cortes.add(i); }
  // el vuelo empieza en el último nudo que sostiene la barra, aunque lo haga una viga poco más rígida que ella
  const P = [punta(0), punta(n)]; for (const s of [0, 1]) if (P[s]) for (let i = s ? n - 1 : 1; i > 0 && i < n && !cortes.has(i); i += s ? -1 : 1) if (viga ? lleva(nd[i].id, new Set([pz]), 2) : otras(nd[i].id).length || ap(nd[i].id).some(Boolean)) { cortes.add(i); break; }
  const l = [...cortes].sort((a, b) => a - b); return l.slice(1).map((j, k) => { const i = l[k], pa = i ? 0 : P[0], pb = j < n ? 0 : P[1], v = pa && pb ? 0 : pb && (i || gira(0)) ? 1 : pa && (j < n || gira(n)) ? -1 : 0; return { a: nd[i], b: nd[j], s0: nd[i].s, s1: nd[j].s, vol: v, duda: !!v && (v > 0 ? pb : pa) === 2 }; });
}
/* Voladizo de un vano en un caso. Si a la punta llegan otras barras, lo es cuando la viga las sostiene a ellas: la fuerza vertical en la punta va al revés que en el arranque, o casi no la hay */
function esVoladizo(t, E, c) {
  if (!t.duda) return t.vol; const l = E.filter(e => e.o0 > t.s0 - 1e-6 && e.o0 + e.L0 < t.s1 + 1e-6), fz = (e, k) => [0, 1, 2].reduce((s, i) => s + e.R[i][2] * c.F[e.k][k + i], 0), a = fz(l[0], 0), b = fz(l[l.length - 1], 6), [r, p] = t.vol > 0 ? [a, b] : [b, a]; return r * p < 0 || Math.abs(p) < 0.05 * Math.abs(r) ? t.vol : 0;
}
/* Coeficiente de pandeo de un tramo de pilar (L en mm) en el plano de su eje local h, con los factores de distribución de sus nudos */
function betaPilar(C, z, t, ej, eje, tras) {
  const { m, en } = C, h = eje === 'y' ? ej.z : ej.y, giro = eje === 'y' ? ej.y : ej.z, p = propiedades(z.sec), EI = p.E * (eje === 'y' ? p.Iy : p.Iz);
  const eta = (q, sig, art) => {
    if (art) return 1; const k = [0, 1, 2].reduce((a, b) => Math.abs(giro[b]) > Math.abs(giro[a]) ? b : a, 0); if (apoyoDe(m, q.id)[3 + k]) return 0; let kv = t.lib && sig ? 0.75 * EI / sig : 0, kp = EI / t.L + (sig && !t.lib ? EI / sig : 0); /* si el tramo es un voladizo, el que lo continúa lo sujeta */
    for (const [b, s] of en.get(q.id)) {
      if (b.pz === z.pz || esTirante(b.sec) || (s > 0 ? b.ri : b.rj)) continue; const o = V.mul(V.norm(V.sub(m.pos(b.j), m.pos(b.i))), s), g = propiedades(b.sec), e = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro);
      if (Math.abs(o[2]) > 0.8) { kp += g.E * (Math.abs(V.dot(e.z, h)) > 0.7 ? g.Iy : g.Iz) / (m.largo(b) * 1000); continue; }
      const l = m.pieza(b.id), art2 = l.i === q.id ? l.rj : l.ri, w = (o[0] * h[0] + o[1] * h[1]) ** 2 / (o[0] ** 2 + o[1] ** 2); kv += w * g.E * (g.Iy * e.z[2] ** 2 + g.Iz * e.y[2] ** 2) / (m.largo(l) * 1000) * (art2 ? 0.75 : tras && !t.lib ? 1.5 : 0.5);
    }
    return kp / (kp + kv);
  };
  const e1 = eta(t.a, t.sa, t.s0 === 0 && z.ri), e2 = eta(t.b, t.sb, t.fin && z.rj); if (!t.lib) return { b: betaCTE(e1, e2, tras), e1, e2 };
  // un extremo desliza de través: el tramo es un voladizo desde el otro. β = 2 si ese otro está empotrado; si puede girar, más
  const b = t.lib === 3 ? 1 : t.lib === 1 ? e2 : e1; return { b: b > 0.999 ? 20 : Math.min(20, betaCTE(b, 1, true)), e1, e2 };
}
/* CTE DB SE-A 6.3.2.5: a, b factores de distribución (0 empotrado, 1 articulado). Un pilar biarticulado no da rigidez lateral: pandea entre sus nudos */
const betaCTE = (a, b, tras) => !tras ? Math.min(1, (1 + 0.145 * (a + b) - 0.265 * a * b) / (2 - 0.364 * (a + b) - 0.247 * a * b)) : a > 0.999 && b > 0.999 ? 1 : Math.max(1, Math.sqrt((1 - 0.2 * (a + b) - 0.12 * a * b) / (1 - 0.8 * (a + b) + 0.6 * a * b)));

/* ---------- Comprobación de una barra ---------- */
const _ekN = v => _fx(v / 1e3, 1) + ' kN', _ekNm = v => _fx(v / 1e6, 2) + ' kN·m', _em = v => _fx(v / 1000, 2) + ' m';
/* Esfuerzos a lo largo de un tramo en un caso: [{x en m, S en N y N·mm}] */
function _muestras(e, c) { const cg = _cargasCaso(e, c), xs = new Set(Array.from({ length: 13 }, (_, i) => e.L * i / 12)); cg.p.forEach(p => { xs.add(p.x); xs.add(Math.min(e.L, p.x + 1e-7)); }); if (e.va) e.va.cortes.forEach(x => xs.add(x)); return [...xs].sort((a, b) => a - b).map(x => ({ x: e.o + x, S: esfuerzosEn(e, c.F[e.k], cg, x).map((v, k) => v * (k < 3 ? 1e3 : 1e6)) })); }
/* casos: combinaciones que se miran (por defecto todas; solo cuentan las ELU y las ELS características) */
function comprobarPieza(C, R, z, casos = R.casos) {
  const { m } = C, E = R.P.dePz.get(z.pz), G = m.ace, L = m.largo(z) * 1000, Q = new Map(), porComb = new Map(), elu = casos.filter(c => c.tipo === 'ELU'), els = casos.filter(c => c.tipo === 'ELS característica');
  const pon = (id, grupo, nombre, ref, eta, val, comb, x = null, dat = null) => { if (!(eta <= 9.99)) eta = 9.99; const a = Q.get(id); if (!a || eta > a.eta) Q.set(id, { id, grupo, nombre, ref, eta, val, comb, x, dat }); const c = porComb.get(comb); if (!c || eta > c.eta) porComb.set(comb, { eta, id, nombre }); };
  const fin = x => { const comp = [...Q.values()], w = comp.reduce((a, b) => !a || b.eta > a.eta ? b : a, null); return { id: z.id, pz: z.pz, sec: z.sec, L, comp, porComb, manda: w, eta: w ? w.eta : 0, cumple: comp.every(c => c.eta <= 1.0001), ...x }; };
  if (esTirante(z.sec)) {
    const p = propiedades(z.sec), a = aceroPl(z.sec.grado, z.sec.t || z.sec.d), NR = p.A * a.fy / GM0_AC, Nr = 0.9 * 0.78 * p.A * a.fu / GM2_AC;
    for (const c of elu) { const N = Math.max(0, ...E.flatMap(e => _muestras(e, c).map(q => q.S[0]))); pon('trac', 'Sección', 'Tracción', 'EN 1993-1-1 6.2.3', N / NR, `${_ekN(N)} ≤ A·fy/γM0 = ${_ekN(NR)}`, c.nombre); if (z.sec.tipo === 'RED') pon('rosca', 'Sección', 'Tracción en la rosca de los extremos', 'EN 1993-1-8 tabla 3.4', N / Nr, `${_ekN(N)} ≤ 0,9·As·fu/γM2 = ${_ekN(Nr)}, con As = 0,78·A`, c.nombre); }
    return fin({ tirante: true });
  }
  const d = datosAcero(z.sec), ej = E[0].ej, u = z.ac || {}, T = tramosPandeo(C, z, E), ud = unionDoble(z, L), trasl = h => R.ana && R.ana.seg ? 0 : Math.abs(h[0]) >= Math.abs(h[1]) ? G.tx : G.ty, viga = !T.pilar && Math.abs(ej.x[2]) < 0.7;
  // longitudes de pandeo: en pilares, según la rigidez de sus nudos; en las demás barras, la distancia entre arriostramientos
  const monta = (l, eje, dado) => l.map((q, i) => { const h = eje === 'y' ? ej.z : ej.y, seg = R.ana && R.ana.seg, lib = (i === 0 && sueltaEn(m, z.bs[0], 0, h) ? 1 : 0) + (i === l.length - 1 && sueltaEn(m, z.bs[z.bs.length - 1], 1, h) ? 2 : 0) /* extremos que deslizan de través */, t = { ...q, L: q.L * 1000, sa: i > 0 ? l[i - 1].L * 1000 : 0, sb: i < l.length - 1 ? l[i + 1].L * 1000 : 0, fin: i === l.length - 1, lib }, tr = T.pilar ? trasl(h) || (lib && !seg ? 1 : 0) : lib && !seg ? 1 : 0, b = dado ? { b: dado } : T.pilar && !seg ? betaPilar(C, z, t, ej, eje, tr) : { b: lib && !(seg && T.pilar) ? 2 : 1 }; return { ...t, ...b, n0: q.a.id, n1: q.b.id, tr, Lk: b.b * t.L }; });
  const ty = monta(T.y, 'y', u.by), tz = monta(T.z, 'z', u.bz), pares = ty.flatMap(a => tz.filter(b => Math.min(a.s1, b.s1) - Math.max(a.s0, b.s0) > 1e-6).map(b => [a, b]));
  const en = (P, t) => P.filter(q => q.x >= t.s0 - 1e-6 && q.x <= t.s1 + 1e-6), mx = (l, k) => l.reduce((a, q) => Math.max(a, Math.abs(q.S[k])), 0), val = (P, x, k) => P.reduce((a, q) => Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a).S[k], tres = (P, t, k) => [t.s0, (t.s0 + t.s1) / 2, t.s1].map(x => val(P, x, k)), comp = P => Math.max(0, ...P.map(q => -q.S[0]));
  const ang = d.tipo === 'L' && !d.D && u.ua !== 'no', ap = d.q, Aten = ang && (u.ua === 'menor') && ap.h !== ap.b ? (2 * Math.min(ap.h, ap.b) - ap.t) * ap.t : d.A;
  const acp = aceroPl(z.sec.grado, 10), todas = elu.map(c => ({ c, P: E.flatMap(e => _muestras(e, c)) })), pres = ud && ud.tipo === 'pres'; let tp = pres ? ud.tp : 0;
  if (pres && !tp) for (tp of [6, 8, 10, 12, 15, 20, 25]) if ((casos === R.casos ? todas : R.casos.filter(c => c.tipo === 'ELU').map(c => ({ P: E.flatMap(e => _muestras(e, c)) }))).every(({ P }) => tz.every(t => { const l = en(P, t), q = cordonPresillas(ud, comp(l), mx(l, 5), mx(l, 1), t.Lk, tp); if (q.mal) return true; const r = presilla(ud, q.VEd, tp, acp); return r.chapa <= 1 && r.sold <= 1; }))) break; // el grosor menor que resiste
  // con cartela, su tramo se comprueba con la sección que tiene en cada punto. Para la estabilidad de la viga cuenta el momento que le daría el mismo aprovechamiento (6.3.4: el punto más cargado frente a su propia resistencia)
  const cart = cartelasCalculo(m).get(z.pz);
  if (cart) for (const t of todas) t.Q = t.P.map(q => { const k = cartelaEn(cart, q.x), r = k && resistenciaCartela(d, k.q.c, k.s, q.S); if (!r) return q; const s = resistencia(d, q.S, Aten); if (s.eta <= r.eta) return q; const S = [...q.S]; S[4] = Math.sign(S[4]) * Math.min(Math.abs(S[4]), Math.abs(r.M) * s.MyR / r.MR); q.ca = { ...r, id: k.q.id, k: k.q.c }; return { ...q, S }; });
  for (const { c, P, Q: PE = P } of todas) {
    for (const q of P) {
      const r = resistencia(d, q.S, Aten), [N, Vy, Vz, Tt, My, Mz] = q.S;
      if (q.ca) { const g = q.ca; pon('cas', 'Sección', 'Axil y flexión en la cartela', 'EN 1993-1-8 6.2.6.7', g.eta, `N = ${_ekN(N)} (resiste ${_ekN(g.NR)}), M = ${_ekNm(Math.abs(g.M))} (${_ekNm(g.MR)}), con la viga y la cartela juntas, ${_fx(g.h, 0)} mm de canto; ${g.pl ? 'plástica' : 'elástica'} con suma lineal`, c.nombre, q.x); if (Math.abs(Vz) > 1) pon('cav', 'Sección', 'Cortante en la cartela', 'EN 1993-1-1 6.2.6', g.v, `${_ekN(Math.abs(Vz))} ≤ ${_ekN(g.VR)}`, c.nombre, q.x); }
      else pon('sec', 'Sección', 'Axil y flexión', 'EN 1993-1-1 6.2.9', r.eta, `N = ${_ekN(N)} (resiste ${_ekN(r.NR)}), My = ${_ekNm(My)} (${_ekNm(r.MyR)}), Mz = ${_ekNm(Mz)} (${_ekNm(r.MzR)}); clase ${r.cl}, ${r.forma}`, c.nombre, q.x, r);
      if (Math.abs(Vz) > 1 && !q.ca) pon('vz', 'Sección', 'Cortante Vz', 'EN 1993-1-1 6.2.6', r.vz, `${_ekN(Math.abs(Vz))} ≤ ${_ekN(r.VzR)}`, c.nombre, q.x); if (Math.abs(Vy) > 1) pon('vy', 'Sección', 'Cortante Vy', 'EN 1993-1-1 6.2.6', r.vy, `${_ekN(Math.abs(Vy))} ≤ ${_ekN(r.VyR)}`, c.nombre, q.x);
      if (r.tau > 0.01 * r.tR) pon('tor', 'Sección', 'Torsión', 'EN 1993-1-1 6.2.7', r.tau / r.tR, `τ = ${_fx(r.tau, 1)} ≤ ${_fx(r.tR, 0)} MPa (${_ekNm(Math.abs(Tt))}, uniforme, sin alabeo)`, c.nombre, q.x);
    }
    for (const [a, b] of pares) {
      const Py = en(PE, a), Pz = en(P, b), Nz = comp(Pz), N = Math.max(comp(Py), Nz), Mm = mx(Pz, 4), Me = cart ? mx(en(PE, b), 4) : Mm, My = Math.max(mx(Py, 4), Me), Mz = mx(Pz, 5), l3 = tres(P, b, 4); if (N < 1 && Mm < 1) continue;
      const cu = [0.25, 0.5, 0.75].map(k => Math.abs(val(P, b.s0 + (b.s1 - b.s0) * k, 4))), C1 = Mm > 1 && !u.lt ? Math.min(2.5, 12.5 * Mm / (2.5 * Mm + 3 * cu[0] + 4 * cu[1] + 3 * cu[2])) : 1, arriba = Pz.reduce((x, q) => Math.abs(q.S[4]) > Math.abs(x.S[4]) ? q : x).S[4] * (ej.z[2] < -0.5 ? -1 : 1) < 0;
      const o = { Ly: a.Lk, Lz: b.Lk, Lt: u.lt ? u.lt * 1000 : b.L * (b.lib ? 2 : 1), C1, C2zg: viga && G.zg && arriba && Math.abs(l3[1] - (l3[0] + l3[2]) / 2) > 0.02 * Mm ? 0.45 * d.h / 2 : 0, arriba: Pz.reduce((x, q) => Math.abs(q.S[4]) > Math.abs(x.S[4]) ? q : x).S[4] < 0, Cmy: a.tr ? 0.9 : cmAcero(tres(PE, a, 4)), Cmz: b.tr ? 0.9 : cmAcero(tres(P, b, 5)), CmLT: cmAcero(l3), bb: ang }; if (cart && Mm > 1 && Me < Mm) o.Mcr = mcrAcero(d, o.Lt, C1, o.C2zg, o.arriba) * Me / Mm; // la ley de momentos es la real; el momento, el equivalente
      let txt = '', d2 = d, NN = N, MM = My, Mzz = Mz, q = null;
      if (pres) { // el cordón más cargado, como barra suelta entre presillas
        q = cordonPresillas(ud, N, Mz, mx(Pz, 1), b.Lk, tp); if (q.mal) { pon('est', 'Estabilidad', 'Compresión y flexión con pandeo', 'EN 1993-1-1 6.4', 9.99, `N = ${_ekN(N)} supera la carga crítica del conjunto empresillado: Ncr = ${_ekN(q.Ncr)}, Sv = ${_ekN(q.Sv)}`, c.nombre); continue; }
        d2 = ud.uno; NN = Math.max(0, q.Nch); MM /= 2; Mzz = q.Mch; Object.assign(o, { Lz: ud.a, Lt: ud.a, Cmz: 0.9, C2zg: 0, C1: 1, CmLT: Math.max(o.CmLT, 0.9) }); txt = `cordón entre presillas, cada ${_em(ud.a)}: `; const pr = presilla(ud, q.VEd, tp, acp);
        if (q.VEd > 1) { pon('presc', 'Presillas', 'Resistencia de las presillas', 'EN 1993-1-1 6.4.3', pr.chapa, `chapa ${_fx(ud.bp, 0)} × ${_fx(tp, 0)} mm, una en cada cara: V = ${_ekN(pr.T)}, M = ${_ekNm(pr.M)} (cortante en la barra ${_ekN(q.VEd)})`, c.nombre); pon('presw', 'Presillas', 'Soldadura de las presillas', 'EN 1993-1-8 4.5.3.3', pr.sold, `garganta ${_fx(pr.a, 1)} mm en los ${_fx(ud.bp, 0)} mm de cada extremo`, c.nombre); }
      } else if (ud) { if (d.D === 'lado') o.Mcr = 2 * mcrAcero(ud.uno, o.Lt, C1, o.C2zg, true); if (ud.tipo === 'forro' && ud.a > ud.lim * 1.001) o.l1 = ud.a / ud.imin; }
      const r = estabilidad(d2, NN, MM, Mzz, o), dat = { ...r, a, b, o, q, d: d2, N: NN, My: MM, Mz: Mzz };
      if (N > 1) {
        pon('pan', 'Estabilidad', 'Pandeo por compresión', 'EN 1993-1-1 6.3.1', r.n, `${txt}${_ekN(NN)} ≤ ${_ekN(r.NbRd)} (χy = ${_fx(r.xy, 2)}, χz = ${_fx(r.xz, 2)}${r.xt < 1 ? `, χT = ${_fx(r.xt, 2)}` : ''})`, c.nombre, null, dat);
        if (N > 0.02 * d.A * d.fy) { const l = q ? Math.max(r.ly, r.lz, Math.sqrt(d.A * d.fy * (1 / q.Ncr + 1 / q.Sv))) : r.lm; pon('esb', 'Estabilidad', 'Esbeltez reducida', 'CTE DB SE-A 6.3.1', l / 2, `λ = ${_fx(l, 2)} ≤ 2,0`, c.nombre); }
      }
      if (MM > 1 && r.llt > 0.2) pon('vue', 'Estabilidad', 'Vuelco lateral', 'EN 1993-1-1 6.3.2', r.m, `${txt}${_ekNm(MM)} ≤ ${_ekNm(r.MbRd)} (Mcr = ${_ekNm(r.Mcr)}, χLT = ${_fx(r.xlt, 2)}, ${_em(o.Lt)} entre arriostramientos)`, c.nombre, null, dat);
      if (N > 1 && (MM > 1 || Mzz > 1)) pon('est', 'Estabilidad', 'Compresión y flexión con pandeo', 'EN 1993-1-1 6.3.3', Math.max(r.e1, r.e2), `${txt}ec. 6.61: ${_fx(r.e1, 2)}; ec. 6.62: ${_fx(r.e2, 2)} (N = ${_ekN(NN)}, My = ${_ekNm(MM)}, Mz = ${_ekNm(Mzz)})`, c.nombre, null, dat);
    }
  }
  // flechas del CTE (DB SE 4.3.3.1): integridad con la flecha activa (lo cargado después de los tabiques, combinación característica), confort con las acciones variables
  // (característica, L/350) y apariencia con la casi permanente. Lo activo y lo variable se suman hipótesis a hipótesis
  if ((d.I || d.U) && !d.conf) {
    const q = d.q, tf = q.tf, hw = q.h - 2 * tf, tw = q.tw, e = d.eps, eta = 1.2, f1 = d.fy / GM1_AC, Mpl = (d.Wply || d.Wely) * d.fy / GM0_AC;
    if (hw / tw > 72 * e / eta) { const lw = hw / (86.4 * tw * e), xw = lw < 0.83 / eta ? eta : 0.83 / lw, VbR = d.n * xw * d.fy * hw * tw / (Math.sqrt(3) * GM1_AC); for (const { c, P } of todas) pon('abo', 'Sección', 'Abolladura del alma por cortante', 'EN 1993-1-5 5.2', mx(P, 2) / VbR, `${_ekN(mx(P, 2))} ≤ ${_ekN(VbR)} (hw/tw = ${_fx(hw / tw, 1)}, χw = ${_fx(xw, 2)})`, c.nombre); }
    // apoyos y pilares que llegan al ala, y cargas puntuales: carga concentrada sobre el alma sin rigidizadores
    if (viga) { const nd = [{ id: E[0].b.i, s: 0, fin: true }, ...E.map((e, i) => ({ id: e.b.j, s: e.o0 + e.L0, fin: i === E.length - 1 }))], sitios = [];
      for (const n of nd) { const ap = m.nudo(n.id).ap[2], col = C.en.get(n.id).filter(([b]) => b.pz !== z.pz && !esTirante(b.sec) && Math.abs(V.norm(V.sub(m.pos(b.j), m.pos(b.i)))[2]) > 0.8); if (!(ap || (col.length && !n.fin) || (col.length && n.fin && (m.nudo(n.id).un === 'viga' || (!m.nudo(n.id).un && m.nud.paso === 'viga'))))) continue; const ss = col.length ? Math.max(...col.map(([b]) => { const g = propiedades(b.sec), w = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro); return g.b * Math.abs(V.dot(w.y, ej.x)) + g.h * Math.abs(V.dot(w.z, ej.x)); })) : 0; sitios.push({ s: n.s, ss, ext: n.fin }); }
      for (const e of E) for (const [, g] of e.cargas) for (const p of g.puntos) if (!sitios.some(q => Math.abs(q.s - e.o - p.x) < 1e-6)) sitios.push({ s: e.o + p.x, ss: 0, ext: false, carga: true });
      const m1 = d.fy * q.b / (d.fy * tw), FR = (ss, ext) => { const kF = ext ? Math.min(6, 2 + 6 * ss / hw) : 6, Fcr = 0.9 * kF * E_AC * tw ** 3 / hw; let ly = 0, lF = 0; for (const m2 of [0.02 * (hw / tf) ** 2, 0]) { const la = ss + 2 * tf * (1 + Math.sqrt(m1 + m2)), le = Math.min(kF * E_AC * tw * tw / (2 * d.fy * hw), ss); ly = ext ? Math.min(la, le + tf * Math.sqrt(m1 / 2 + (le / tf) ** 2 + m2), le + tf * Math.sqrt(m1 + m2)) : la; lF = Math.sqrt(ly * tw * d.fy / Fcr); if (m2 === 0 ? true : lF > 0.5) break; } const xF = Math.min(1, 0.5 / lF); return { F: d.n * xF * ly * tw * d.fy / GM1_AC, ly, xF }; };
      for (const st of sitios) { const R1 = FR(st.ss, st.ext); for (const { c, P: P0, Q: P = P0 } of todas) { const l = P.filter(q => Math.abs(q.x - st.s) < 1e-4); if (!l.length) continue; const vz = l.map(q => q.S[2]), F = st.ext ? Math.max(...vz.map(Math.abs)) : Math.max(...vz) - Math.min(...vz), n1 = Math.max(...l.map(q => Math.abs(q.S[4]))) / Mpl, n2 = F / R1.F; if (F < 1) continue; pon('par', 'Sección', 'Carga concentrada sobre el alma', 'EN 1993-1-5 6 y 7.2', Math.max(n2, (n2 + 0.8 * n1) / 1.4), `${_ekN(F)} ≤ ${_ekN(R1.F)} a ${_fx(st.s, 2)} m${st.carga ? ' (carga puntual)' : st.ext ? ' (apoyo extremo)' : ''}, sin rigidizadores: ly = ${_fx(R1.ly, 0)} mm, χF = ${_fx(R1.xF, 2)}${n1 > 0.01 ? `; con el flector, ${_fx(n2 + 0.8 * n1, 2)} ≤ 1,4` : ''}`, c.nombre); } } }
  }
  if (viga) {
    const TF = tramosFlecha(C, z, E, T), vz = V.norm(V.sub([0, 0, 1], V.mul(ej.x, ej.x[2]))), perp = q => Math.abs(V.dot(q, vz)), est = E.flatMap(e => Array.from({ length: 13 }, (_, i) => ({ e, x: e.L * i / 12 })));
    const despl = c => { const D = new Map(); return { p: est.map(({ e, x }) => { if (!D.has(e)) D.set(e, diagramaTramo(R, e, c, 12)); const g = D.get(e), i = g.x.findIndex(v => Math.abs(v - x) < 1e-9); return { s: e.o + x, d: [0, 1, 2].map(k => e.R[0][k] * g.d[i][0] + e.R[1][k] * g.d[i][1] + e.R[2][k] * g.d[i][2]) }; }), giro: id => [3, 4, 5].map(k => c.u[R.P.dof(id, k)]) }; };
    const hc = new Map(R.casos.filter(c => c.tipo === 'Hipótesis' && c.t.length === 1).map(c => [c.t[0][0], c])), dh = new Map(), deHip = h => { if (!dh.has(h)) dh.set(h, despl(hc.get(h))); return dh.get(h); };
    const suma = l => ({ p: est.map((_, i) => ({ s: l.length ? deHip(l[0][0]).p[i].s : 0, d: l.reduce((a, [h, f]) => V.add(a, V.mul(deHip(h).p[i].d, f)), [0, 0, 0]) })), giro: id => l.reduce((a, [h, f]) => V.add(a, V.mul(deHip(h).giro(id), f)), [0, 0, 0]) });
    const hip = h => m.hip.find(q => q.id === h) || {}, perm = h => TIPOS_HIP[hip(h).tipo] && TIPOS_HIP[hip(h).tipo].fam === 'G', antes = h => perm(h) && (G.ant === 'perm' || hip(h).pp);
    const flecha = (Dd, lim, id, nombre, c, extra) => { if (!lim) return; for (const t of TF) {
      const l = Dd.p.filter(q => q.s >= t.s0 - 1e-6 && q.s <= t.s1 + 1e-6); if (l.length < 2) continue; const a = l[0], b = l[l.length - 1], Lt = b.s - a.s, v = esVoladizo(t, E, c), vol = v < 0 ? [t.b, b, a] : v ? [t.a, a, b] : null; let f = 0, Lf = Lt;
      if (vol) { const [n, r, p] = vol; f = perp(V.sub(p.d, V.add(r.d, V.cross(Dd.giro(n.id), V.mul(ej.x, p.s - r.s))))); Lf = 2 * Lt; } else for (const p of l) f = Math.max(f, perp(V.sub(p.d, V.add(a.d, V.mul(V.sub(b.d, a.d), (p.s - a.s) / Lt)))));
      pon(id, 'Servicio', (vol ? 'Voladizo: ' : '') + nombre, 'CTE DB SE 4.3.3.1', f / (Lf / lim), `${_fx(f * 1000, 1)} mm = L/${_fx(Math.min(99999, Lf / Math.max(f, 1e-9)), 0)}, con L = ${_fx(Lf, 2)} m${vol ? ' (doble del vuelo)' : ''}; límite L/${lim}${extra}`, c.nombre); } };
    const fi = u.fi ?? G.fi, todasHip = [...hc.keys()].every(h => hc.has(h)) && hc.size;
    for (const c of els) {
      if (todasHip && c.t.every(([h]) => hc.has(h))) { const ac = c.t.filter(([h]) => !antes(h)), va = c.t.filter(([h]) => !perm(h)); if (ac.length) flecha(suma(ac), fi, 'fli', 'Flecha activa (integridad)', c, G.ant === 'perm' ? ', sin las cargas permanentes' : ', sin el peso propio'); if (va.length) flecha(suma(va), G.fc, 'flc', 'Flecha de las acciones variables (confort)', c, ''); }
      else flecha(despl(c), fi, 'fli', 'Flecha total (integridad)', c, '');
    }
    for (const c of casos.filter(c => c.tipo === 'ELS casi permanente')) flecha(despl(c), G.fa, 'fla', 'Flecha casi permanente (apariencia)', c, '');
  }
  if (T.pilar && G.ds) for (const c of els) for (const t of ty) { const f = Math.hypot(...[0, 1].map(k => c.u[R.P.dof(t.n1, k)] - c.u[R.P.dof(t.n0, k)])), H = t.L / 1000; pon('des', 'Servicio', 'Desplome', 'CTE DB SE 4.3.3.2', f / (H / G.ds), `${_fx(f * 1000, 1)} mm = H/${_fx(Math.min(99999, H / Math.max(f, 1e-9)), 0)}, con H = ${_fx(H, 2)} m; límite H/${G.ds}`, c.nombre); }
  return fin({ d, ty, tz, ud: ud && { ...ud, tp }, pilar: T.pilar, viga });
}
function comprobarAcero(m, R) { const C = contextoAcero(m); return { C, barras: m.piezas().filter(z => z.sec.mat === 'acero').map(z => comprobarPieza(C, R, z)) }; }
