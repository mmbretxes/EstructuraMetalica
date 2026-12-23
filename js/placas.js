/* Placas de anclaje de pilares de acero (EN 1993-1-8 / Código Estructural, Anejo 26; EN 1992-1-1 8.4 y EN 1992-4).
   Resistencias tomadas de la aplicación «Placas de Anclaje» de Mateo Moyá. El reparto de fuerzas es general: placa rígida,
   hormigón solo a compresión con tope fjd en el área eficaz (franja c alrededor del perfil) y pernos solo a tracción; vale
   para cualquier perfil, placas descentradas y axil con momentos en las dos direcciones.
   Unidades: N, mm y MPa, con origen en el eje del pilar y ejes X, Y globales. N positivo a compresión.
   Momentos: la resultante cae en x = My/N, y = −Mx/N. */
'use strict';
const PLA_DEF = () => ({ uni: 'soldado', ac: 'S275', mat: 'B500S', ext: 'patilla', rosca: 1, sobre: 0, fis: 1, dmin: 16, cart: 1, tmax: 25, eb: 1.5, cdir: '' }); // eb: distancia de los pernos al borde, en veces d0; cdir: dirección de las cartelas ('' la elige el programa); cart: 0 nunca, 1 automáticas si la placa pasa de tmax o no cumple, 2 siempre
const ACERO_PLACA = { S235: { fy: [235, 215], fu: [360, 360], bw: 0.8 }, S275: { fy: [275, 255], fu: [430, 410], bw: 0.85 }, S355: { fy: [355, 335], fu: [490, 470], bw: 0.9 }, S450: { fy: [440, 410], fu: [550, 550], bw: 1 } };
const MAT_PERNO = {
  B500S: { fyb: 500, fub: 540, corr: true, n: 'Barra corrugada B500S' }, S235: { fyb: 235, fub: 360, n: 'Varilla lisa S235' }, S275: { fyb: 275, fub: 430, n: 'Varilla lisa S275' }, S355: { fyb: 355, fub: 490, n: 'Varilla lisa S355' },
  '4.6': { fyb: 240, fub: 400, n: 'Clase 4.6' }, '5.6': { fyb: 300, fub: 500, n: 'Clase 5.6' }, '8.8': { fyb: 640, fub: 800, n: 'Clase 8.8' }, '10.9': { fyb: 900, fub: 1000, n: 'Clase 10.9' } };
const AS_PERNO = { 12: 84.3, 16: 157, 20: 245, 24: 353, 27: 459, 30: 561, 33: 694, 36: 817 }; // área resistente, mm²
const EXT_PERNO = { patilla: 'Con patilla', recto: 'Recto', cabeza: 'Con cabeza (tuerca y arandela)' };
const UNION_PERNO = { soldado: 'Soldados por debajo', tuerca: 'Con tuerca' };
const TIPOS_CART = { x: 'Paralelas a X', y: 'Paralelas a Y', xy: 'En las dos direcciones' };
const BORDES_PLACA = [1.2, 1.5, 2, 2.5, 3];
/* Patilla a 90° (EN 1992-1-1 8.3 y 8.4): mandril de 4Ø hasta 16 mm y de 7Ø por encima, y 5Ø rectos tras el doblado.
   Se mide por fuera, desde la cara del perno hasta la punta */
const mandrilPerno = d => (d <= 16 ? 4 : 7) * d, patillaMin = d => mandrilPerno(d) / 2 + 6 * d, patillaPerno = d => multiplo(patillaMin(d), 5);
const ESP_PLACA = [10, 12, 15, 20, 25, 30, 35, 40, 50], D_PERNO = [12, 16, 20, 24, 27, 30, 33, 36];
const GM0_PL = 1.05, GM2_PL = 1.25, GC_PL = 1.5;
const taladro = (d, sobre) => sobre ? d + (d <= 12 ? 3 : d <= 22 ? 4 : d <= 24 ? 6 : 8) : d + (d <= 14 ? 1 : d <= 24 ? 2 : 3);
const aceroPl = (g, t) => { const s = ACERO_PLACA[g] || ACERO_PLACA.S275, i = t > 40 ? 1 : 0; return { fy: s.fy[i], fu: s.fu[i], bw: s.bw }; };
const multiplo = (v, m) => Math.ceil(v / m - 1e-9) * m;

/* Datos generales y datos fijados en una placa (null o '': automático) */
function validarPla(p) { const d = PLA_DEF(); if (!p || typeof p !== 'object') return d; if (UNION_PERNO[p.uni]) d.uni = p.uni; if (['S235', 'S275', 'S355'].includes(p.ac)) d.ac = p.ac; if (MAT_PERNO[p.mat]) d.mat = p.mat; if (EXT_PERNO[p.ext]) d.ext = p.ext; for (const k of ['rosca', 'sobre', 'fis']) if (p[k] === 0 || p[k] === 1) d[k] = p[k]; if (D_PERNO.includes(p.dmin)) d.dmin = p.dmin; if ([0, 1, 2].includes(p.cart)) d.cart = p.cart; if (ESP_PLACA.includes(p.tmax)) d.tmax = p.tmax; if (BORDES_PLACA.includes(p.eb)) d.eb = p.eb; if (TIPOS_CART[p.cdir]) d.cdir = p.cdir; return d; }
function validarPlaca(p) {
  const d = { tp: null, d: null, nx: null, ny: null, ex: null, ey: null, L: null, pat: null, ts: null, hc: null, un: '', ac: '', mat: '', ext: '', cart: '' }; if (!p || typeof p !== 'object') return d; const rango = (v, a, b) => Number.isFinite(v) && v >= a && v <= b ? v : null;
  d.tp = rango(p.tp, 5, 120); d.d = D_PERNO.includes(p.d) ? p.d : null; d.ex = rango(p.ex ?? p.e, 15, 500); d.ey = rango(p.ey ?? p.e, 15, 500); if (UNION_PERNO[p.un]) d.un = p.un; d.pat = rango(p.pat, 40, 1000); d.L = rango(p.L, 50, 3000); d.ts = rango(p.ts, 5, 60); d.hc = rango(p.hc, 50, 1000); if (p.cart === 'no' || TIPOS_CART[p.cart]) d.cart = p.cart; for (const k of ['nx', 'ny']) d[k] = Number.isInteger(p[k]) ? rango(p[k], 0, 6) : null; if (d.nx !== null || d.ny !== null) { d.nx = d.nx || 0; d.ny = d.ny || 0; if (d.nx + d.ny > 2) d.nx = d.ny = 1; } // 4, 6 u 8 pernos
  if (['S235', 'S275', 'S355'].includes(p.ac)) d.ac = p.ac; if (MAT_PERNO[p.mat]) d.mat = p.mat; if (EXT_PERNO[p.ext]) d.ext = p.ext; return d;
}

/* ---------- Sección del pilar en planta ---------- */
function _distSeg(x, y, s) { const t = Math.max(0, Math.min(1, ((x - s[0]) * s[4] + (y - s[1]) * s[5]) / s[6])), dx = x - s[0] - t * s[4], dy = y - s[1] - t * s[5]; return Math.hypot(dx, dy); }
const _dentro = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
function seccionPlaca(pil) {
  const [r, s] = pil.ejes, g = q => q.map(([y, z]) => [r[0] * y + s[0] * z, r[1] * y + s[1] * z]), pol = geometriaSeccion(pil.sec, 3).map(p => ({ ext: g(p.ext), hueco: p.hueco ? g(p.hueco) : null }));
  const lados = P => P.map((a, i) => { const b = P[(i + 1) % P.length], u = b[0] - a[0], v = b[1] - a[1]; return [a[0], a[1], b[0], b[1], u, v, u * u + v * v]; }).filter(q => q[6] > 1e-9);
  const ext = pol.map(p => lados(p.ext)), seg = [...ext.flat(), ...pol.flatMap(p => p.hueco ? lados(p.hueco) : [])], enMat = (x, y) => pol.some(p => _dentro(x, y, p.ext) && !(p.hueco && _dentro(x, y, p.hueco)));
  const dist = (x, y) => { if (enMat(x, y)) return 0; let m = Infinity; for (const q of seg) { const d = _distSeg(x, y, q); if (d < m) m = d; } return m; };
  // cordones: el contorno exterior de cada perfil; en los dobles, sin las caras enfrentadas a menos de 60 mm ni las interiores de un cajón
  let cord = ext.flat(); if (pol.length > 1) {
    const cajon = pil.sec.doble && pil.sec.doble.disp === 'cajon';
    cord = ext.flatMap((L, k) => { const g2 = integralSigno(pol[k].ext) < 0 ? -1 : 1; return L.filter(q => { const l = Math.sqrt(q[6]), n = [q[5] / l * g2, -q[4] / l * g2], x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2; for (let t = 2; t <= (cajon ? 700 : 60); t += 3) if (pol.some((p, j) => (cajon || j !== k) && _dentro(x + n[0] * t, y + n[1] * t, p.ext))) return false; return true; }); });
  }
  // propiedades de los cordones como líneas: ∫ [1, x, y, x², y², xy]
  const I = [0, 0, 0, 0, 0, 0]; for (const [a, b, c, d, , , l2] of cord) { const l = Math.sqrt(l2), q = (u0, u1, v0, v1) => l * (2 * u0 * v0 + 2 * u1 * v1 + u0 * v1 + u1 * v0) / 6; I[0] += l; I[1] += l * (a + c) / 2; I[2] += l * (b + d) / 2; I[3] += q(a, c, a, c); I[4] += q(b, d, b, d); I[5] += q(a, c, b, d); }
  const pf = (PERFILES[pil.sec.tipo] || {})[pil.sec.perfil] || {}, tw = pf.tw || pf.t || 10, tf = pf.tf || pf.t || 10, tmin = Math.min(tw, tf), tmax = Math.max(tw, tf);
  // grueso de chapa bajo cada cordón (hacia dentro del material), acotado entre alma y ala
  for (const q of cord) { const l = Math.sqrt(q[6]), x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2, n = [q[5] / l, -q[4] / l], s2 = enMat(x + n[0] * 0.5, y + n[1] * 0.5) ? 1 : -1; let t = 0.5; while (t < tmax && enMat(x + s2 * n[0] * t, y + s2 * n[1] * t)) t += 0.25; q[7] = Math.max(tmin, Math.min(tmax, t)); }
  const v = pol.flatMap(p => p.ext), caja = [0, 1].flatMap(k => [Math.min(...v.map(q => q[k])), Math.max(...v.map(q => q[k]))]);
  return { pol, seg, dist, cord, I, tmin, tmax, caja, grado: pil.sec.grado, mallas: new Map(), cartelas: new Map(), C: [], dueno: (x, y) => [dist(x, y), -1] };
}
/* Cartelas: chapas verticales tangentes a las caras del pilar, de borde a borde de la placa y de canto hc junto al pilar.
   Las paralelas a X tocan sus caras ±Y y al revés. En una cara de medianera no se ponen: solo hay 2 cm */
function cartelasPosibles(pil, z) { return [...FAM_I, ...FAM_U].includes(pil.sec.tipo) && pil.ejes.every(e => Math.max(Math.abs(e[0]), Math.abs(e[1])) > 0.9999) ? Object.keys(TIPOS_CART) : []; }
function cartelasDe(S, p, z) {
  const c = [], [a, b, d, e] = S.caja, X = [p.px - p.Bx / 2, p.px + p.Bx / 2], Y = [p.py - p.By / 2, p.py + p.By / 2];
  if (p.cart.includes('x')) { if (!(z.sy < 0)) c.push({ eje: 0, r: [X[0], X[1], d - p.ts, d] }); if (!(z.sy > 0)) c.push({ eje: 0, r: [X[0], X[1], e, e + p.ts] }); }
  if (p.cart.includes('y')) { if (!(z.sx < 0)) c.push({ eje: 1, r: [a - p.ts, a, Y[0], Y[1]] }); if (!(z.sx > 0)) c.push({ eje: 1, r: [b, b + p.ts, Y[0], Y[1]] }); }
  return c.map(q => ({ ...q, lo: S.caja[q.eje ? 2 : 0], hi: S.caja[q.eje ? 3 : 1], t0: q.r[q.eje ? 2 : 0], t1: q.r[q.eje ? 3 : 1] }));
}
const _distRect = (x, y, r) => Math.hypot(Math.max(r[0] - x, 0, x - r[1]), Math.max(r[2] - y, 0, y - r[3]));
/* La sección con sus cartelas: para la placa son una línea de apoyo más */
function conCartelas(S, p, z) {
  if (!p.cart) return S; const k = [p.cart, p.ts, p.Bx, p.By, p.px, p.py].join(); if (S.cartelas.has(k)) return S.cartelas.get(k); const C = cartelasDe(S, p, z);
  const seg = [...S.seg, ...C.flatMap(({ r }) => [[r[0], r[2], r[1], r[2]], [r[1], r[2], r[1], r[3]], [r[1], r[3], r[0], r[3]], [r[0], r[3], r[0], r[2]]].map(([x, y, u, v]) => [x, y, u, v, u - x, v - y, (u - x) ** 2 + (v - y) ** 2]))];
  const dueno = (x, y) => { let m = S.dist(x, y), i = -1; C.forEach((q, j) => { const d = _distRect(x, y, q.r); if (d < m) { m = d; i = j; } }); return [m, i]; }, Q = { ...S, seg, C, dueno, dist: (x, y) => dueno(x, y)[0], mallas: new Map() }; S.cartelas.set(k, Q); return Q;
}
function integralSigno(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a; }
/* Fuerza por mm en los cordones (método simplificado, 4.5.3.3), con todo el axil por la soldadura: [chapa fina, chapa gruesa] */
function fuerzaCordon(S, c) {
  const [L, Sx, Sy, Ixx, Iyy, Ixy] = S.I, s = resolverLineal([[L, Sx, Sy], [Sx, Ixx, Ixy], [Sy, Ixy, Iyy]], [c.N, c.My, -c.Mx]) || [c.N / L, 0, 0], f = [0, 0], v = Math.hypot(c.Vx, c.Vy) / L, tm = (S.tmin + S.tmax) / 2;
  for (const q of S.cord) for (const [x, y] of [[q[0], q[1]], [q[2], q[3]]]) { const i = q[7] > tm ? 1 : 0; f[i] = Math.max(f[i], Math.abs(s[0] + s[1] * x + s[2] * y)); }
  return f.map(w => w && Math.hypot(w, v));
}

/* ---------- Pernos ---------- */
/* Siempre 4, 6 u 8 (4 + 2·nx + 2·ny) y simétricos respecto a la placa: a ex de los dos bordes en X y a ey de los dos en Y,
   con nx intermedios en cada fila paralela a X y ny en cada una paralela a Y */
function pernosPlaca(p) {
  const X = [p.px - p.Bx / 2 + p.ex, p.px + p.Bx / 2 - p.ex], Y = [p.py - p.By / 2 + p.ey, p.py + p.By / 2 - p.ey], B = X.flatMap(x => Y.map(y => [x, y]));
  for (const y of Y) for (let i = 1; i <= p.nx; i++) B.push([X[0] + (X[1] - X[0]) * i / (p.nx + 1), y]);
  for (const x of X) for (let i = 1; i <= p.ny; i++) B.push([x, Y[0] + (Y[1] - Y[0]) * i / (p.ny + 1)]);
  return B;
}

/* Hacia dónde se dobla cada patilla: hacia fuera de la placa si cabe en la zapata y, si no, hacia donde haya más sitio. [dx, dy, sitio] */
function patillas(B, p, zap) {
  const rec = zap.rec || 50; return B.map(([x, y]) => [[1, 0, zap.x1 - x], [-1, 0, x - zap.x0], [0, 1, zap.y1 - y], [0, -1, y - zap.y0]].map(([u, v, s]) => ({ u, v, s: Math.round(s - rec), f: (x - p.px) * u + (y - p.py) * v > 1 }))
    .sort((a, b) => (b.f && b.s >= p.pat) - (a.f && a.s >= p.pat) || b.s - a.s)[0]).map(q => [q.u, q.v, q.s]);
}

/* ---------- Reparto de fuerzas ---------- */
/* Equilibrio de la placa rígida: δ = u0 + u1·x + u2·y (positivo: comprime). Mínimo de una energía convexa por Newton.
   F = {x, y, A} del hormigón; kc rigidez por área; fj tope de presión (con un endurecimiento mínimo, para que un caso sin
   equilibrio posible se delate con una presión muy por encima de fjd); B pernos; kb su rigidez */
function repartoPlaca(F, kc, fj, B, kb, c) {
  const n = F.A.length, S = 100, dy = fj / kc, P = [c.N, c.My / S, -c.Mx / S], esc = Math.abs(c.N) + (Math.abs(c.Mx) + Math.abs(c.My)) / S + 1; let u = [0, 0, 0], kh = kc, res = Infinity;
  const mira = (v, K, r) => { // suma a r las fuerzas interiores y a K la rigidez tangente
    for (let i = 0; i < n; i++) { const x = F.x[i] / S, y = F.y[i] / S, d = v[0] + v[1] * x + v[2] * y; if (d <= 0) continue; const A = F.A[i], pl = d > dy, s = pl ? fj + kh * (d - dy) : kc * d; { const f = A * s, k = A * (pl ? kh : kc); r[0] += f; r[1] += f * x; r[2] += f * y; K[0] += k; K[1] += k * x; K[2] += k * y; K[3] += k * x * x; K[4] += k * x * y; K[5] += k * y * y; } }
    for (const [X, Y] of B) { const x = X / S, y = Y / S, d = v[0] + v[1] * x + v[2] * y; if (d >= 0) continue; { const f = kb * d; r[0] += f; r[1] += f * x; r[2] += f * y; K[0] += kb; K[1] += kb * x; K[2] += kb * y; K[3] += kb * x * x; K[4] += kb * x * y; K[5] += kb * y * y; } }
  };
  const K0 = B.length * kb; u[0] = c.N >= 0 ? c.N / (kc * F.total) : c.N / K0;
  // el tope se va endureciendo cada vez menos (de elástico a casi plástico): cada paso arranca de la solución del anterior
  for (const e of [1, 0.2, 0.04, 0.008, 0.001]) { kh = kc * e; for (let it = 0; it < 60; it++) {
    const K = [0, 0, 0, 0, 0, 0], r = [-P[0], -P[1], -P[2]]; mira(u, K, r); res = Math.hypot(...r); if (res < 1e-7 * esc) break; const g = 1e-9 * K0;
    const s = resolverLineal([[K[0] + g, K[1], K[2]], [K[1], K[3] + g, K[4]], [K[2], K[4], K[5] + g]], r.map(v => -v)); if (!s) break;
    // búsqueda exacta sobre la recta: la derivada de una energía convexa solo cambia de signo una vez
    const pend = t => { const q = [-P[0], -P[1], -P[2]]; mira(u.map((v, i) => v + t * s[i]), [0, 0, 0, 0, 0, 0], q); return q[0] * s[0] + q[1] * s[1] + q[2] * s[2]; };
    const p0 = Math.abs(r[0] * s[0] + r[1] * s[1] + r[2] * s[2]); let t = 1, a = 0, b = 1, d = pend(1); if (d < -0.1 * p0) { while (d < 0 && b < 1e6) { a = b; b *= 4; d = pend(b); } t = b; } if (Math.abs(d) > 0.1 * p0) for (let k = 0; k < 40; k++) { t = (a + b) / 2; const q = pend(t); if (Math.abs(q) <= 0.1 * p0) break; if (q > 0) b = t; else a = t; } u = u.map((v, i) => v + t * s[i]);
  } }
  const sig = new Float64Array(n); let C = 0, Ac = 0, smax = 0, Sx = 0, Sy = 0; for (let i = 0; i < n; i++) { const d = u[0] + (u[1] * F.x[i] + u[2] * F.y[i]) / S; if (d <= 0) continue; const s = d > dy ? fj + kh * (d - dy) : kc * d; sig[i] = s; C += s * F.A[i]; Sx += s * F.A[i] * F.x[i]; Sy += s * F.A[i] * F.y[i]; Ac += F.A[i]; if (s > smax) smax = s; }
  return { T: B.map(([x, y]) => Math.max(0, -kb * (u[0] + (u[1] * x + u[2] * y) / S))), C, Sx, Sy, Ac, med: Ac ? C / Ac : 0, max: smax, sig, mal: res > 1e-3 * esc };
}

/* Área de la unión de cuadrados de lado s centrados en los pernos, recortados por la zapata */
function areaCono(B, s, Z) {
  const R = B.map(([x, y]) => [Math.max(x - s / 2, Z[0]), Math.min(x + s / 2, Z[1]), Math.max(y - s / 2, Z[2]), Math.min(y + s / 2, Z[3])]).filter(r => r[1] > r[0] && r[3] > r[2]), X = [...new Set(R.flatMap(r => [r[0], r[1]]))].sort((a, b) => a - b), Y = [...new Set(R.flatMap(r => [r[2], r[3]]))].sort((a, b) => a - b); let A = 0;
  for (let i = 1; i < X.length; i++) for (let j = 1; j < Y.length; j++) { const x = (X[i] + X[i - 1]) / 2, y = (Y[j] + Y[j - 1]) / 2; if (R.some(r => x > r[0] && x < r[1] && y > r[2] && y < r[3])) A += (X[i] - X[i - 1]) * (Y[j] - Y[j - 1]); }
  return A;
}

/* ---------- Comprobación de una placa con todas las combinaciones que se le den ---------- */
/* p: {Bx, By, px, py, tp, d, nx, ny, ex, ey, un ('tuerca' o 'soldado'), L, pat, ac, mat, ext, rosca, sobre, fis}; zap: {x0, x1, y0, y1, h, fck} de la zapata, en mm */
function comprobarPlaca(S0, p, z, zap, combs) {
  const S = conCartelas(S0, p, z);
  const Q = new Map(), pon = (id, grupo, nombre, ref, eta, val, comb = '', aviso = false) => { const a = Q.get(id); if (!a || eta > a.eta || Number.isNaN(eta)) Q.set(id, { id, grupo, nombre, ref, eta, val, comb, aviso }); };
  const kN = v => _fx(v / 1000, 1) + ' kN', mm = v => _fx(v, 0) + ' mm', { fck } = zap, sp = aceroPl(p.ac, p.tp), sc = aceroPl(S.grado, S.tmax), bm = MAT_PERNO[p.mat], d = p.d, sold = p.un === 'soldado', As = sold ? Math.PI * d * d / 4 : AS_PERNO[d], d0 = taladro(d, p.sobre);
  const X0 = p.px - p.Bx / 2, X1 = p.px + p.Bx / 2, Y0 = p.py - p.By / 2, Y1 = p.py + p.By / 2;
  // soldadura pilar-placa, todo el perímetro
  const fvw = Math.min(sp.fu / sp.bw, sc.fu / sc.bw) / (Math.sqrt(3) * GM2_PL), aMax = [S.tmin, S.tmax].map(t => Math.max(3, 0.7 * Math.min(t, p.tp))), aReq = [0, 0]; let cw = '', et = 0;
  for (const c of combs) fuerzaCordon(S, c).forEach((f, i) => { aReq[i] = Math.max(aReq[i], f / fvw); if (f / fvw / aMax[i] > et) { et = f / fvw / aMax[i]; cw = c.nombre; } });
  // gargantas de cada chapa; si en ángulo no caben, penetración completa (tan resistente como el pilar, 4.7.1)
  const gar = aReq.map((q, i) => q ? Math.max(multiplo(Math.max(q, 3), 0.5), Math.min(multiplo(Math.sqrt(Math.max(p.tp, i ? S.tmax : S.tmin)) - 0.5, 0.5), Math.floor(aMax[i] * 2) / 2)) : 0), plena = et > 1, a = Math.max(...gar.map((g, i) => Math.min(g, aMax[i])));
  const gt = gar[0] && gar[1] && gar[0] !== gar[1] ? `garganta ${_fx(gar[1], 1)} mm en alas y ${_fx(gar[0], 1)} en alma` : `garganta ${_fx(Math.max(...gar), 1)} mm`;
  pon('sold', 'Soldadura', 'Soldadura pilar–placa', 'EN 1993-1-8 4.5.3.3', plena ? 0 : et, plena ? `penetración completa: en ángulo haría falta ${gt}, más de lo que admite la chapa` : `${gt}, en todo el perímetro`, cw);
  // geometría
  const holg = 0.9 * d + Math.SQRT2 * Math.max(a, S.C.length ? 0.7 * p.ts : 0) + 5, B = pernosPlaca(p), nb = B.length, distP = B.map(([x, y]) => S.dist(x, y)), hmin = Math.min(...distP), borde = B.map(([x, y]) => [Math.min(x - X0, X1 - x), Math.min(y - Y0, Y1 - y)]), emin = Math.min(...borde.flat());
  let smin = Infinity; const w = B.map((q, i) => { let m = Infinity; B.forEach((t, j) => { if (i !== j) m = Math.min(m, Math.hypot(q[0] - t[0], q[1] - t[1])); }); smin = Math.min(smin, m); return m; });
  const ve = S.pol.flatMap(q => q.ext); pon('cubre', 'Geometría', 'La placa cubre el pilar', 'Constructivo', ve.some(([x, y]) => x < X0 - 0.1 || x > X1 + 0.1 || y < Y0 - 0.1 || y > Y1 + 0.1) ? 9.99 : 0, `${mm(p.Bx)} × ${mm(p.By)}`);
  // con tuerca hace falta sitio junto al pilar; soldado por debajo, el perno puede quedar bajo él
  const choca = sold ? [] : distP.map((v, i) => v < holg - 0.01 ? i : -1).filter(i => i >= 0), nch = choca.length;
  if (!sold) pon('holg', 'Geometría', nch ? 'Pernos que se solapan con el pilar' : 'Holgura entre pernos y pilar', 'Constructivo', holg / Math.max(hmin, holg / 9.99), nch ? `${nch} de ${nb} sin sitio para la tuerca (${mm(hmin)} libres, hacen falta ${mm(holg)}). Cambia la placa o la distancia al borde, o suéldalos por debajo` : `${mm(hmin)} ≥ ${mm(holg)} (tuerca y cordón)`);
  pon('borde', 'Geometría', 'Distancia de los pernos al borde', 'EN 1993-1-8 tabla 3.3', 1.2 * d0 / Math.max(emin, 1), `${mm(emin)} ≥ 1,2·d0 = ${_fx(1.2 * d0, 1)} mm`);
  const elej = Math.max(...[0, 1].map(k => Math.max(Math.min(...B.map(([x, y]) => k ? y - Y0 : x - X0)), Math.min(...B.map(([x, y]) => k ? Y1 - y : X1 - x))))); // máximo de la tabla 3.3: solo obliga con la placa a la intemperie
  pon('bordeM', 'Geometría', 'Pernos lejos del borde', 'EN 1993-1-8 tabla 3.3', elej / (4 * p.tp + 40), `${mm(elej)} > 4·t + 40 = ${mm(4 * p.tp + 40)}: no vale si la placa queda a la intemperie`, '', true);
  pon('sep', 'Geometría', 'Separación entre pernos', 'EN 1993-1-8 tabla 3.3', 2.4 * d0 / smin, `${mm(smin)} ≥ 2,4·d0 = ${_fx(2.4 * d0, 1)} mm`);
  if (zap.rec) { const cb = Math.min(...B.map(([x, y]) => Math.min(x - zap.x0, zap.x1 - x, y - zap.y0, zap.y1 - y))) - d / 2; pon('recub', 'Geometría', 'Recubrimiento de los pernos en la zapata', 'EN 1992-1-1 4.4', zap.rec / Math.max(cb, 1), `${mm(cb)} ≥ ${mm(zap.rec)}`); }
  pon('canto', 'Geometría', 'Los pernos caben en la zapata', 'Constructivo', (p.L + 50) / zap.h, `${mm(p.L)} + 50 ≤ canto ${mm(zap.h)}`);
  // hormigón: fjd con la concentración que permiten los bordes de la zapata, franja c y área eficaz
  const libre = (u0, u1, v0, v1) => Math.max(0, Math.min(u0 - v0, v1 - u1)), a1 = Math.min(3 * p.Bx, p.Bx + zap.h, p.Bx + 2 * libre(X0, X1, zap.x0, zap.x1)), b1 = Math.min(3 * p.By, p.By + zap.h, p.By + 2 * libre(Y0, Y1, zap.y0, zap.y1));
  const alfa = Math.max(1, Math.min(a1 / p.Bx, b1 / p.By, 3)), fjd = 2 / 3 * alfa * fck / GC_PL, c = p.tp * Math.sqrt(sp.fy / (3 * fjd * GM0_PL));
  const N = 28, clave = [p.Bx, p.By, p.px, p.py].join(); let G = S.mallas.get(clave);
  if (!G) { G = { x: [], y: [], d: [], o: [] }; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = X0 + (i + 0.5) * p.Bx / N, y = Y0 + (j + 0.5) * p.By / N; const [q, o] = S.dueno(x, y); G.x.push(x); G.y.push(y); G.d.push(q); G.o.push(o); } S.mallas.set(clave, G); }
  const F = { x: [], y: [], A: [], o: [], total: 0 }, da = p.Bx * p.By / (N * N), paso = Math.sqrt(da); G.d.forEach((q, i) => { const f = q <= 0 ? 1 : Math.max(0, Math.min(1, (c - q) / paso + 0.5)); if (f > 0) { F.x.push(G.x[i]); F.y.push(G.y[i]); F.A.push(f * da); F.o.push(G.o[i]); F.total += f * da; } });
  const Ecm = 22000 * ((fck + 8) / 10) ** 0.3, kc = Ecm / (1.275 * Math.sqrt(F.total)), Lb = 8 * d + (sold ? 0 : 30 + p.tp + 0.4 * d), kb = 210000 * As / Lb;
  // pernos: tracción, cortante y casquillo en T de la placa alrededor de cada uno (tablas 6.2 y 6.6)
  const kr = p.rosca && !sold ? 0.85 : 1, FtRd = kr * 0.9 * bm.fub * As / GM2_PL, F2 = kr * (0.44 - 0.0003 * Math.min(Math.max(bm.fyb, 235), 640)) * bm.fub * As / GM2_PL;
  const F1 = (p.sobre ? 0.8 : 1) * Math.max(0, Math.min(2.8 * emin / d0 - 1.7, 1.4 * smin / d0 - 1.7, 2.5)) * Math.max(0, Math.min(emin / (3 * d0), smin / (3 * d0) - 0.25, bm.fub / sp.fu, 1)) * sp.fu * d * p.tp / GM2_PL, Fvb = Math.min(F1, F2);
  const dB = B.map(([x, y]) => S.dueno(x, y)[1]), FTp = B.map(([x, y], i) => {
    const m = distP[i] - 0.8 * Math.SQRT2 * (dB[i] < 0 ? a : 3); if (m <= 0) return FtRd; // bajo el propio perfil la placa no se flecta
    // dirección en la que el perno se separa del perfil
    let q = null, dm = Infinity; for (const s of S.seg) { const v = _distSeg(x, y, s); if (v < dm) { dm = v; q = s; } } const t = Math.max(0, Math.min(1, ((x - q[0]) * q[4] + (y - q[1]) * q[5]) / q[6])), enX = Math.abs(x - q[0] - t * q[4]) >= Math.abs(y - q[1] - t * q[5]);
    const ex = borde[i][enX ? 0 : 1], e = borde[i][enX ? 1 : 0], bp = enX ? p.By : p.Bx, fila = B.filter(r => Math.abs(r[enX ? 0 : 1] - (enX ? x : y)) < 1).length;
    const l = Math.min(Math.PI * m, (Math.PI * m + w[i]) / 2, Math.PI * m / 2 + e, 2 * m + 0.625 * ex, e / 2 + m + 0.3125 * ex, w[i] / 4 + m + 0.3125 * ex, bp / 4, bp / fila), Mpl = 0.25 * l * p.tp ** 2 * sp.fy / GM0_PL;
    if (Lb > 8.8 * m ** 3 * As / (l * p.tp ** 3)) return 2 * Mpl / m; const n = Math.min(ex, 1.25 * m); return Math.min(4 * Mpl / m, (2 * Mpl + n * FtRd) / (m + n)); });
  const sueldaB = !['8.8', '10.9'].includes(p.mat); let aB = 0, cB = ''; if (sold && !sueldaB) pon('matsol', 'Soldadura', 'Soldadura de los pernos', 'EN 1993-1-8 4.5', 9.99, 'los pernos 8.8 y 10.9 no se sueldan: elige otro material o tuerca');
  const fvB = Math.min(sp.fu / sp.bw, bm.fub / sp.bw) / (Math.sqrt(3) * GM2_PL), aBm = Math.max(3, 0.7 * Math.min(p.tp, d));
  // cartelas: cada una recoge la presión y los pernos que le quedan más cerca y los lleva al pilar
  const ps = aceroPl(p.ac, p.ts || 1), carS = p.cart ? Math.max(3, 0.7 * p.ts) : 0; let aCar = 0; S.C.forEach(q => {
    const v = Math.max(q.lo - q.t0, q.t1 - q.hi), esb = v * p.hc / Math.hypot(v, p.hc) / p.ts, lim = 14 * Math.sqrt(235 / ps.fy), sob = q.eje ? Math.min(X1 - q.r[1], q.r[0] - X0) : Math.min(Y1 - q.r[3], q.r[2] - Y0);
    pon('caresb', 'Cartelas', 'Esbeltez de la cartela', 'EN 1993-1-1 tabla 5.2', esb / lim, `${_fx(esb, 1)} ≤ 14·ε = ${_fx(lim, 1)} (borde libre)`); pon('carcabe', 'Cartelas', 'La cartela cabe en la placa', 'Constructivo', 10 / Math.max(sob, 1), `sobran ${mm(Math.max(sob, 0))} ≥ 10 mm para el cordón`); });
  const cartelas = (r, k) => S.C.forEach((q, j) => {
    let Rl = 0, Rh = 0; const al = [[0, 0], [0, 0]], w = q.hi - q.lo, mete = (f, t) => { Rh += f * (t - q.lo) / w; Rl += f * (q.hi - t) / w; if (t > q.hi) { al[1][0] += f; al[1][1] += f * (t - q.hi); } else if (t < q.lo) { al[0][0] += f; al[0][1] += f * (q.lo - t); } };
    F.o.forEach((o, i) => { if (o === j && r.sig[i] > 0) mete(r.sig[i] * F.A[i], (q.eje ? F.y : F.x)[i]); }); B.forEach((b, i) => { if (dB[i] === j && r.T[i] > 0) mete(-r.T[i], b[q.eje]); });
    al.forEach(([V, Me], i) => { const v = i ? q.t1 - q.hi : q.lo - q.t0; if (v < 1) return; const s = 6 * Math.abs(Me) / (p.ts * p.hc ** 2), t = Math.abs(V) / (p.ts * p.hc), vm = Math.sqrt(s * s + 3 * t * t), fd = ps.fy / GM0_PL; pon('car', 'Cartelas', 'Resistencia de la cartela junto al pilar', 'EN 1993-1-1 6.2', vm / fd, `√(σ² + 3τ²) = ${_fx(vm, 0)} ≤ ${_fx(fd, 0)} MPa (V = ${kN(V)}, M = ${_fx(Math.abs(Me) / 1e6, 2)} kN·m)`, k.nombre);
      aCar = Math.max(aCar, Math.abs(V) / (v * fvw)); }); // a la placa: dos cordones, con el doble de la fuerza media por si no se reparte por igual
    aCar = Math.max(aCar, Math.max(Math.abs(Rl), Math.abs(Rh)) / (2 * p.hc * fvw)); pon('carsol', 'Cartelas', 'Soldadura de la cartela', 'EN 1993-1-8 4.5.3.3', aCar / carS, `garganta ${_fx(Math.min(carS, multiplo(Math.max(aCar, 3), 0.5)), 1)} mm: necesita ${_fx(aCar, 1)} y admite ${_fx(carS, 1)} mm (al pilar: ${kN(Math.max(Math.abs(Rl), Math.abs(Rh)))} por arista)`, k.nombre); });
  // anclaje
  const Z = [zap.x0, zap.x1, zap.y0, zap.y1], bz = B.map(([x, y]) => Math.min(x - Z[0], Z[1] - x, y - Z[2], Z[3] - y)), hef = p.L, scr = 3 * hef, N0 = (p.fis ? 8.9 : 12.7) * Math.sqrt(fck) * hef ** 1.5, psRe = Math.min(1, 0.5 + hef / 200);
  const conoRk = I => { const c0 = Math.min(...I.map(i => bz[i])); return c0 <= 0 ? 0 : N0 * areaCono(I.map(i => B[i]), scr, Z) / (scr * scr) * Math.min(1, 0.7 + 0.3 * c0 / (scr / 2)) * psRe; };
  const todos = B.map((_, i) => i), VRcp = 2 * conoRk(todos) / GC_PL, fbd = fbdCE(fck) * (d <= 32 ? 1 : (132 - d) / 100), dh = multiplo(2.5 * d, 5), adh = p.ext === 'cabeza' ? 0 : 1, conP = p.ext === 'patilla', pats = conP ? patillas(B, p, zap) : [], corta = conP && p.pat < patillaMin(d) - 0.1;
  // α1 = 0,7 solo con patilla completa y más de 3Ø de hormigón a los lados (EN 1992-1-1 tabla 8.2)
  const alfaP = B.map((_, i) => conP && !corta && Math.min((w[i] - d) / 2, bz[i] - d / 2) > 3 * d ? 0.7 : 1);
  if (conP) { const s = Math.min(...pats.map(q => q[2])); pon('pata', 'Anclaje', 'La patilla cabe en la zapata', 'Constructivo', p.pat / Math.max(s, 1), `${mm(p.pat)} ≤ ${mm(Math.max(s, 0))} libres`);
    pon('patc', 'Anclaje', 'Patilla corta', 'EN 1992-1-1 8.4', p.pat ? patillaMin(d) / p.pat : 9.99, `${mm(p.pat)} < ${mm(patillaMin(d))} (radio de doblado + 5Ø rectos): el perno se cuenta como recto`, '', true); }
  const bx = B.reduce((s, q) => s + q[0], 0) / nb, by = B.reduce((s, q) => s + q[1], 0) / nb, J = B.reduce((s, q) => s + (q[0] - bx) ** 2 + (q[1] - by) ** 2, 0) || 1; let peor = null; const memo = new Map();
  if (adh && !bm.corr) pon('anc', 'Anclaje', 'Anclaje por adherencia', 'EN 1992-1-1 8.4', 9.99, 'Con varilla lisa no se puede contar con la adherencia: usa barra corrugada o cabeza');
  for (const k of combs) {
    const r = repartoPlaca(F, kc, fjd, B, kb, k), T = r.T, Tm = Math.max(...T), V = Math.hypot(k.Vx, k.Vy), sin = r.mal || r.max > 1.03 * fjd, eta = r.mal ? 9.99 : sin ? r.max / fjd : r.med / fjd;
    pon('horm', 'Hormigón y placa', 'Presión del hormigón en el área eficaz comprimida', 'EN 1993-1-8 6.2.5', eta, sin ? `sin equilibrio con fjd = ${_fx(fjd, 1)} MPa: placa pequeña o delgada` : `media ${_fx(r.med, 1)} ≤ fjd = ${_fx(fjd, 1)} MPa (α = ${_fx(alfa, 2)}, c = ${_fx(c, 0)} mm)`, k.nombre);
    T.forEach((t, i) => { if (t > 1e-3) pon('placa', 'Hormigón y placa', 'Flexión de la placa junto al perno traccionado', 'EN 1993-1-8 6.2.6.11', FTp[i] > 0 ? t / FTp[i] : 9.99, `${kN(t)} ≤ ${kN(FTp[i])} por perno (casquillo en T)`, k.nombre); });
    if (S.C.length && !r.mal) cartelas(r, k);
    if (!peor || Tm > peor.Tm) peor = { Tm, T, k };
    pon('trac', 'Pernos', 'Tracción en el perno más cargado', 'EN 1993-1-8 tabla 3.4', Tm / FtRd, `${kN(Tm)} ≤ ${kN(FtRd)}`, k.nombre);
    // cortante: rozamiento y, el resto, entre los pernos, con la torsión por la excentricidad del grupo
    const Ff = 0.2 * Math.max(0, k.N), f = V > 0 ? Math.max(0, 1 - Ff / V) : 0, Mt = k.Mz + f * (by * k.Vx - bx * k.Vy); let vm = 0, tv = 0;
    B.forEach(([x, y], i) => { const v = Math.hypot(f * k.Vx / nb - Mt * (y - by) / J, f * k.Vy / nb + Mt * (x - bx) / J); vm = Math.max(vm, v); { const q = Math.hypot(v, T[i]) / (Math.PI * d * fvB); if (q > aB) { aB = q; cB = k.nombre; } } tv = Math.max(tv, v / Fvb + T[i] / (1.4 * FtRd)); });
    pon('cort', 'Pernos', 'Cortante en el perno más cargado', 'EN 1993-1-8 6.2.2', Fvb > 0 ? vm / Fvb : 9.99, `${kN(vm)} ≤ ${kN(Fvb)} (V = ${kN(V)}, rozamiento ${kN(Ff)})`, k.nombre);
    if (vm > 1 && Tm > 1) pon('tv', 'Pernos', 'Tracción y cortante a la vez', 'EN 1993-1-8 tabla 3.4', tv, `Fv/Fv,Rd + Ft/(1,4·Ft,Rd) = ${_fx(tv, 2)} ≤ 1`, k.nombre);
    if (adh) { if (bm.corr) { let l = 0, al = 1; T.forEach((t, i) => { const v = Math.max(alfaP[i] * d / 4 * t / As / fbd, 10 * d, 100); if (v > l) { l = v; al = alfaP[i]; } }); pon('anc', 'Anclaje', `Longitud de anclaje (${conP ? 'con patilla' : 'recto'})`, 'EN 1992-1-1 8.4', l / p.L, `lbd = ${mm(l)} ≤ L = ${mm(p.L)}${conP ? `, α1 = ${_fx(al, 1)}` : ''}`, k.nombre); } }
    else { const R = (p.fis ? 7.5 : 10.5) * Math.PI / 4 * (dh * dh - d * d) * fck / GC_PL; pon('anc', 'Anclaje', 'Arrancamiento de la cabeza', 'EN 1992-4 7.2.1.5', Tm / R, `${kN(Tm)} ≤ ${kN(R)} (arandela Ø${dh})`, k.nombre); }
    const tr = todos.filter(i => T[i] > 1e-3 * Math.max(Tm, 1) && T[i] > 1);
    if (tr.length) {
      const ck = tr.join(); if (!memo.has(ck)) memo.set(ck, conoRk(tr)); const Ng = tr.reduce((s, i) => s + T[i], 0), ec = q => Math.abs(tr.reduce((s, i) => s + T[i] * B[i][q], 0) / Ng - tr.reduce((s, i) => s + B[i][q], 0) / tr.length), NRd = memo.get(ck) / (1 + 2 * ec(0) / scr) / (1 + 2 * ec(1) / scr) / GC_PL;
      pon('cono', 'Anclaje', 'Rotura por cono de hormigón', 'EN 1992-4 7.2.1.4', NRd > 0 ? Ng / NRd : 9.99, `${kN(Ng)} ≤ ${kN(NRd)} (${tr.length} perno${tr.length > 1 ? 's' : ''} a tracción)`, k.nombre);
    }
    if (V > 1) pon('pry', 'Anclaje', 'Desconchamiento por cortante (pry-out)', 'EN 1992-4 7.2.2.4', VRcp > 0 ? V / VRcp : 9.99, `${kN(V)} ≤ ${kN(VRcp)}`, k.nombre);
    // borde de hormigón por cortante: solo avisa, porque la armadura de la zapata puede coserlo y aquí no se cuenta
    if (V > 1 && f > 0) for (const [q, s, bo] of [[0, -1, Z[0]], [0, 1, Z[1]], [1, -1, Z[2]], [1, 1, Z[3]]]) {
      const vq = s * (q ? k.Vy : k.Vx); if (vq <= 1e-6 * V) continue; const c1 = Math.min(...B.map(t => s * (bo - t[q]))); if (c1 <= 0 || c1 >= Math.min(10 * hef, 60 * d)) continue;
      const fr = B.filter(t => s * (bo - t[q]) < c1 + 1).map(t => t[1 - q]).sort((m, n) => m - n), lo = Z[q ? 0 : 2], hi = Z[q ? 1 : 3]; let an = 0, fin = -Infinity; for (const t of fr) { const i0 = Math.max(lo, t - 1.5 * c1, fin), i1 = Math.min(hi, t + 1.5 * c1); if (i1 > i0) { an += i1 - i0; fin = i1; } }
      const lf = Math.min(hef, 12 * d), V0 = (p.fis ? 1.7 : 2.4) * d ** (0.1 * Math.sqrt(lf / c1)) * lf ** (0.1 * (d / c1) ** 0.2) * Math.sqrt(fck) * c1 ** 1.5, c2 = Math.min(fr[0] - lo, hi - fr[fr.length - 1]), ca = vq / V, sa = Math.sqrt(1 - ca * ca);
      const VRd = V0 * an * Math.min(1.5 * c1, zap.h) / (4.5 * c1 * c1) * Math.min(1, 0.7 + 0.3 * c2 / (1.5 * c1)) * Math.max(1, Math.sqrt(1.5 * c1 / zap.h)) / Math.sqrt(ca * ca + (0.5 * sa) ** 2) / GC_PL;
      pon('bordeV', 'Anclaje', 'Borde de hormigón por cortante', 'EN 1992-4 7.2.2.5', f * V / VRd, `${kN(f * V)} frente a ${kN(VRd)} hacia ${s > 0 ? '+' : '−'}${q ? 'Y' : 'X'}, a ${mm(c1)} del borde`, k.nombre, true);
    }
  }
  if (sold && sueldaB) pon('solb', 'Soldadura', 'Soldadura de los pernos a la placa', 'EN 1993-1-8 4.5.3.3', aB > aBm ? 0 : aB / aBm, aB > aBm ? `penetración completa, en taladro avellanado: en ángulo haría falta garganta ${_fx(aB, 1)} mm` : `garganta ${_fx(Math.min(aBm, multiplo(Math.max(aB, 3), 0.5)), 1)} mm alrededor del perno, por debajo`, cB);
  const comp = [...Q.values()].filter(q => !q.aviso || q.eta > 1), malas = comp.filter(q => !q.aviso && !(q.eta <= 1.0001));
  return { B, pats, choca, holg, C: S.C, aCar: S.C.length ? Math.min(carS, multiplo(Math.max(aCar, 3), 0.5)) : 0, comp, malas, cumple: !malas.length, vale: !malas.some(m => !A_MANO.includes(m.id)), eta: Math.max(...comp.filter(q => !q.aviso).map(q => q.eta)), a, gt: plena ? 'penetración completa' : gt, c, fjd, alfa, Aef: F.total, FtRd, Fvb, FTp, dh, peor };
}

/* ---------- Dimensionado ---------- */
/* Lo que no se arregla creciendo: se avisa y lo decide el usuario */
const A_MANO = ['holg', 'matsol'];
function combinacionesPlaca(R, id) { return R.casos.filter(c => c.tipo === 'ELU').map(c => { const r = c.reac.get(id); return { nombre: c.nombre, N: r[2] * 1e3, Vx: -r[0] * 1e3, Vy: -r[1] * 1e3, Mx: -r[3] * 1e6, My: -r[4] * 1e6, Mz: -r[5] * 1e6 }; }); }
/* Las combinaciones que pueden mandar: extremos de axil, momentos y cortante, y momentos con poco axil */
function combosExtremas(C) {
  const f = [c => c.N, c => -c.N, c => Math.hypot(c.Vx, c.Vy), c => Math.abs(c.Mz)]; for (let i = 0; i < 8; i++) { const a = Math.cos(i * Math.PI / 4), b = Math.sin(i * Math.PI / 4); f.push(c => a * c.Mx + b * c.My, c => (a * c.Mx + b * c.My) / 200 - c.N / 2); }
  return [...new Set(f.map(g => C.reduce((m, c) => g(c) > g(m) ? c : m)))];
}
/* Parte de la placa por defecto (o del estado anterior) y crece solo lo que pide cada comprobación. Lo fijado por el usuario no se toca */
function disenarPlaca(S, pil, z, zap, C, combs, antes, quieto) {
  const g = C.pla, u = z.pl || validarPlaca(), hace = (k, a) => dimensionarPlaca(S, pil, z, zap, C, combs, a, quieto, k); if (quieto || u.cart || (antes && antes.cart)) return hace(null, antes);
  const puede = g.cart ? cartelasPosibles(pil, z).filter(k => !g.cdir || k === g.cdir) : [], r0 = g.cart === 2 && puede.length ? null : hace('', antes); if (!puede.length || (r0 && r0.vale && (u.tp || r0.p.tp <= g.tmax))) return r0;
  // con cartelas: la solución que cumpla con menos acero; si no mejoran la placa lisa, se queda la lisa
  const v = puede.map(k => hace(k, null)).filter(r => r.vale).sort((a, b) => b.cumple - a.cumple || a.peso - b.peso)[0]; return v && !(r0 && r0.vale && v.p.tp >= r0.p.tp) ? v : r0 || hace(puede[0], null);
}
function dimensionarPlaca(S, pil, z, zap, C, combs, antes, quieto, cart) {
  const s0 = Math.round(ladoPlaca(Math.max(pil.w1, pil.w2)) * 1000);
  const g = C.pla, u = z.pl || validarPlaca(), mat = u.mat || g.mat, dmin = u.d || g.dmin, s = antes ? { ...antes } : { lado: s0, tp: 10, d: dmin, nx: 0, ny: 0, L: 300, cart: '', ts: 10, hc: 150 }; if (cart !== null) s.cart = cart;
  const Lmax = z.h > 0 ? Math.max(100, Math.floor((z.h * 1000 - 50) / 50) * 50) : 1000; s.L = Math.min(s.L, Lmax); s.d = Math.max(s.d, dmin);
  const base = () => { const q = conPlaca(pil, z, s.lado / 1000), d = u.d || s.d, e = multiplo(g.eb * taladro(d, g.sobre), 5), er = Math.max(e, multiplo(C.rec * 1000 + d / 2, 5)), ex = u.ex || (z.sx ? er : e), ey = u.ey || (z.sy ? er : e); return { Bx: q.c1 * 1000, By: q.c2 * 1000, px: q.px * 1000, py: q.py * 1000, tp: u.tp || s.tp, d, nx: u.nx ?? s.nx, ny: u.ny ?? s.ny, ex, ey, un: u.un || g.uni, L: u.L || s.L, pat: u.pat || patillaPerno(d), ac: u.ac || g.ac, mat, ext: u.ext || (MAT_PERNO[mat].corr ? g.ext : 'cabeza'), rosca: g.rosca, sobre: g.sobre, fis: g.fis }; }, ct = p => { p.cart = u.cart ? (u.cart === 'no' ? '' : u.cart) : s.cart; if (p.cart && !cartelasPosibles(pil, z).length) p.cart = ''; p.ts = u.ts || s.ts; const w = [p.cart.includes('x') && [S.caja[0] - p.px + p.Bx / 2, p.px + p.Bx / 2 - S.caja[1]], p.cart.includes('y') && [S.caja[2] - p.py + p.By / 2, p.py + p.By / 2 - S.caja[3]]].filter(Boolean).flat(); p.hc = u.hc || Math.max(s.hc, multiplo(Math.max(0, ...w), 50)); return p; }, datos = () => ct(base());
  // movimientos posibles; cada uno devuelve false si ya no puede crecer o lo ha fijado el usuario
  const sube = (k, l, max = Infinity) => { if (u[k]) return false; const v = l.find(x => x > s[k]); if (!v || v > max) return false; s[k] = v; return true; };
  const lado = () => (z.pa && z.pb) || s.lado >= s0 + 500 ? false : (s.lado += 50, true), esp = m => sube('tp', ESP_PLACA, m), diam = m => sube('d', D_PERNO.filter(x => x !== 27 && x !== 33), m), largo = () => u.L || s.L + 50 > Lmax ? false : (s.L += 50, true);
  // más pernos: 6 u 8, primero en los lados que más ayudan al momento; con tuerca, solo si los nuevos no caen sobre el pilar
  const solapes = (q, h) => { const K = conCartelas(S, q, z); return q.un === 'soldado' ? 0 : pernosPlaca(q).filter(([x, y]) => K.dist(x, y) < h).length; };
  const mas = r => { if (u.nx !== null || s.nx + s.ny > 1) return false; const y = Math.abs(r.peor.k.My) >= Math.abs(r.peor.k.Mx), l = s.nx + s.ny ? [[1, 1], ...(y ? [[0, 2], [2, 0]] : [[2, 0], [0, 2]])] : y ? [[0, 1], [1, 0]] : [[1, 0], [0, 1]], q = datos(), n0 = solapes(q, r.holg), v = l.find(([nx, ny]) => solapes({ ...q, nx, ny }, r.holg) <= n0); if (!v) return false; [s.nx, s.ny] = v; return true; };
  // la placa crece por la holgura solo si así se arregla; junto a una medianera puede que no
  const cabria = r => { if (z.pa && z.pb) return false; const l = s.lado; let ok = false; for (let i = 1; i <= 4 && !ok; i++) { s.lado = l + 50 * i; ok = !solapes(datos(), r.holg); } s.lado = l; return ok; }, pend = r => r.malas.filter(m => m.id === 'holg' ? s.lado < s0 + 500 && cabria(r) : !A_MANO.includes(m.id));
  // cerca de los bordes, alargar los pernos o la placa puede empeorar el cono: se crece solo si mejora
  const alivia = (r, f) => { const a = { ...s }, e = q => (q.comp.find(c => c.id === 'cono') || { eta: 0 }).eta; if (!f()) return false; if (e(comprobarPlaca(S, datos(), z, zap, sub)) < e(r) - 1e-3) return true; Object.assign(s, a); return false; };
  const arreglo = { cubre: () => lado(), holg: () => lado(), borde: () => lado(), sep: () => lado(), placa: r => esp(30) || diam(20) || mas(r) || esp(50) || diam(36), horm: () => esp(25) || (s.lado < s0 + 150 && lado()) || esp(50) || (s.lado < s0 + 400 && lado()),
    trac: r => diam(24) || mas(r) || diam(36) || lado() || esp(50), anc: r => largo() || diam(24) || mas(r) || diam(36), cono: r => alivia(r, largo) || alivia(r, lado) || mas(r), pry: () => largo() || lado(),
    carcabe: () => lado(), caresb: () => sube('ts', ESP_PLACA, 30), car: () => (!u.hc && s.hc < 300 && (s.hc = Math.max(s.hc, datos().hc) + 50, true)) || sube('ts', ESP_PLACA, 30), carsol: () => (!u.hc && s.hc < 400 && (s.hc = Math.max(s.hc, datos().hc) + 50, true)) || sube('ts', ESP_PLACA, 30) };
  arreglo.tv = arreglo.cort = arreglo.trac; const arregla = r => Object.keys(arreglo).some(i => pend(r).some(m => m.id === i) && arreglo[i](r));
  let sub = combosExtremas(combs), r = null;
  if (!quieto) for (let i = 0; i < 90; i++) {
    r = comprobarPlaca(S, datos(), z, zap, sub); if (pend(r).length) { if (!arregla(r)) break; continue; }
    if (sub.length === combs.length) break; const t = comprobarPlaca(S, datos(), z, zap, combs); if (!pend(t).length) break; const n = new Set(pend(t).map(m => m.comb)), otra = combs.filter(c => n.has(c.nombre) && !sub.includes(c)); if (!otra.length) sub = combs; else sub = [...sub, ...otra];
  }
  // al crecer, la longitud sube antes que la placa y puede quedar de más: en las primeras vueltas con la zapata se busca la menor que cumple
  s.it = ((antes && antes.it) || 0) + 1; if (!quieto && s.it < 4 && !u.L && r && r.vale) { const L1 = s.L; for (s.L = 300; s.L < L1; s.L += 50) if (!comprobarPlaca(S, datos(), z, zap, sub).vale || !comprobarPlaca(S, datos(), z, zap, combs).vale) continue; else break; }
  const fija = !!(z.pa || z.pb || (z.px ?? null) !== null || (z.py ?? null) !== null || Object.values(u).some(v => v !== null && v !== ''));
  // con lo que ha fijado el usuario no hay solución: lo demás se queda como en la placa automática, sin crecer en vano
  if (!quieto && fija && !r.vale) Object.assign(s, disenarPlaca(S, pil, { ...z, pa: 0, pb: 0, px: null, py: null, pl: null }, zap, C, combs, antes, false).estado);
  const p = datos(); r = comprobarPlaca(S, p, z, { ...zap, h: z.h > 0 ? zap.h : Math.max(zap.h, p.L + 50) }, combs);
  const pc = r.C.reduce((t, q) => t + (p.hc * (q.hi - q.lo) + (p.hc + 30) / 2 * (q.t1 - q.t0 - q.hi + q.lo)) * p.ts * 7850e-9, 0);
  return { ...r, p, estado: s, fija, pesoCar: pc, peso: p.Bx * p.By * p.tp * 7850e-9 + pc };
}
const textoCartelas = r => r.C.length ? `${r.C.length} de ${_fx(r.p.hc, 0)} × ${_fx(r.p.ts, 0)} mm, ${{ x: '∥ X', y: '∥ Y', xy: '∥ X e Y' }[r.p.cart]}` : '';
const textoPernos = r => `${r.B.length} Ø${r.p.d}`;

/* ---------- Cimentación y placas a la vez ---------- */
/* La zapata depende de la placa (vuelos, punzonamiento, canto para los pernos) y la placa de la zapata (bordes y canto) */
function calcularBases(m, R) {
  let PL = {}, res, placas; const est = {}, sec = new Map(), cb = new Map(), hechas = R._placas || (R._placas = new Map()); // placas ya resueltas con estos esfuerzos: al editar una no se repiten las demás
  for (let k = 0; k < 6; k++) {
    res = calcularCimentacion(m, R, PL); const nuevo = {}; placas = [];
    for (const q of res.zapatas) {
      if (!q.a || !q.pil.placa) continue; if (q.pil.sec.mat !== 'acero') { placas.push({ id: q.id, sinCalculo: true, pil: q.pil }); continue; }
      const z = { ...zapataDe(m, q.id) }; if (!sec.has(q.id)) { sec.set(q.id, seccionPlaca(q.pil)); cb.set(q.id, combinacionesPlaca(R, q.id)); }
      const zap = { x0: (q.c[0] - q.a / 2) * 1000, x1: (q.c[0] + q.a / 2) * 1000, y0: (q.c[1] - q.b / 2) * 1000, y1: (q.c[1] + q.b / 2) * 1000, h: q.h * 1000, fck: m.cim.fck, rec: m.cim.rec * 1000 };
      const ck = JSON.stringify([q.id, z, zap, m.cim.pla, m.cim.rec, est[q.id], k === 5]); if (!hechas.has(ck)) hechas.set(ck, disenarPlaca(sec.get(q.id), q.pil, z, zap, m.cim, cb.get(q.id), est[q.id], k === 5));
      const r = hechas.get(ck); est[q.id] = r.estado; placas.push({ id: q.id, pil: q.pil, S: sec.get(q.id), zap, ...r }); nuevo[q.id] = { lado: r.estado.lado / 1000, e: r.p.tp, hmin: multiplo(r.p.L + 50, 50) / 1000 };
    }
    if (JSON.stringify(nuevo) === JSON.stringify(PL)) break; if (k < 5) PL = nuevo;
  }
  res.placas = placas; return res;
}
