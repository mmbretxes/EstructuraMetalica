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
  const d = { tp: null, d: null, nx: null, ny: null, ex: null, ey: null, L: null, pat: null, ts: null, hc: null, car: null, un: '', ac: '', mat: '', ext: '', cart: '' }; if (!p || typeof p !== 'object') return d; const rango = (v, a, b) => Number.isFinite(v) && v >= a && v <= b ? v : null;
  d.tp = rango(p.tp, 5, 120); d.d = D_PERNO.includes(p.d) ? p.d : null; d.ex = rango(p.ex ?? p.e, 15, 500); d.ey = rango(p.ey ?? p.e, 15, 500); if (UNION_PERNO[p.un]) d.un = p.un; d.pat = rango(p.pat, 40, 1000); d.L = rango(p.L, 50, 3000); d.ts = rango(p.ts, 5, 60); d.hc = rango(p.hc, 50, 1000); d.car = rango(p.car, 0, 200); /* car: lo que puede moverse hacia cada lado, si desliza */ if (p.cart === 'no' || TIPOS_CART[p.cart]) d.cart = p.cart; for (const k of ['nx', 'ny']) d[k] = Number.isInteger(p[k]) ? rango(p[k], 0, 6) : null; if (d.nx !== null || d.ny !== null) { d.nx = d.nx || 0; d.ny = d.ny || 0; if (d.nx + d.ny > 2) d.nx = d.ny = 1; } // 4, 6 u 8 pernos
  if (['S235', 'S275', 'S355'].includes(p.ac)) d.ac = p.ac; if (MAT_PERNO[p.mat]) d.mat = p.mat; if (EXT_PERNO[p.ext]) d.ext = p.ext; return d;
}

/* Lo fijado por el usuario en la placa de un extremo que llega a hormigón: lo mismo que en la de un pilar, y además sus medidas y su posición (m); null si no hay nada */
function validarPlacaHor(p) {
  const f = (v, a, b) => Number.isFinite(v) && v >= a && v <= b ? v : null, q = { ...validarPlaca(p), pa: f(p.pa, 0.05, 3), pb: f(p.pb, 0.05, 3), px: f(p.px, -2, 2), py: f(p.py, -2, 2), ec: f(p.ec, 0, 500), cs: ['si', 'no'].includes(p.cs) ? p.cs : '' }; // ec: de la cara a donde cae la carga (mm); cs: armadura que cose el cono
  const o = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== null && v !== '')); return Object.keys(o).length ? o : null;
}

/* ---------- Sección del pilar en planta ---------- */
function _distSeg(x, y, s) { const t = Math.max(0, Math.min(1, ((x - s[0]) * s[4] + (y - s[1]) * s[5]) / s[6])), dx = x - s[0] - t * s[4], dy = y - s[1] - t * s[5]; return Math.hypot(dx, dy); }
const _tramo = (x, y, u, v) => [x, y, u, v, u - x, v - y, (u - x) ** 2 + (v - y) ** 2 || 1e-12];
function _distTramos(a, b) { const c = (p, x, y) => p[4] * (y - p[1]) - p[5] * (x - p[0]); if (c(a, b[0], b[1]) * c(a, b[2], b[3]) < 0 && c(b, a[0], a[1]) * c(b, a[2], a[3]) < 0) return 0; return Math.min(_distSeg(a[0], a[1], b), _distSeg(a[2], a[3], b), _distSeg(b[0], b[1], a), _distSeg(b[2], b[3], a)); }
const _dentro = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
/* pil.pol: su contorno ya puesto en el plano de la placa, con pil.tes, grueso menor y mayor de sus chapas */
function seccionPlaca(pil) {
  const [r, s] = pil.ejes, g = q => q.map(([y, z]) => [r[0] * y + s[0] * z, r[1] * y + s[1] * z]), pol = pil.pol || geometriaSeccion(pil.sec, 3).map(p => ({ ext: g(p.ext), hueco: p.hueco ? g(p.hueco) : null }));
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
  const pf = pil.tes ? { tw: pil.tes[0], tf: pil.tes[1] } : (PERFILES[pil.sec.tipo] || {})[pil.sec.perfil] || {}, tw = pf.tw || pf.t || 10, tf = pf.tf || pf.t || 10, tmin = Math.min(tw, tf), tmax = Math.max(tw, tf);
  // grueso de chapa bajo cada cordón (hacia dentro del material), acotado entre alma y ala
  for (const q of cord) { const l = Math.sqrt(q[6]), x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2, n = [q[5] / l, -q[4] / l], s2 = enMat(x + n[0] * 0.5, y + n[1] * 0.5) ? 1 : -1; let t = 0.5; while (t < tmax && enMat(x + s2 * n[0] * t, y + s2 * n[1] * t)) t += 0.25; q[7] = Math.max(tmin, Math.min(tmax, t)); }
  const v = pol.flatMap(p => p.ext), caja = [0, 1].flatMap(k => [Math.min(...v.map(q => q[k])), Math.max(...v.map(q => q[k]))]);
  const Am = pol.length === 1 && pol[0].hueco ? Math.abs(integralSigno(pol[0].ext)) / 2 : 0; /* lo que encierra un tubo */
  return { pol, seg, dist, cord, I, Am, tmin, tmax, caja, grado: pil.sec.grado, mallas: new Map(), cartelas: new Map(), C: [], dueno: (x, y) => [dist(x, y), -1] };
}
/* Cartelas: chapas verticales tangentes a las caras del pilar, de borde a borde de la placa y de canto hc junto al pilar.
   Las paralelas a X tocan sus caras ±Y y al revés. En una cara de medianera no se ponen: solo hay 2 cm */
function cartelasPosibles(pil, z) { return !pil.lisa && [...FAM_I, ...FAM_U].includes(pil.sec.tipo) && pil.ejes.every(e => Math.max(Math.abs(e[0]), Math.abs(e[1])) > 0.9999) ? Object.keys(TIPOS_CART) : []; }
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
  // la torsión: en un tubo, flujo constante alrededor; en los demás, alrededor del centro de los cordones
  const xg = Sx / L, yg = Sy / L, Mt = (c.Mz || 0) + yg * c.Vx - xg * c.Vy, ft = S.Am ? Math.abs(Mt) / (2 * S.Am) : 0, kt = S.Am ? 0 : Mt / (Ixx + Iyy - L * (xg * xg + yg * yg));
  for (const q of S.cord) for (const [x, y] of [[q[0], q[1]], [q[2], q[3]]]) { const i = q[7] > tm ? 1 : 0, t = S.Am ? v + ft : Math.hypot(c.Vx / L - kt * (y - yg), c.Vy / L + kt * (x - xg)); f[i] = Math.max(f[i], Math.hypot(s[0] + s[1] * x + s[2] * y, t)); }
  return f;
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

/* Hacia dónde se dobla cada patilla: hacia fuera de la placa si cabe en el hormigón y, si no, hacia donde haya más sitio. [dx, dy, sitio].
   Si así tropiezan entre ellas o con otro perno, se giran todas a la vez, en molinete. mal: no hay manera */
function patillas(B, p, zap) {
  if (p.mol >= 0) { let i = 0; for (const o of molinetes(B, p, zap)) if (i++ === p.mol) return o; } // postura elegida para no estorbar a la placa de al lado
  const rec = zap.rec || 50, R = B.map(([x, y]) => [[1, 0, zap.x1 - x], [-1, 0, x - zap.x0], [0, 1, zap.y1 - y], [0, -1, y - zap.y0]].map(([u, v, s]) => ({ u, v, s: Math.round(s - rec), f: (x - p.px) * u + (y - p.py) * v > 1 }))
    .sort((a, b) => (b.f && b.s >= p.pat) - (a.f && a.s >= p.pat) || b.s - a.s)[0]).map(q => [q.u, q.v, q.s]);
  if (tropiezanPatillas(B, R, p)) { const o = molinetes(B, p, zap).next().value; if (o) return o; R.mal = true; } return R;
}
/* Posturas de las patillas giradas todas el mismo ángulo respecto a su esquina, que caben y no tropiezan entre sí: primero las paralelas a los lados */
function* molinetes(B, p, zap) {
  const rec = zap.rec || 50, sg = v => Math.abs(v) < 1 ? 0 : Math.sign(v), a0 = B.map(([x, y]) => Math.atan2(sg(y - p.py), sg(x - p.px))); for (const g of [45, 315, 135, 225, 0, 180, 30, 330, 60, 300, 15, 345, 75, 285, 90, 270, 105, 255, 120, 240, 150, 210, 165, 195]) {
    const R = B.map(([x, y], i) => { const [u, v] = [Math.cos(a0[i] + g * Math.PI / 180), Math.sin(a0[i] + g * Math.PI / 180)].map(q => Math.abs(q) < 1e-9 ? 0 : q), s = (w, l0, l1, t) => w ? ((w > 0 ? l1 - t : t - l0) - rec) / Math.abs(w) : Infinity; return [u, v, Math.round(Math.min(s(u, zap.x0, zap.x1, x), s(v, zap.y0, zap.y1, y)))]; });
    if (R.every(q => q[2] >= p.pat) && !tropiezanPatillas(B, R, p)) yield R;
  }
}
function tropiezanPatillas(B, R, p) {
  const T = B.map(([x, y], i) => _tramo(x, y, x + R[i][0] * p.pat, y + R[i][1] * p.pat)), h = p.d + 2; return T.some((t, i) => B.some(([x, y], j) => j !== i && _distSeg(x, y, t) < h) || T.some((q, j) => j > i && _distTramos(t, q) < h));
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

/* Cortante de cada perno [fx, fy]: V a partes iguales y la torsión alrededor del centro del grupo (bx, by). Con agujeros rasgados cada perno solo empuja de través a su agujero; si la placa se mueve en las dos direcciones, no empuja nada */
function cortantesPerno(B, bx, by, des, Vx, Vy, Mz) {
  const n = B.length; if (!des) { const J = B.reduce((s, q) => s + (q[0] - bx) ** 2 + (q[1] - by) ** 2, 0) || 1, Mt = Mz + by * Vx - bx * Vy; return B.map(([x, y]) => [Vx / n - Mt * (y - by) / J, Vy / n + Mt * (x - bx) / J]); }
  const e = dirRasgado(des); if (!e) return B.map(() => [0, 0]); const w = [-e[1], e[0]], Vn = Vx * w[0] + Vy * w[1], Mt = Mz + Vn * (by * w[0] - bx * w[1]), s = B.map(([x, y]) => (x - bx) * e[0] + (y - by) * e[1]), S = s.reduce((t, q) => t + q * q, 0) || 1; return s.map(q => (Vn / n + Mt * q / S)).map(f => [f * w[0], f * w[1]]);
}
/* Rotura por cono de un grupo de pernos P sin excentricidad (EN 1992-4 7.2.1.4): N característica, sin el factor de armadura superficial, y scr, el lado del cono.
   Con tres o más bordes a menos de 1,5·hef (pieza estrecha), la profundidad que cuenta es menor: 7.2.1.4 (8). Z: [x0, x1, y0, y1], o varios si el hormigón es la unión de varios rectángulos */
function conoGrupo(P, hef, Z, fck, fis) {
  const X = P.map(q => q[0]).sort((a, b) => a - b), Y = P.map(q => q[1]).sort((a, b) => a - b), n = P.length - 1, b = Array.isArray(Z[0]) ? [0, 1, 2, 3].map(i => Math.min(...P.map(q => hastaBordeCono(q, i, Z)))) : [X[0] - Z[0], Z[1] - X[n], Y[0] - Z[2], Z[3] - Y[n]], c0 = Math.min(...b), paso = l => l.reduce((m, v, i) => i ? Math.max(m, v - l[i - 1]) : 0, 0);
  const h = hefEstrecho(b, Math.max(paso(X), paso(Y)), hef), scr = 3 * h; return c0 <= 0 ? { N: 0, scr } : { N: (fis ? 8.9 : 12.7) * Math.sqrt(fck) * h ** 1.5 * areaCono(P, scr, Z) / (scr * scr) * Math.min(1, 0.7 + 0.3 * c0 / (scr / 2)), scr };
}
/* Hormigón que hay desde q hacia el lado i (−X, +X, −Y, +Y), pasando de un rectángulo a otro si se tocan */
function hastaBordeCono(q, i, Z) { const e = i >> 1, s = i % 2 ? 1 : -1, o = 2 - 2 * e; let v = q[e], hay = false; for (let k = 0; k <= Z.length; k++) for (const r of Z) if (q[1 - e] >= r[o] && q[1 - e] <= r[o + 1] && v >= r[2 * e] - 1 && v <= r[2 * e + 1] + 1) { hay = true; v = s > 0 ? Math.max(v, r[i]) : Math.min(v, r[i]); } return hay ? s * (v - q[e]) : 0; }
function hefEstrecho(b, s, hef) { const l = b.filter(c => c < 1.5 * hef); return l.length < 3 ? hef : Math.max(Math.max(0, ...l) / 1.5, Math.min(s, 3 * hef) / 3, 1); }
/* Parte del cono de hormigón que le toca a cada perno: [x0, x1, y0, y1], hasta media distancia a los de al lado, y hasta el borde */
function celdasCono(B, s, Z) {
  return B.map(([x, y], i) => { const r = [Math.max(x - s / 2, Z[0]), Math.min(x + s / 2, Z[1]), Math.max(y - s / 2, Z[2]), Math.min(y + s / 2, Z[3])]; B.forEach(([u, v], j) => { if (j === i) return; const a = u - x, b = v - y; if (Math.abs(a) > Math.abs(b)) { if (a > 0) r[1] = Math.min(r[1], x + a / 2); else r[0] = Math.max(r[0], x + a / 2); } else if (b > 0) r[3] = Math.min(r[3], y + b / 2); else r[2] = Math.max(r[2], y + b / 2); }); return r; });
}

/* Área de la unión de cuadrados de lado s centrados en los pernos, recortados por la zapata */
function areaCono(B, s, Z) {
  const R = B.flatMap(([x, y]) => (Array.isArray(Z[0]) ? Z : [Z]).map(z => [Math.max(x - s / 2, z[0]), Math.min(x + s / 2, z[1]), Math.max(y - s / 2, z[2]), Math.min(y + s / 2, z[3])])).filter(r => r[1] > r[0] && r[3] > r[2]), X = [...new Set(R.flatMap(r => [r[0], r[1]]))].sort((a, b) => a - b), Y = [...new Set(R.flatMap(r => [r[2], r[3]]))].sort((a, b) => a - b); let A = 0;
  for (let i = 1; i < X.length; i++) for (let j = 1; j < Y.length; j++) { const x = (X[i] + X[i - 1]) / 2, y = (Y[j] + Y[j - 1]) / 2; if (R.some(r => x > r[0] && x < r[1] && y > r[2] && y < r[3])) A += (X[i] - X[i - 1]) * (Y[j] - Y[j - 1]); }
  return A;
}

/* Varias placas cuyos conos se tocan (EN 1992-4, 7.2.1.4: el grupo son todos los pernos a menos de 3·hef). l: placas ya comprobadas; P: los pernos de todas, seguidos y en unos mismos ejes; combs: las combinaciones, en el orden de Ts. El peor caso con pernos a tracción en dos o más: { eta, N, R, c }, o null */
function tiroConjunto(l, P, Z, combs) {
  const h = Math.min(...l.map(r => r.cono.hef)), k = Math.min(...l.map(r => r.cono.k)), { fck, fis } = l[0].cono, memo = new Map(); let peor = null;
  combs.forEach((c, j) => {
    const T = l.flatMap(r => r.Ts[j]), M = Math.max(...T), I = T.map((_, i) => i).filter(i => T[i] > 1 && T[i] > 1e-3 * M); let n = 0; if (l.filter(r => { const s = n; n += r.B.length; return I.some(i => i >= s && i < n); }).length < 2) return;
    const ck = I.join(); if (!memo.has(ck)) memo.set(ck, conoGrupo(I.map(i => P[i]), h, Z, fck, fis)); const N = I.reduce((s, i) => s + T[i], 0), q = memo.get(ck), ec = e => Math.abs(I.reduce((s, i) => s + T[i] * P[i][e], 0) / N - I.reduce((s, i) => s + P[i][e], 0) / I.length), R = q.N * k / (1 + 2 * ec(0) / q.scr) / (1 + 2 * ec(1) / q.scr), eta = R > 0 ? N / R : 9.99; if (!peor || eta > peor.eta) peor = { eta, N, R, c: c.nombre }; }); return peor;
}
/* El desconchamiento por cortante de todas a la vez. C: las combinaciones de cada placa; k: reducción si el cono va cosido */
function empujeConjunto(l, P, Z, C, k = 1) {
  const V2 = C[0].map((_, j) => Math.hypot(...['Vx', 'Vy'].map(e => C.reduce((s, c) => s + c[j][e], 0)))), j = V2.indexOf(Math.max(...V2)); if (!(V2[j] > 1)) return null;
  const R = k * 2 * Math.min(...l.map(r => r.cono.k)) * conoGrupo(P, Math.min(...l.map(r => r.cono.hef)), Z, l[0].cono.fck, l[0].cono.fis).N; return { eta: R > 0 ? V2[j] / R : 9.99, N: V2[j], R, c: C[0][j].nombre };
}
const _conjunto = (id, nombre, ref) => (t, con) => ({ id, grupo: 'Anclaje', nombre, ref, eta: t.eta, val: `con ${con}: ${_fx(t.N / 1000, 1)} kN ≤ ${_fx(t.R / 1000, 1)} kN`, comb: t.c });
const NOTA_CONO = _conjunto('cono2', 'Cono de hormigón junto con la placa de al lado', 'EN 1992-4 7.2.1.4'), NOTA_PRY = _conjunto('pry2', 'Desconchamiento por cortante junto con la placa de al lado', 'EN 1992-4 7.2.2.4');
/* Pilares de acero cuyas zapatas se han unido: el hormigón es el mismo, y sus conos se comprueban juntos si se tocan */
function conosZapatas(m, comunes, placas, cb) { /* devuelve los grupos que no aguantan */
  const mal = []; for (const k of comunes) {
    const M = k.miembros || []; let L = placas.filter(p => p.Ts && k.ids.includes(p.id)); if (L.length < 2) continue; const O = m.pos(L[0].id), g = k.f === 'r' ? k.g || 0 : 0, rel = id => { const q = V.sub(m.pos(id), O); return girarXY([q[0] * 1000, q[1] * 1000], -g); }, pos = r => { const o = rel(r.id); return r.B.map(b => { const q = girarXY(b, -g); return [q[0] + o[0], q[1] + o[1]]; }); };
    const caja = q => { const o = rel(q.id); return [o[0] + 1000 * (q.c[0] - q.a / 2), o[0] + 1000 * (q.c[0] + q.a / 2), o[1] + 1000 * (q.c[1] - q.b / 2), o[1] + 1000 * (q.c[1] + q.b / 2)]; }, Z = k.f === 'r' ? caja(M[0]) : M.filter(q => !giroDe(q)).map(caja); if (!Z.length) continue;
    const G = [], junto = (a, b) => { const A = pos(a), B = pos(b), h = 1.5 * (a.p.L + b.p.L); return A.some(p => B.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < h)); }; for (const r of L) { const t = G.filter(q => q.some(w => junto(w, r))); G.push([r, ...t.flat()]); for (const q of t) G.splice(G.indexOf(q), 1); }
    for (const l of G) if (l.length > 1) { l.sort((a, b) => a.id - b.id); const P = l.flatMap(pos), C = l.map(r => cb.get(r.id)), t = tiroConjunto(l, P, Z, C[0]), e = empujeConjunto(l, P, Z, C), con = r => l.filter(q => q !== r).map(q => `la de N${q.id}`).join(' y '); for (const r of l) { if (t) anotarHor(r, NOTA_CONO(t, con(r))); if (e) anotarHor(r, NOTA_PRY(e, con(r))); } const q = Math.max(t ? t.eta : 0, e ? e.eta : 0); if (q > 1.0001) mal.push({ l, eta: q }); }
  }
  return mal;
}

/* Cordones de una barra a la placa: gargantas de cada chapa; si en ángulo no caben, penetración completa (tan resistente como el pilar, 4.7.1) */
function soldaduraPlaca(S, p, sp, fuerzas) {
  const sc = aceroPl(S.grado, S.tmax), fvw = Math.min(sp.fu / sp.bw, sc.fu / sc.bw) / (Math.sqrt(3) * GM2_PL), aMax = [S.tmin, S.tmax].map(t => Math.max(3, 0.7 * Math.min(t, p.tp))), aReq = [0, 0]; let cw = '', et = 0;
  for (const c of fuerzas) fuerzaCordon(S, c).forEach((f, i) => { aReq[i] = Math.max(aReq[i], f / fvw); if (f / fvw / aMax[i] > et) { et = f / fvw / aMax[i]; cw = c.nombre; } });
  const gar = aReq.map((q, i) => q ? Math.max(multiplo(Math.max(q, 3), 0.5), Math.min(multiplo(Math.sqrt(Math.max(p.tp, i ? S.tmax : S.tmin)) - 0.5, 0.5), Math.floor(aMax[i] * 2) / 2)) : 0), plena = !!S.incl || et > 1, a = Math.max(...gar.map((g, i) => Math.min(g, aMax[i])));
  const gt = gar[0] && gar[1] && gar[0] !== gar[1] ? `garganta ${_fx(gar[1], 1)} mm en alas y ${_fx(gar[0], 1)} en alma` : `garganta ${_fx(Math.max(...gar), 1)} mm`; return { fvw, plena, et, cw, a, gt };
}

/* ---------- Comprobación de una placa con todas las combinaciones que se le den ---------- */
/* Además, zap.cara: placa sobre un elemento de hormigón de medidas fijas, no una zapata; zap.des = {x, y, car, dir, mov}: la placa desliza car mm a cada lado en X, en Y, en las dos o, con dir, en una dirección oblicua [dx, dy], y en el cálculo se mueve mov;
   zap.corre = {car, mov, topa}: la placa va fija y es la barra la que se mueve sobre su ménsula: lo que se deja, lo que sale en el cálculo y lo que avanza hacia el hormigón;
   zap.yMala: por encima de esa altura los pernos tumbados se agarran peor; zap.cose: el cono lo sujeta una armadura; zap.sop y zap.bar: cómo se llaman el hormigón y la barra.
   S.partes: las barras que comparten la placa, cada una con sus fuerzas en c.partes para su soldadura */
/* p: {Bx, By, px, py, tp, d, nx, ny, ex, ey, un ('tuerca' o 'soldado'), L, pat, ac, mat, ext, rosca, sobre, fis}; zap: {x0, x1, y0, y1, h, fck} de la zapata, en mm */
function comprobarPlaca(S0, p, z, zap, combs) {
  const S = conCartelas(S0, p, z);
  const Q = new Map(), pon = (id, grupo, nombre, ref, eta, val, comb = '', aviso = false) => { const a = Q.get(id); if (!a || eta > a.eta || Number.isNaN(eta)) Q.set(id, { id, grupo, nombre, ref, eta, val, comb, aviso }); };
  const kN = v => _fx(v / 1000, 1) + ' kN', mm = v => _fx(v, 0) + ' mm', { fck, des, cara } = zap, SO = zap.sop || 'la zapata', EL = zap.bar || 'el pilar', ra = des && dirRasgado(des), sp = aceroPl(p.ac, p.tp), bm = MAT_PERNO[p.mat], d = p.d, sold = p.un === 'soldado', As = sold ? Math.PI * d * d / 4 : AS_PERNO[d], d0 = taladro(d, p.sobre);
  const X0 = p.px - p.Bx / 2, X1 = p.px + p.Bx / 2, Y0 = p.py - p.By / 2, Y1 = p.py + p.By / 2;
  // soldadura de cada barra a la placa, todo el perímetro
  const W = S.partes ? S.partes.map((s, j) => soldaduraPlaca(s, p, sp, combs.map(c => ({ ...c.partes[j], nombre: c.nombre })))) : [soldaduraPlaca(S, p, sp, combs)], plena = W.some(w => w.plena), a = Math.max(...W.map(w => w.a)), fvw = Math.min(...W.map(w => w.fvw)), varias = W.length > 1;
  if (!zap.men) W.forEach((w, j) => pon('sold' + (j || ''), 'Soldadura', cara ? `Soldadura de ${S.partes[j].nom} a la placa` : 'Soldadura pilar–placa', 'EN 1993-1-8 4.5.3.3', w.plena ? 0 : w.et, w.plena ? (cara && S.partes[j].incl ? 'a tope, con penetración completa: llega con menos de 60°' : `penetración completa: en ángulo haría falta ${w.gt}, más de lo que admite la chapa`) : `${w.gt}, en todo el perímetro`, w.cw)); const gt = W.map((w, j) => (varias ? `${S.partes[j].nom}: ` : '') + (w.plena ? 'penetración completa' : w.gt)).join('; ');
  // geometría
  const holg = 0.9 * d + Math.SQRT2 * Math.max(a, S.C.length ? 0.7 * p.ts : 0) + 5, B = pernosPlaca(p), nb = B.length, distP = B.map(([x, y]) => S.dist(x, y)), distR = des ? B.map(q => distRasgado(S, q, des)) : distP, /* lo más cerca que llega del perfil al moverse */ hmin = Math.min(...distR), borde = B.map(([x, y]) => [Math.min(x - X0, X1 - x), Math.min(y - Y0, Y1 - y)]), emin = Math.min(...borde.flat());
  let smin = Infinity; const w = B.map((q, i) => { let m = Infinity; B.forEach((t, j) => { if (i === j) return; const a = q[0] - t[0], b = q[1] - t[1]; m = Math.min(m, !des ? Math.hypot(a, b) : ra ? Math.hypot(Math.max(0, Math.abs(a * ra[0] + b * ra[1]) - 2 * des.car), a * ra[1] - b * ra[0]) : Math.max(0, Math.hypot(a, b) - 2 * des.car)); }); smin = Math.min(smin, m); return m; });
  const ve = S.pol.flatMap(q => q.ext); if (!zap.men) pon('cubre', 'Geometría', `La placa cubre ${EL}`, 'Constructivo', ve.some(([x, y]) => x < X0 - 0.1 || x > X1 + 0.1 || y < Y0 - 0.1 || y > Y1 + 0.1) ? 9.99 : 0, `${mm(p.Bx)} × ${mm(p.By)}`);
  // con tuerca hace falta sitio junto al pilar; soldado por debajo, el perno puede quedar bajo él
  const choca = sold ? [] : distR.map((v, i) => v < holg - 0.01 ? i : -1).filter(i => i >= 0), nch = choca.length;
  if (!sold) pon('holg', 'Geometría', nch ? `Pernos que se solapan con ${EL}` : `Holgura entre los pernos y ${EL}`, 'Constructivo', holg / Math.max(hmin, holg / 9.99), nch ? `${nch} de ${nb} sin sitio para la tuerca (${mm(hmin)} libres, hacen falta ${mm(holg)}). Cambia la placa o la distancia al borde${des ? '' : ', o suéldalos por debajo'}` : `${mm(hmin)} ≥ ${mm(holg)} (tuerca y cordón)`);
  if (!des) pon('borde', 'Geometría', 'Distancia de los pernos al borde', 'EN 1993-1-8 tabla 3.3', 1.2 * d0 / Math.max(emin, 1), `${mm(emin)} ≥ 1,2·d0 = ${_fx(1.2 * d0, 1)} mm`);
  else { // agujeros rasgados: se mide a su eje y al centro de sus extremos
    const nec = bordeRasgado(d0, des), eb = [0, 1].map(k => Math.min(...borde.map(q => q[k]))), k = nec[0] / Math.max(eb[0], 1) > nec[1] / Math.max(eb[1], 1) ? 0 : 1; pon('borde', 'Geometría', 'Distancia de los agujeros rasgados al borde', 'EN 1993-1-8 tabla 3.3', nec[k] / Math.max(eb[k], 1), `${mm(eb[k])} ≥ ${_fx(nec[k], 1)} mm`);
    if (des.mov !== undefined) pon('rec', 'Geometría', 'Recorrido del apoyo deslizante', 'Constructivo', des.mov <= des.car ? des.mov / Math.max(des.car, 1e-9) : Math.min(9.99, des.mov / Math.max(des.car, 0.01)), `en el cálculo se mueve ${_fx(des.mov, 1)} mm y los agujeros dejan ${mm(des.car)} a cada lado`);
    if (sold) pon('suel', 'Geometría', 'Pernos soldados a la placa', 'Constructivo', 9.99, 'así la placa no puede deslizar: con tuerca y agujeros rasgados'); }
  const mueve = des && des.mov > 0.05 ? Math.min(des.mov, des.car) : 0, mx = mueve * (ra ? Math.abs(ra[0]) : 1), my = mueve * (ra ? Math.abs(ra[1]) : 1), sale = (x0, x1, y0, y1) => Math.max(zap.x0 - x0 + mx, x1 + mx - zap.x1, zap.y0 - y0 + my, y1 + my - zap.y1);
  if (mueve) { // corrida hacia cualquiera de los dos lados tiene que seguir sobre el hormigón
    const s = sale(X0, X1, Y0, Y1), q = sale(...S.caja); if (q > 0.5) pon('cabeP', 'Geometría', `Al deslizar, ${EL} sigue sobre ${SO}`, 'Constructivo', 9.99, `al moverse ${mm(mueve)}, el perfil se sale ${mm(q)}: ${SO} es pequeñ${/^la /.test(SO) ? 'a' : 'o'} para ese recorrido`); else if (s > 0.5) pon('cabeM', 'Geometría', 'La placa asoma al deslizar', 'Constructivo', 10 + s / 1e9, `al moverse ${mm(mueve)} asoma ${mm(s)} de ${SO}. La presión se comprueba así, con lo que queda apoyado`, '', true); }
  if (zap.corre) { const { car, mov, topa } = zap.corre; pon('rec', 'Geometría', 'Recorrido del apoyo deslizante', 'Constructivo', mov <= car ? mov / Math.max(car, 1e-9) : Math.min(9.99, mov / Math.max(car, 0.01)), `en el cálculo la barra se mueve ${_fx(mov, 1)} mm y se dejan ${mm(car)} a cada lado`); if (topa > 1) pon('topa', 'Geometría', 'La barra avanza hacia el hormigón', 'Constructivo', 10 + topa / 1e9, `${_fx(topa, 1)} mm en el cálculo. Hay que dejar esa holgura entre su punta y la placa: si topa, empuja, y ese empuje no está en el cálculo`, '', true); }
  if (cara) { const s = Math.max(zap.x0 - X0, X1 - zap.x1, zap.y0 - Y0, Y1 - zap.y1); pon('cabe', 'Geometría', `La placa cabe en ${SO}`, 'Constructivo', s > 0.5 ? 9.99 : 0, s > 0.5 ? `asoma ${mm(s)}` : 'no asoma por ningún lado'); }
  const elej = Math.max(...[0, 1].map(k => Math.max(Math.min(...B.map(([x, y]) => k ? y - Y0 : x - X0)), Math.min(...B.map(([x, y]) => k ? Y1 - y : X1 - x))))); // máximo de la tabla 3.3: solo obliga con la placa a la intemperie
  pon('bordeM', 'Geometría', 'Pernos lejos del borde', 'EN 1993-1-8 tabla 3.3', elej / (4 * p.tp + 40), `${mm(elej)} > 4·t + 40 = ${mm(4 * p.tp + 40)}: no vale si la placa queda a la intemperie`, '', true);
  pon('sep', 'Geometría', 'Separación entre pernos', 'EN 1993-1-8 tabla 3.3', 2.4 * d0 / Math.max(smin, 0.25 * d0), `${mm(smin)} ≥ 2,4·d0 = ${_fx(2.4 * d0, 1)} mm`);
  if (zap.rec) { const cb = Math.min(...B.map(([x, y]) => Math.min(x - zap.x0, zap.x1 - x, y - zap.y0, zap.y1 - y))) - d / 2; pon('recub', 'Geometría', `Recubrimiento de los pernos en ${SO}`, 'EN 1992-1-1 4.4', zap.rec / Math.max(cb, 1), `${mm(cb)} ≥ ${mm(zap.rec)}`); }
  pon('canto', 'Geometría', `Los pernos caben en ${SO}`, 'Constructivo', (p.L + 50) / zap.h, `${mm(p.L)} + 50 ≤ ${cara ? 'fondo' : 'canto'} ${mm(zap.h)}`);
  // hormigón: fjd con la concentración que permiten los bordes de la zapata, franja c y área eficaz
  const libre = (u0, u1, v0, v1) => Math.max(0, Math.min(u0 - v0, v1 - u1));
  const N = 28, clave = [p.Bx, p.By, p.px, p.py].join(); let G = S.mallas.get(clave);
  if (!G) { G = { x: [], y: [], d: [], o: [] }; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = X0 + (i + 0.5) * p.Bx / N, y = Y0 + (j + 0.5) * p.By / N; const [q, o] = S.dueno(x, y); G.x.push(x); G.y.push(y); G.d.push(q); G.o.push(o); } S.mallas.set(clave, G); }
  const da = p.Bx * p.By / (N * N), paso = Math.sqrt(da), Ecm = 22000 * ((fck + 8) / 10) ** 0.3;
  const asiento = (dx, dy) => { // con la placa corrida (dx, dy) respecto al hormigón
    const a1 = Math.min(3 * p.Bx, p.Bx + zap.h, p.Bx + 2 * libre(X0 + dx, X1 + dx, zap.x0, zap.x1)), b1 = Math.min(3 * p.By, p.By + zap.h, p.By + 2 * libre(Y0 + dy, Y1 + dy, zap.y0, zap.y1)), alfa = Math.max(1, Math.min(a1 / p.Bx, b1 / p.By, 3)), fjd = 2 / 3 * alfa * fck / GC_PL, c = p.tp * Math.sqrt(sp.fy / (3 * fjd * GM0_PL)), F = { x: [], y: [], A: [], o: [], total: 0 }, fuera = cara || dx || dy;
    G.d.forEach((q, i) => { const x = G.x[i] + dx, y = G.y[i] + dy; if (fuera && (x < zap.x0 || x > zap.x1 || y < zap.y0 || y > zap.y1)) return; const f = q <= 0 ? 1 : Math.max(0, Math.min(1, (c - q) / paso + 0.5)); if (f > 0) { F.x.push(G.x[i]); F.y.push(G.y[i]); F.A.push(f * da); F.o.push(G.o[i]); F.total += f * da; } });
    return { alfa, fjd, c, F, kc: Ecm / (1.275 * Math.sqrt(F.total)) }; };
  const { alfa, fjd, c, F, kc } = asiento(0, 0), corridas = !mueve ? [] : (ra ? [ra] : [[1, 0], [0, 1]]).flatMap(([a, b]) => [1, -1].map(s => asiento(s * a * mueve, s * b * mueve))).filter(q => q.alfa < alfa - 1e-9 || q.F.total < F.total - 1e-6); // las que pierden apoyo
  const Lb = 8 * d + (sold ? 0 : 30 + p.tp + 0.4 * d), kb = 210000 * As / Lb;
  // pernos: tracción, cortante y casquillo en T de la placa alrededor de cada uno (tablas 6.2 y 6.6)
  const kr = p.rosca && !sold ? 0.85 : 1, FtRd = kr * 0.9 * bm.fub * As / GM2_PL, F2 = kr * (0.44 - 0.0003 * Math.min(Math.max(bm.fyb, 235), 640)) * bm.fub * As / GM2_PL;
  const F1 = (des ? 0.6 : p.sobre ? 0.8 : 1) * /* rasgados en perpendicular a la fuerza: tabla 3.4, nota 1 */ Math.max(0, Math.min(2.8 * emin / d0 - 1.7, 1.4 * smin / d0 - 1.7, 2.5)) * Math.max(0, Math.min(emin / (3 * d0), smin / (3 * d0) - 0.25, bm.fub / sp.fu, 1)) * sp.fu * d * p.tp / GM2_PL, Fvb = Math.min(F1, F2);
  const dB = B.map(([x, y]) => S.dueno(x, y)[1]), FTp = B.map(([x, y], i) => {
    const m = distP[i] - 0.8 * Math.SQRT2 * (dB[i] < 0 ? a : 3); if (m <= 0) return FtRd; // bajo el propio perfil la placa no se flecta
    // dirección en la que el perno se separa del perfil
    let q = null, dm = Infinity; for (const s of S.seg) { const v = _distSeg(x, y, s); if (v < dm) { dm = v; q = s; } } const t = Math.max(0, Math.min(1, ((x - q[0]) * q[4] + (y - q[1]) * q[5]) / q[6])), enX = Math.abs(x - q[0] - t * q[4]) >= Math.abs(y - q[1] - t * q[5]);
    const ex = borde[i][enX ? 0 : 1], e = borde[i][enX ? 1 : 0], bp = enX ? p.By : p.Bx, fila = B.filter(r => Math.abs(r[enX ? 0 : 1] - (enX ? x : y)) < 1).length;
    const l = Math.min(Math.PI * m, (Math.PI * m + w[i]) / 2, Math.PI * m / 2 + e, 2 * m + 0.625 * ex, e / 2 + m + 0.3125 * ex, w[i] / 4 + m + 0.3125 * ex, bp / (2 * fila)), Mpl = 0.25 * l * p.tp ** 2 * sp.fy / GM0_PL;
    if (Lb > 8.8 * m ** 3 * As / (l * p.tp ** 3)) return 2 * Mpl / m; const n = Math.min(ex, 1.25 * m); return Math.min(4 * Mpl / m, (2 * Mpl + n * FtRd) / (m + n)); });
  /* cada fila de pernos del contorno, entera: la placa se dobla de lado a lado (leff ≤ bp/2 en la tabla 6.6). Con cartelas no puede doblarse así */
  const filas = S.C.length ? [] : [[0, -1], [0, 1], [1, -1], [1, 1]].map(([q, s]) => { const co = Math.max(...B.map(t => s * t[q])), I = B.map((_, i) => i).filter(i => s * B[i][q] > co - 1), m = co - s * S.caja[2 * q + (s > 0 ? 1 : 0)] - 0.8 * Math.SQRT2 * a, bp = q ? p.Bx : p.By; return m > 0 && { I, R: (Lb > 8.8 * m ** 3 * As * I.length / (bp / 2 * p.tp ** 3) ? 1 : 2) * bp * p.tp ** 2 * sp.fy / (4 * GM0_PL) / m }; }).filter(Boolean);
  const sueldaB = !['8.8', '10.9'].includes(p.mat); let aB = 0, cB = ''; if (sold && !sueldaB) pon('matsol', 'Soldadura', 'Soldadura de los pernos', 'EN 1993-1-8 4.5', 9.99, 'los pernos 8.8 y 10.9 no se sueldan: elige otro material o tuerca');
  const fvB = Math.min(sp.fu / sp.bw, bm.fub / sp.bw) / (Math.sqrt(3) * GM2_PL), aBm = Math.max(3, 0.7 * Math.min(p.tp, d));
  // cartelas: cada una recoge la presión y los pernos que le quedan más cerca y los lleva al pilar
  const ps = aceroPl(p.ac, p.ts || 1), carS = p.cart ? Math.max(3, 0.7 * p.ts) : 0; let aCar = 0; S.C.forEach(q => {
    const v = Math.max(q.lo - q.t0, q.t1 - q.hi), esb = v * p.hc / Math.hypot(v, p.hc) / p.ts, lim = 14 * Math.sqrt(235 / ps.fy), sob = q.eje ? Math.min(X1 - q.r[1], q.r[0] - X0) : Math.min(Y1 - q.r[3], q.r[2] - Y0);
    pon('caresb', 'Cartelas', 'Esbeltez de la cartela', 'EN 1993-1-1 tabla 5.2', esb / lim, `${_fx(esb, 1)} ≤ 14·ε = ${_fx(lim, 1)} (borde libre)`); pon('carcabe', 'Cartelas', 'La cartela cabe en la placa', 'Constructivo', 10 / Math.max(sob, 1), `sobran ${mm(Math.max(sob, 0))} ≥ 10 mm para el cordón`); });
  const cartelas = (r, k) => S.C.forEach((q, j) => {
    let Rl = 0, Rh = 0; const al = [[0, 0], [0, 0]], w = q.hi - q.lo, mete = (f, t) => { Rh += f * (t - q.lo) / w; Rl += f * (q.hi - t) / w; if (t > q.hi) { al[1][0] += f; al[1][1] += f * (t - q.hi); } else if (t < q.lo) { al[0][0] += f; al[0][1] += f * (q.lo - t); } };
    F.o.forEach((o, i) => { if (o === j && r.sig[i] > 0) mete(r.sig[i] * F.A[i], (q.eje ? F.y : F.x)[i]); }); B.forEach((b, i) => { if (dB[i] === j && r.T[i] > 0) mete(-r.T[i], b[q.eje]); });
    al.forEach(([V, Me], i) => { const v = i ? q.t1 - q.hi : q.lo - q.t0; if (v < 1) return; const s = 6 * Math.abs(Me) / (p.ts * p.hc ** 2), t = Math.abs(V) / (p.ts * p.hc), vm = Math.sqrt(s * s + 3 * t * t), fd = ps.fy / GM0_PL; pon('car', 'Cartelas', `Resistencia de la cartela junto a ${EL}`, 'EN 1993-1-1 6.2', vm / fd, `√(σ² + 3τ²) = ${_fx(vm, 0)} ≤ ${_fx(fd, 0)} MPa (V = ${kN(V)}, M = ${_fx(Math.abs(Me) / 1e6, 2)} kN·m)`, k.nombre);
      aCar = Math.max(aCar, Math.abs(V) / (v * fvw)); }); // a la placa: dos cordones, con el doble de la fuerza media por si no se reparte por igual
    aCar = Math.max(aCar, Math.max(Math.abs(Rl), Math.abs(Rh)) / (2 * p.hc * fvw)); pon('carsol', 'Cartelas', 'Soldadura de la cartela', 'EN 1993-1-8 4.5.3.3', aCar / carS, `garganta ${_fx(Math.min(carS, multiplo(Math.max(aCar, 3), 0.5)), 1)} mm: necesita ${_fx(aCar, 1)} y admite ${_fx(carS, 1)} mm (${zap.bar ? `a ${EL}` : 'al pilar'}: ${kN(Math.max(Math.abs(Rl), Math.abs(Rh)))} por arista)`, k.nombre); });
  // anclaje
  const Z = [zap.x0, zap.x1, zap.y0, zap.y1], bz = B.map(([x, y]) => Math.min(x - Z[0], Z[1] - x, y - Z[2], Z[3] - y)), hef = p.L, psRe = Math.min(1, 0.5 + hef / 200);
  const conoRk = I => { const q = conoGrupo(I.map(i => B[i]), hef, Z, fck, p.fis); return { N: q.N * psRe, scr: q.scr }; };
  const todos = B.map((_, i) => i), kcp = (zap.cose ? 0.75 : 1) * 2 / GC_PL, /* con armadura que cose el cono, tres cuartas partes */ VRcp = kcp * conoRk(todos).N, fbd0 = fbdCE(fck) * (d <= 32 ? 1 : (132 - d) / 100), fbdB = B.map(([, y]) => fbd0 * (y > (zap.yMala ?? Infinity) ? 0.7 : 1)), /* EN 1992-1-1 8.4.2 */ dh = multiplo(2.5 * d, 5), adh = p.ext === 'cabeza' ? 0 : 1, conP = p.ext === 'patilla', pats = conP ? patillas(B, p, zap) : [], corta = conP && p.pat < patillaMin(d) - 0.1;
  // α1 = 0,7 solo con patilla completa y más de 3Ø de hormigón a los lados (EN 1992-1-1 tabla 8.2)
  const alfaP = B.map((_, i) => conP && !corta && Math.min((w[i] - d) / 2, bz[i] - d / 2) > 3 * d ? 0.7 : 1);
  if (conP) { const s = Math.min(...pats.map(q => q[2])); pon('pata', 'Anclaje', `La patilla cabe en ${SO}`, 'Constructivo', p.pat / Math.max(s, 1), `${mm(p.pat)} ≤ ${mm(Math.max(s, 0))} libres`);
    pon('patc', 'Anclaje', 'Patilla corta', 'EN 1992-1-1 8.4', p.pat ? patillaMin(d) / p.pat : 9.99, `${mm(p.pat)} < ${mm(patillaMin(d))} (radio de doblado + 5Ø rectos): el perno se cuenta como recto`, '', true); }
  if (pats.mal) pon('patx', 'Anclaje', 'Las patillas no tropiezan entre sí', 'Constructivo', 9.99, 'no caben sin tocarse o sin tocar otro perno: hacen falta pernos más separados, patillas más cortas o pernos con cabeza');
  const bx = B.reduce((s, q) => s + q[0], 0) / nb, by = B.reduce((s, q) => s + q[1], 0) / nb; let peor = null, solo = null; const memo = new Map(), Ts = [];
  const soloRk = () => solo || (solo = celdasCono(B, 3 * hef, Z).map((r, i) => { if (bz[i] <= 0) return 0; const [x, y] = B[i], h = hefEstrecho([x - r[0], r[1] - x, y - r[2], r[3] - y], 0, hef), l = v => Math.min(v, 1.5 * h); return kcp * (p.fis ? 8.9 : 12.7) * Math.sqrt(fck) * h ** 1.5 * (l(x - r[0]) + l(r[1] - x)) * (l(y - r[2]) + l(r[3] - y)) / (9 * h * h) * Math.min(1, 0.7 + 0.3 * bz[i] / (1.5 * h)) * psRe; })); // desconchamiento perno a perno, para la torsión
  /* Descascarado lateral de los pernos con cabeza pegados a un borde (c1 ≤ 0,5·hef): el peor de los cuatro bordes */
  const lateral = T => { let r = null; for (const [q, s, bo] of [[0, -1, Z[0]], [0, 1, Z[1]], [1, -1, Z[2]], [1, 1, Z[3]]]) {
    const cs = i => s * (bo - B[i][q]), tr = todos.filter(i => T[i] > 1); if (!tr.length) break; const c1 = Math.min(...tr.map(cs)); if (c1 > 0.5 * hef) continue; if (c1 <= 0) return { eta: 9.99, N: 0, R: 0, c1: 0 };
    const F = tr.filter(i => cs(i) < c1 + 1).sort((a, b) => B[a][1 - q] - B[b][1 - q]), t = F.map(i => B[i][1 - q]), n = F.length, lo = Z[q ? 0 : 2], hi = Z[q ? 1 : 3], N = F.reduce((a, i) => a + T[i], 0); let an = 0, fin = -Infinity; for (const x of t) { const a = Math.max(lo, x - 2 * c1, fin), b = Math.min(hi, x + 2 * c1); if (b > a) { an += b - a; fin = b; } }
    const eN = Math.abs(F.reduce((a, i, j) => a + T[i] * t[j], 0) / N - t.reduce((a, b) => a + b, 0) / n), psg = n > 1 ? Math.max(1, Math.sqrt(n) + (1 - Math.sqrt(n)) * (t[n - 1] - t[0]) / (n - 1) / (4 * c1)) : 1;
    const R = (p.fis ? 8.7 : 12.2) * c1 * Math.sqrt(Math.PI / 4 * (dh * dh - d * d)) * Math.sqrt(fck) * an * (2 * c1 + Math.min(2 * c1, zap.h - hef)) / (16 * c1 * c1) * Math.min(1, 0.7 + 0.3 * Math.min(t[0] - lo, hi - t[n - 1]) / (2 * c1)) * psg / (1 + 2 * eN / (4 * c1)) / GC_PL; if (!r || N / R > r.eta) r = { eta: N / R, N, R, c1, n };
  } return r; };
  if (adh && !bm.corr) pon('anc', 'Anclaje', 'Anclaje por adherencia', 'EN 1992-1-1 8.4', 9.99, 'Con varilla lisa no se puede contar con la adherencia: usa barra corrugada o cabeza');
  for (const k of combs) {
    const r = repartoPlaca(F, kc, fjd, B, kb, k), T = r.T, Tm = Math.max(...T), V = Math.hypot(k.Vx, k.Vy), sin = r.mal || r.max > 1.03 * fjd, eta = r.mal ? 9.99 : sin ? r.max / fjd : r.med / fjd;
    pon('horm', 'Hormigón y placa', 'Presión del hormigón en el área eficaz comprimida', 'EN 1993-1-8 6.2.5', eta, sin ? `sin equilibrio con fjd = ${_fx(fjd, 1)} MPa: placa pequeña o delgada` : `media ${_fx(r.med, 1)} ≤ fjd = ${_fx(fjd, 1)} MPa (α = ${_fx(alfa, 2)}, c = ${_fx(c, 0)} mm)`, k.nombre);
    for (const q of corridas) { const r = q.F.total ? repartoPlaca(q.F, q.kc, q.fjd, B, kb, k) : { mal: true, max: 0, med: 0 }, sin = r.mal || r.max > 1.03 * q.fjd; pon('horm', 'Hormigón y placa', 'Presión del hormigón en el área eficaz comprimida', 'EN 1993-1-8 6.2.5', r.mal ? 9.99 : sin ? r.max / q.fjd : r.med / q.fjd, sin ? `corrida ${mm(mueve)}, sin equilibrio con fjd = ${_fx(q.fjd, 1)} MPa: ${SO} es pequeñ${/^la /.test(SO) ? 'a' : 'o'} para ese recorrido` : `corrida ${mm(mueve)}: media ${_fx(r.med, 1)} ≤ fjd = ${_fx(q.fjd, 1)} MPa (α = ${_fx(q.alfa, 2)}, c = ${_fx(q.c, 0)} mm)`, k.nombre); }
    T.forEach((t, i) => { if (t > 1e-3) pon('placa', 'Hormigón y placa', 'Flexión de la placa junto al perno traccionado', 'EN 1993-1-8 6.2.6.11', FTp[i] > 0 ? t / FTp[i] : 9.99, `${kN(t)} ≤ ${kN(FTp[i])} por perno (casquillo en T)`, k.nombre); });
    for (const q of filas) { const N = q.I.reduce((s, i) => s + T[i], 0); if (N > 1) pon('fila', 'Hormigón y placa', 'Flexión de la placa a lo largo de una fila de pernos', 'EN 1993-1-8 6.2.6.11 y tabla 6.6', N / q.R, `${kN(N)} ≤ ${kN(q.R)} entre sus ${q.I.length} pernos`, k.nombre); }
    if (S.C.length && !r.mal) cartelas(r, k);
    if (!peor || Tm > peor.Tm) peor = { Tm, T, k };
    pon('trac', 'Pernos', 'Tracción en el perno más cargado', 'EN 1993-1-8 tabla 3.4', Tm / FtRd, `${kN(Tm)} ≤ ${kN(FtRd)}`, k.nombre);
    // cortante: rozamiento y, el resto, entre los pernos, con la torsión por la excentricidad del grupo
    if (des && k.N < -1) pon('lev', 'Anclaje', 'El apoyo deslizante se levanta', 'Constructivo', 10 - k.N / 1e9, `tira hacia fuera con ${kN(-k.N)}: solo lo sujetan los pernos, con arandelas que tapen el rasgado y contratuerca`, k.nombre, true);
    const Ff = des ? 0 : 0.2 * Math.max(0, k.N), f = V > 0 ? Math.max(0, 1 - Ff / V) : 0, vs = cortantesPerno(B, bx, by, des, f * k.Vx, f * k.Vy, k.Mz); let vm = 0, tv = 0;
    if (des) { // en la dirección en que se mueve no hay quien aguante
      const q = ra ? Math.abs(k.Vx * ra[0] + k.Vy * ra[1]) : V; if (!ra && (V > 100 || Math.abs(k.Mz) > 1e5)) pon('libre', 'Pernos', 'Fuerza que los pernos no sujetan', 'EN 1993-1-8 6.2.2(5)', 9.99, `${kN(V)} y ${_fx(Math.abs(k.Mz) / 1e6, 2)} kN·m de giro: con agujeros grandes en las dos direcciones no los aguanta nada. Haz que deslice en una sola dirección`, k.nombre);
      else if (ra && q > 100 && q > 0.02 * Math.abs(k.N)) pon('libre', 'Pernos', 'Fuerza en la dirección en que desliza', 'Constructivo', 10 + q / 1e9, `${kN(q)}: los pernos no la sujetan. La placa tiene que quedar perpendicular a la reacción, no horizontal`, k.nombre, true); }
    B.forEach((_, i) => { const v = Math.hypot(...vs[i]); vm = Math.max(vm, v); { const q = Math.hypot(v, T[i]) / (Math.PI * d * fvB); if (q > aB) { aB = q; cB = k.nombre; } } tv = Math.max(tv, v / Fvb + T[i] / (1.4 * FtRd)); });
    pon('cort', 'Pernos', 'Cortante en el perno más cargado', 'EN 1993-1-8 6.2.2', Fvb > 0 ? vm / Fvb : vm > 1 ? 9.99 : 0, `${kN(vm)} ≤ ${kN(Fvb)} (V = ${kN(V)}, rozamiento ${kN(Ff)})`, k.nombre);
    if (vm > 1 && Tm > 1) pon('tv', 'Pernos', 'Tracción y cortante a la vez', 'EN 1993-1-8 tabla 3.4', tv, `Fv/Fv,Rd + Ft/(1,4·Ft,Rd) = ${_fx(tv, 2)} ≤ 1`, k.nombre);
    if (adh) { if (bm.corr) { let l = 0, al = 1; T.forEach((t, i) => { const v = Math.max(alfaP[i] * d / 4 * t / As / fbdB[i], 10 * d, 100); if (v > l) { l = v; al = alfaP[i]; } }); pon('anc', 'Anclaje', `Longitud de anclaje (${conP ? 'con patilla' : 'recto'})`, 'EN 1992-1-1 8.4', l / p.L, `lbd = ${mm(l)} ≤ L = ${mm(p.L)}${conP ? `, α1 = ${_fx(al, 1)}` : ''}`, k.nombre); } }
    else { const R = (p.fis ? 7.5 : 10.5) * Math.PI / 4 * (dh * dh - d * d) * fck / GC_PL; pon('anc', 'Anclaje', 'Arrancamiento de la cabeza', 'EN 1992-4 7.2.1.5', Tm / R, `${kN(Tm)} ≤ ${kN(R)} (arandela Ø${dh})`, k.nombre); }
    Ts.push(T);
    /* desconchamiento por detrás de los pernos: todo el grupo y, si la torsión los hace empujar en sentidos contrarios, el perno peor (EN 1992-4 7.2.2.4) */
    const Vr = des ? ra ? Math.abs(k.Vy * ra[0] - k.Vx * ra[1]) : 0 : V, vp = f === 1 ? vs : cortantesPerno(B, bx, by, des, k.Vx, k.Vy, k.Mz), vq = vp.map(q => Math.hypot(...q)), vqm = Math.max(...vq), contra = vqm > 1 && [0, 1].some(c => Math.min(Math.max(...vp.map(q => q[c])), -Math.min(...vp.map(q => q[c]))) > 0.1 * vqm); let bV = 0;
    if (Vr > 1) { bV = VRcp > 0 ? Vr / VRcp : 9.99; pon('pry', 'Anclaje', 'Desconchamiento por cortante (pry-out)', 'EN 1992-4 7.2.2.4', bV, `${kN(Vr)} ≤ ${kN(VRcp)}`, k.nombre); }
    if (contra) { const R1 = soloRk(), i = vq.reduce((a, v, j) => (R1[j] > 0 ? v / R1[j] : 9.99) > (R1[a] > 0 ? vq[a] / R1[a] : 9.99) ? j : a, 0), e1 = R1[i] > 0 ? vq[i] / R1[i] : 9.99; bV = Math.max(bV, e1); pon('pry', 'Anclaje', 'Desconchamiento por cortante (pry-out)', 'EN 1992-4 7.2.2.4', e1, `${kN(vq[i])} ≤ ${kN(R1[i])} en el perno más desfavorable, por el giro`, k.nombre); }
    const la = adh ? null : lateral(T), bH = adh ? 0 : Math.max(la ? la.eta : 0, Tm / ((p.fis ? 7.5 : 10.5) * Math.PI / 4 * (dh * dh - d * d) * fck / GC_PL)); if (la) pon('blow', 'Anclaje', 'Descascarado lateral junto al borde', 'EN 1992-4 7.2.1.8', la.eta, `${kN(la.N)} ≤ ${kN(la.R)} (${la.n > 1 ? `${la.n} pernos` : '1 perno'} a ${mm(la.c1)} del borde)`, k.nombre);
    const tr = todos.filter(i => T[i] > 1e-3 * Math.max(Tm, 1) && T[i] > 1); let bT = 0, coT = false, bE = 0;
    if (tr.length) {
      const ck = tr.join(); if (!memo.has(ck)) memo.set(ck, conoRk(tr)); const Ng = tr.reduce((s, i) => s + T[i], 0), ec = q => Math.abs(tr.reduce((s, i) => s + T[i] * B[i][q], 0) / Ng - tr.reduce((s, i) => s + B[i][q], 0) / tr.length), { N: Nk, scr } = memo.get(ck), NRd = Nk / (1 + 2 * ec(0) / scr) / (1 + 2 * ec(1) / scr) / GC_PL;
      const cosido = zap.cose && Ng > (NRd || 0), k3 = 2 / 3, hace = (bT = Math.max(bH, cosido ? 0.25 : NRd > 0 ? Ng / NRd : 9.99), coT = cosido) ? Math.max(0.25, Math.min(1, bV < 1 ? (1 - bV ** k3) ** 1.5 : 0)) : 1; // hace: a cuánto puede trabajar la armadura que cose para que quepa también el cortante
      if (bV > 0.005) { const bN = bT; pon('nvh', 'Anclaje', 'Tracción y cortante a la vez en el hormigón', 'EN 1992-4 7.2.3', cosido ? bN ** k3 + bV ** k3 : Math.min(bN ** 1.5 + bV ** 1.5, (bN + bV) / 1.2), cosido ? `cortante al ${_fx(100 * bV, 0)} %${bH > 0.25 ? ` y tracción al ${_fx(100 * bH, 0)} %` : ''}, con los cercos holgados` : `tracción al ${_fx(100 * bN, 0)} % y cortante al ${_fx(100 * bV, 0)} %`, k.nombre); }
      if (zap.cose) { if (cosido) pon('cose', 'Anclaje', 'Armadura que cose el cono de hormigón', 'EN 1992-4 7.2.1.9', 10 + Ng / hace / 1e9, `el hormigón solo aguanta ${kN(NRd)} de los ${kN(Ng)} que tiran: hacen falta ${_fx(Ng / hace / (zap.cose / 1.15) / 100, 1)} cm² de cercos u horquillas pegados a los pernos, a menos de ${mm(0.75 * hef)}, y anclados al fondo`, k.nombre, true); }
      else pon('cono', 'Anclaje', 'Rotura por cono de hormigón', 'EN 1992-4 7.2.1.4', NRd > 0 ? Ng / NRd : 9.99, `${kN(Ng)} ≤ ${kN(NRd)} (${tr.length} perno${tr.length > 1 ? 's' : ''} a tracción)`, k.nombre);
    }
    // borde de hormigón por cortante: solo avisa, porque la armadura de la zapata puede coserlo y aquí no se cuenta
    if (vm > 1) for (const [q, s, bo] of [[0, -1, Z[0]], [0, 1, Z[1]], [1, -1, Z[2]], [1, 1, Z[3]]]) {
      const c1 = Math.min(...B.map(t => s * (bo - t[q]))); if (c1 <= 0 || c1 >= Math.min(10 * hef, 60 * d)) continue;
      /* todo el cortante va a la fila del borde; la torsión, a cada perno lo suyo, y solo cuentan los que empujan hacia fuera */
      const fi = todos.filter(i => s * (bo - B[i][q]) < c1 + 1), Vg = vs.reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]), en = fi.map(i => vs[i].map((v, c) => v - Vg[c] / nb + Vg[c] / fi.length)), em = fi.map((_, j) => j).filter(j => s * en[j][q] > 1e-6 * vm); if (!em.length) continue; const vq2 = em.reduce((a, j) => a + s * en[j][q], 0), VE = Math.hypot(vq2, em.reduce((a, j) => a + en[j][1 - q], 0)); if (vq2 <= 1e-6 * VE) continue;
      const fr = em.map(j => B[fi[j]][1 - q]).sort((m, n) => m - n), lo = Z[q ? 0 : 2], hi = Z[q ? 1 : 3], fe = em.map(j => s * en[j][q]), eV = Math.abs(em.reduce((a, j, i) => a + fe[i] * B[fi[j]][1 - q], 0) / vq2 - fr.reduce((a, t) => a + t, 0) / fr.length); let an = 0, fin = -Infinity; for (const t of fr) { const i0 = Math.max(lo, t - 1.5 * c1, fin), i1 = Math.min(hi, t + 1.5 * c1); if (i1 > i0) { an += i1 - i0; fin = i1; } }
      const lf = Math.min(hef, d <= 24 ? 12 * d : Math.max(8 * d, 300)), V0 = (p.fis ? 1.7 : 2.4) * d ** (0.1 * Math.sqrt(lf / c1)) * lf ** (0.1 * (d / c1) ** 0.2) * Math.sqrt(fck) * c1 ** 1.5, c2 = Math.min(fr[0] - lo, hi - fr[fr.length - 1]), ca = vq2 / VE, sa = Math.sqrt(1 - ca * ca);
      const VRd = V0 * an * Math.min(1.5 * c1, zap.h) / (4.5 * c1 * c1) * Math.min(1, 0.7 + 0.3 * c2 / (1.5 * c1)) * Math.max(1, Math.sqrt(1.5 * c1 / zap.h)) / Math.sqrt(ca * ca + (0.5 * sa) ** 2) / (1 + 2 * eV / (3 * c1)) / GC_PL; bE = Math.max(bE, VE / VRd);
      pon('bordeV', 'Anclaje', 'Borde de hormigón por cortante', 'EN 1992-4 7.2.2.5', VE / VRd, `${kN(VE)} frente a ${kN(VRd)} ${zap.hacia ? zap.hacia[2 * q + (s > 0)] : `hacia ${s > 0 ? '+' : '−'}${q ? 'Y' : 'X'}`}, a ${mm(c1)} del borde`, k.nombre, true);
    }
    if (bT > 0 && bE > 0.005) pon('nvhB', 'Anclaje', 'Tracción a la vez que el cortante hacia el borde', 'EN 1992-4 7.2.3', coT ? bT ** (2 / 3) + bE ** (2 / 3) : Math.min(bT ** 1.5 + bE ** 1.5, (bT + bE) / 1.2), `tracción al ${_fx(100 * bT, 0)} % y borde al ${_fx(100 * bE, 0)} %`, k.nombre, true);
  }
  /* la placa se corre con la barra y los pernos no: el tiro y el cortante les llegan descentrados. Se repite con los pernos corridos hacia cada lado y queda lo peor */
  if (mueve) for (const [a, b] of ra ? [ra] : [[1, 0], [0, 1]]) for (const s of [mueve, -mueve]) { const x = s * a, y = s * b, q = comprobarPlaca(S0, { ...p, px: p.px + x, py: p.py + y }, z, { ...zap, x0: zap.x0 + x, x1: zap.x1 + x, y0: zap.y0 + y, y1: zap.y1 + y, ...(zap.yMala === undefined ? {} : { yMala: zap.yMala + y }), des: { ...des, mov: 0 } }, combs); for (const c of q.comp) if (['placa', 'fila', 'trac', 'cort', 'tv', 'anc', 'pry', 'blow', 'cono', 'cose', 'nvh', 'bordeV', 'nvhB'].includes(c.id)) pon(c.id, c.grupo, c.nombre, c.ref, c.eta, `corrida ${mm(mueve)}: ${c.val}`, c.comb, c.aviso); }
  if (sold && sueldaB) pon('solb', 'Soldadura', 'Soldadura de los pernos a la placa', 'EN 1993-1-8 4.5.3.3', aB > aBm ? 0 : aB / aBm, aB > aBm ? `penetración completa, en taladro avellanado: en ángulo haría falta garganta ${_fx(aB, 1)} mm` : `garganta ${_fx(Math.min(aBm, multiplo(Math.max(aB, 3), 0.5)), 1)} mm alrededor del perno, por debajo`, cB);
  if (Q.has('bordeV') && Q.get('bordeV').eta > 1) Q.delete('nvhB'); // con el otro aviso basta
  const comp = [...Q.values()].filter(q => !q.aviso || q.eta > 1), malas = comp.filter(q => !q.aviso && !(q.eta <= 1.0001));
  return { B, pats, choca, holg, C: S.C, aCar: S.C.length ? Math.min(carS, multiplo(Math.max(aCar, 3), 0.5)) : 0, comp, malas, cumple: !malas.length, vale: !malas.some(m => !A_MANO.includes(m.id)), eta: Math.max(...comp.filter(q => !q.aviso).map(q => q.eta)), a, gt, c, fjd, alfa, Aef: F.total, FtRd, Fvb, FTp, dh, peor, Ts, cono: { hef, fck, fis: p.fis, k: psRe / GC_PL } };
}

/* ---------- Dimensionado ---------- */
/* Agujero para moverse des.x y des.y a cada lado: distancias mínimas de su centro al borde en X y en Y (EN 1993-1-8 tabla 3.3: 1,5·d0 al eje del rasgado y al centro de sus extremos). Si se mueve en las dos direcciones, es un agujero redondo grande */
const dirRasgado = des => des.dir || (des.x && des.y ? null : des.x || !des.y ? [1, 0] : [0, 1]); // null: en las dos
/* Lo más cerca del perfil que llega un perno al recorrer su agujero */
function distRasgado(S, [x, y], des) { const e = dirRasgado(des); if (!e) return Math.max(0, S.dist(x, y) - des.car); const a = [x - e[0] * des.car, y - e[1] * des.car, x + e[0] * des.car, y + e[1] * des.car], t = _tramo(...a); return S.dist(a[0], a[1]) <= 0 || S.dist(a[2], a[3]) <= 0 ? 0 : S.seg.reduce((m, q) => Math.min(m, _distTramos(t, q)), Infinity); }
const bordeRasgado = (d0, des) => !dirRasgado(des) ? [0, 1].map(() => Math.max(1.5 * d0 + des.car, 1.2 * (d0 + 2 * des.car))) : [1.5 * d0 + des.x, 1.5 * d0 + des.y];
const textoRasgado = (d0, des) => !dirRasgado(des) ? `agujeros redondos de ${_fx(d0 + 2 * des.car, 0)} mm` : `agujeros rasgados de ${_fx(d0, 0)} × ${_fx(d0 + 2 * des.car, 0)} mm${des.dir ? ', girados respecto a la placa' : ''}`;
/* Deslizamiento en el plano de la placa: vs, direcciones libres; X e Y, sus ejes; car, lo que se mueve a cada lado; mov, lo que sale en el cálculo (mm). null si no hay. Con una sola dirección, el rasgado va en ella aunque no siga los lados de la placa */
function deslizaPlaca(vs, X, Y, car, mov) {
  const P = vs.map(v => [V.dot(v, X), V.dot(v, Y)]).filter(p => Math.hypot(...p) > 0.02).map(p => p.map(q => q / Math.hypot(...p))); if (!P.length) return null; const m = mov === undefined ? {} : { mov }, a = P[0]; if (P.some(p => Math.abs(p[0] * a[1] - p[1] * a[0]) > 0.02)) return { x: car, y: car, car, ...m };
  const e = Math.abs(a[1]) < 0.02 ? [1, 0] : Math.abs(a[0]) < 0.02 ? [0, 1] : a.map(q => _red(q, 1e6)); return { x: Math.abs(e[0]) * car, y: Math.abs(e[1]) * car, car, ...(e[0] && e[1] ? { dir: e } : {}), ...m };
}
/* De lo que se mueve en el cálculo, en m, a lo que se deja: 5 mm más, y al menos 10 */
const recorridoPlaca = (u, s) => u && u.car !== null && u.car !== undefined ? u.car : Math.min(200, Math.max(10, multiplo(s * 1000 + 5, 5))); // más de 20 cm no es un agujero: lo dirá la comprobación del recorrido
/* Lo que no se arregla creciendo: se avisa y lo decide el usuario */
const A_MANO = ['holg', 'matsol', 'rec', 'libre', 'cabeP'];
function combinacionesPlaca(R, id) { return R.casos.filter(c => c.tipo === 'ELU').map(c => { const r = c.reac.get(id); return { nombre: c.nombre, N: r[2] * 1e3, Vx: -r[0] * 1e3, Vy: -r[1] * 1e3, Mx: -r[3] * 1e6, My: -r[4] * 1e6, Mz: -r[5] * 1e6 }; }); }
/* Las combinaciones que pueden mandar: extremos de axil, momentos y cortante, y momentos con poco axil */
function combosExtremas(C) {
  const f = [c => c.N, c => -c.N, c => Math.hypot(c.Vx, c.Vy), c => Math.abs(c.Mz)]; for (let i = 0; i < 8; i++) { const a = Math.cos(i * Math.PI / 4), b = Math.sin(i * Math.PI / 4); f.push(c => a * c.Mx + b * c.My, c => (a * c.Mx + b * c.My) / 200 - c.N / 2); }
  return [...new Set(f.map(g => C.reduce((m, c) => g(c) > g(m) ? c : m)))];
}
/* Parte de la placa por defecto (o del estado anterior) y crece solo lo que pide cada comprobación. Lo fijado por el usuario no se toca */
function disenarPlaca(S, pil, z, zap, C, combs, antes, quieto) {
  const r = tanteaPlaca(S, pil, z, zap, C, combs, antes, quieto), g = C.pla, u = z.pl || validarPlaca(); if (quieto || !u.tp || r.vale || (antes && antes.nada)) return r;
  /* con el espesor fijado y sin solución: se parte de otros lados, diámetros y números de pernos, primero sin cartelas. Se hace una sola vez por placa, no en cada vuelta con la zapata */
  const s0 = Math.round(ladoPlaca(Math.max(pil.w1, pil.w2)) * 1000), dmin = u.d || g.dmin, peso = t => t.peso + 6.17e-3 * t.B.length * t.p.d ** 2 * t.p.L / 1000, puede = g.cart ? cartelasPosibles(pil, z).filter(k => !g.cdir || k === g.cdir) : [];
  for (const k of u.cart ? [null] : g.cart === 2 && puede.length ? puede : ['', ...puede]) {
    let v = null; for (const l of z.pa && z.pb ? [0] : [0, 50]) for (const d of u.d ? [u.d] : [16, 20, 24].filter(d => d >= dmin)) for (const [nx, ny] of u.nx !== null ? [[0, 0]] : [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      const t = dimensionarPlaca(S, pil, z, { ...zap, lejos: true, solo: true }, C, combs, { lado: s0 + l, tp: 10, d, nx, ny, L: 300, cart: '', ts: 10, hc: 150, it: (antes && antes.it) || 0 }, quieto, k); if (t.vale && (!v || peso(t) < peso(v))) v = t; }
    if (v) return v;
  }
  r.estado.nada = 1; return r;
}
function tanteaPlaca(S, pil, z, zap, C, combs, antes, quieto) {
  const g = C.pla, u = z.pl || validarPlaca(), hace = (k, a) => dimensionarPlaca(S, pil, z, zap, C, combs, a, quieto, k); if (quieto || u.cart || (antes && antes.cart)) return hace(null, antes);
  const puede = g.cart ? cartelasPosibles(pil, z).filter(k => !g.cdir || k === g.cdir) : [], r0 = g.cart === 2 && puede.length ? null : hace('', antes); if (!puede.length || (r0 && r0.vale && (u.tp || r0.p.tp <= g.tmax))) return r0; if (r0 && zap.otra && r0.malas.length && r0.malas.every(q => ['cono', 'pry', 'nvh', 'blow', 'cabe', 'recub', 'pata', 'patx', 'canto'].includes(q.id))) return r0; // zap.otra: luego se probará cosiendo el cono; eso no lo arreglan las cartelas
  // con cartelas: la solución que cumpla con menos acero; si no mejoran la placa lisa, se queda la lisa
  const v = puede.map(k => hace(k, null)).filter(r => r.vale).sort((a, b) => b.cumple - a.cumple || a.peso - b.peso)[0]; return v && !(r0 && r0.vale && v.p.tp >= r0.p.tp) ? v : r0 || hace(puede[0], null);
}
function dimensionarPlaca(S, pil, z, zap, C, combs, antes, quieto, cart) {
  const { des, cara } = zap;
  const s0 = Math.round(ladoPlaca(Math.max(pil.w1, pil.w2)) * 1000);
  const g = C.pla, u = z.pl || validarPlaca(), mat = u.mat || g.mat, dmin = u.d || g.dmin, s = antes ? { ...antes } : { lado: s0, tp: 10, d: dmin, nx: 0, ny: 0, L: 300, cart: '', ts: 10, hc: 150 }; if (cart !== null) s.cart = cart;
  const Lmax = z.h > 0 ? Math.max(100, Math.floor((z.h * 1000 - 50) / 50) * 50) : 1000; s.L = Math.min(Math.max(s.L, zap.Lmin || 0), Lmax); s.d = Math.max(s.d, dmin);
  const base = () => { const q = conPlaca(pil, z, s.lado / 1000), d = u.d || s.d, e = multiplo(g.eb * taladro(d, g.sobre), 5) + (s.mb || 0), [mx, my] = des ? bordeRasgado(taladro(d, g.sobre), des).map(v => multiplo(v, 5)) : [0, 0];
    const libre = cara ? [Math.min(q.px - q.c1 / 2 - z.lim.x0, z.lim.x1 - q.px - q.c1 / 2), Math.min(q.py - q.c2 / 2 - z.lim.y0, z.lim.y1 - q.py - q.c2 / 2)] : [z.sx ? 0 : Infinity, z.sy ? 0 : Infinity], er = k => Math.max(e, k ? my : mx, libre[k] === Infinity ? 0 : multiplo((C.rec - Math.max(0, libre[k])) * 1000 + d / 2, 5)), ex = u.ex || er(0), ey = u.ey || er(1); return { Bx: q.c1 * 1000, By: q.c2 * 1000, px: q.px * 1000, py: q.py * 1000, tp: u.tp || s.tp, d, nx: u.nx ?? s.nx, ny: u.ny ?? s.ny, ex, ey, un: u.un || (des ? 'tuerca' : g.uni), L: u.L || s.L, pat: u.pat || patillaPerno(d), ac: u.ac || g.ac, mat, ext: u.ext || (!MAT_PERNO[mat].corr || s.cab === 2 ? 'cabeza' : s.cab ? 'recto' : g.ext), rosca: g.rosca, sobre: g.sobre, fis: g.fis }; }, ct = p => { p.cart = u.cart ? (u.cart === 'no' ? '' : u.cart) : s.cart; if (p.cart && !cartelasPosibles(pil, z).length) p.cart = ''; p.ts = u.ts || s.ts; const w = [p.cart.includes('x') && [S.caja[0] - p.px + p.Bx / 2, p.px + p.Bx / 2 - S.caja[1]], p.cart.includes('y') && [S.caja[2] - p.py + p.By / 2, p.py + p.By / 2 - S.caja[3]]].filter(Boolean).flat(); p.hc = u.hc || Math.max(s.hc, multiplo(Math.max(0, ...w), 50)); return p; }, datos = () => ct(base());
  // movimientos posibles; cada uno devuelve false si ya no puede crecer o lo ha fijado el usuario
  const sube = (k, l, max = Infinity) => { if (u[k]) return false; const v = l.find(x => x > s[k]); if (!v || v > max) return false; s[k] = v; return true; };
  const cab = () => !cara || u.ext || s.cab === 2 || !MAT_PERNO[mat].corr || g.ext === 'cabeza' ? false : (s.cab = !s.cab && g.ext !== 'recto' && Lmax >= 45 * (u.d || s.d) ? 1 : 2, true); // si la patilla no cabe: rectos y más largos si hay fondo, y si no, acabados en cabeza
  const llena = () => cara && s.lado / 1000 >= Math.max(z.pa ? 0 : z.lim.x1 - z.lim.x0, z.pb ? 0 : z.lim.y1 - z.lim.y0), lado = () => (z.pa && z.pb) || s.lado >= s0 + 500 || llena() ? false : (s.lado += 50, true), esp = m => sube('tp', ESP_PLACA, m), diam = m => sube('d', D_PERNO.filter(x => x !== 27 && x !== 33), m), largo = () => u.L || s.L + 50 > Lmax ? false : (s.L += 50, true);
  // más pernos: 6 u 8, primero en los lados que más ayudan al momento; con tuerca, solo si los nuevos no caen sobre el pilar
  const solapes = (q, h) => { const K = conCartelas(S, q, z); return q.un === 'soldado' ? 0 : pernosPlaca(q).filter(b => (des ? distRasgado(K, b, des) : K.dist(...b)) < h).length; };
  const mas = r => { if (u.nx !== null || s.nx + s.ny > 1) return false; const y = Math.abs(r.peor.k.My) >= Math.abs(r.peor.k.Mx), l = s.nx + s.ny ? [[1, 1], ...(y ? [[0, 2], [2, 0]] : [[2, 0], [0, 2]])] : y ? [[0, 1], [1, 0]] : [[1, 0], [0, 1]], q = datos(), n0 = solapes(q, r.holg), v = l.find(([nx, ny]) => solapes({ ...q, nx, ny }, r.holg) <= n0); if (!v) return false; [s.nx, s.ny] = v; return true; };
  // la placa crece por la holgura solo si así se arregla; junto a una medianera puede que no
  const cabria = r => { if (z.pa && z.pb) return false; const l = s.lado; let ok = false; for (let i = 1; i <= 4 && !ok; i++) { s.lado = l + 50 * i; ok = !solapes(datos(), r.holg); } s.lado = l; return ok; }, pend = r => r.malas.filter(m => m.id === 'holg' ? s.lado < s0 + 500 && cabria(r) : !A_MANO.includes(m.id));
  const largoC = () => cara && s.L >= 400 ? false : largo(), ladoC = () => cara && s.lado >= s0 + 200 ? false : lado(); // en un elemento de hormigón, el cono no se arregla con pernos o placas enormes: se cose
  // cerca de los bordes, alargar los pernos o la placa puede empeorar el cono: se crece solo si mejora
  const alivia = (r, f, id = 'cono') => { const a = { ...s }, e = q => (q.comp.find(c => c.id === id) || { eta: 0 }).eta; if (!f()) return false; const t = comprobarPlaca(S, datos(), z, zap, sub), q = t.malas.filter(m => m.id !== 'cose'); if (e(t) < e(r) - 1e-3 && (id === 'cono' || !q.some(m => !r.malas.some(w => w.id === m.id)))) return true; Object.assign(s, a); return false; };
  const corre = r => (u.ex && u.ey) || (s.mb || 0) >= 120 ? false : (s.mb = (s.mb || 0) + 10, !solapes(datos(), r.holg)); // pernos más lejos del borde
  const otros = (r, id) => alivia(r, () => mas(r), id) || alivia(r, () => mas(r) && mas(r), id); // más pernos, de uno en uno o en los cuatro lados
  const arreglo = { cubre: () => lado(), holg: () => lado(), borde: () => lado(), sep: () => lado(), placa: r => esp(30) || (zap.lejos && ['placa', 'fila'].some(k => alivia(r, () => corre(r), k))) || diam(20) || mas(r) || esp(50) || diam(36), horm: () => esp(25) || (s.lado < s0 + 150 && lado()) || esp(50) || (s.lado < s0 + 400 && lado()),
    trac: r => diam(24) || mas(r) || diam(36) || lado() || esp(50), pata: () => cab(), patx: () => cab() || lado(), anc: r => largo() || cab() || diam(24) || mas(r) || diam(36), cono: r => alivia(r, largoC) || alivia(r, ladoC) || mas(r), pry: r => alivia(r, largoC, 'pry') || alivia(r, ladoC, 'pry') || otros(r, 'pry'), blow: r => alivia(r, () => corre(r), 'blow') || alivia(r, () => diam(24), 'blow') || otros(r, 'blow') || alivia(r, () => diam(36), 'blow') || alivia(r, ladoC, 'blow'), nvh: r => ['largo', 'lado'].some(k => alivia(r, k === 'largo' ? largoC : ladoC, 'nvh')) || alivia(r, () => corre(r), 'nvh') || otros(r, 'nvh') || alivia(r, () => diam(36), 'nvh'),
    carcabe: () => lado(), caresb: () => sube('ts', ESP_PLACA, 30), car: () => (!u.hc && s.hc < 300 && (s.hc = Math.max(s.hc, datos().hc) + 50, true)) || sube('ts', ESP_PLACA, 30), carsol: () => (!u.hc && s.hc < 400 && (s.hc = Math.max(s.hc, datos().hc) + 50, true)) || sube('ts', ESP_PLACA, 30) };
  arreglo.tv = arreglo.cort = arreglo.trac; arreglo.fila = arreglo.placa; const arregla = r => Object.keys(arreglo).some(i => pend(r).some(m => m.id === i) && arreglo[i](r));
  let sub = combosExtremas(combs), r = null;
  if (!quieto) for (let i = 0; i < 90; i++) {
    r = comprobarPlaca(S, datos(), z, zap, sub); if (pend(r).length) { if (!arregla(r)) break; continue; }
    if (sub.length === combs.length) break; const t = comprobarPlaca(S, datos(), z, zap, combs); if (!pend(t).length) break; const n = new Set(pend(t).map(m => m.comb)), otra = combs.filter(c => n.has(c.nombre) && !sub.includes(c)); if (!otra.length) sub = combs; else sub = [...sub, ...otra];
  }
  // al crecer, la longitud sube antes que la placa y puede quedar de más: en las primeras vueltas con la zapata se busca la menor que cumple
  s.it = ((antes && antes.it) || 0) + 1; if (!quieto && s.it < 4 && !u.L && r && r.vale) { const L1 = s.L; for (s.L = Math.min(Math.max(cara ? zap.cose ? 200 : 150 : 300, zap.Lmin || 0), L1); s.L < L1; s.L += 50) if (!comprobarPlaca(S, datos(), z, zap, sub).vale || !comprobarPlaca(S, datos(), z, zap, combs).vale) continue; else break; }
  if (!quieto && u.tp && r && !r.vale && !zap.lejos) { const t = dimensionarPlaca(S, pil, z, { ...zap, lejos: true }, C, combs, antes, quieto, cart); if (t.vale) return t; } /* con el espesor fijado, otra vez con los pernos más lejos del borde */
  const fija = !!(z.pa || z.pb || (z.px ?? null) !== null || (z.py ?? null) !== null || Object.values(u).some(v => v !== null && v !== '')), otra = !!(z.pa || z.pb || (z.px ?? null) !== null || (z.py ?? null) !== null || Object.entries(u).some(([q, v]) => q !== 'car' && v !== null && v !== '')); // el recorrido no se puede soltar: no cuenta para buscar otra
  // con lo que ha fijado el usuario no hay solución: lo demás se queda como en la placa automática, sin crecer en vano
  if (!quieto && otra && !r.vale && !zap.solo) Object.assign(s, disenarPlaca(S, pil, { ...z, pa: 0, pb: 0, px: null, py: null, pl: u.car === null ? null : { ...validarPlaca(), car: u.car } }, zap, C, combs, antes, false).estado);
  const p = datos(); r = comprobarPlaca(S, p, z, { ...zap, h: z.h > 0 ? zap.h : Math.max(zap.h, p.L + 50) }, combs);
  const pc = r.C.reduce((t, q) => t + (p.hc * (q.hi - q.lo) + (p.hc + 30) / 2 * (q.t1 - q.t0 - q.hi + q.lo)) * p.ts * 7850e-9, 0);
  return { ...r, p, estado: s, fija, pesoCar: pc, peso: p.Bx * p.By * p.tp * 7850e-9 + pc };
}
const textoCartelas = r => r.C.length ? `${r.C.length} de ${_fx(r.p.hc, 0)} × ${_fx(r.p.ts, 0)} mm, ${{ x: '∥ X', y: '∥ Y', xy: '∥ X e Y' }[r.p.cart]}` : '';
const textoPernos = r => `${r.B.length} Ø${r.p.d}`;

/* ---------- Cimentación y placas a la vez ---------- */
/* Extremos deslizantes del pilar de acero que nace en ese apoyo: [{ b, lado }]. Si a la placa llega algo más que no desliza, ninguno */
function pieDeslizante(m, id) { const l = m.barras.filter(b => (b.i === id || b.j === id) && b.sec.mat === 'acero' && !esTirante(b.sec)).map(b => ({ b, lado: b.i === id ? 0 : 1 })); return l.length && l.every(x => tipoExtremo(x.lado ? x.b.rj : x.b.ri) === 2) ? l : []; }
/* Por qué no se puede dar la placa de un pie: unas barras deslizan y otras no */
function pieMixto(m, id) { const l = m.barras.filter(b => (b.i === id || b.j === id) && b.sec.mat === 'acero' && !esTirante(b.sec)), q = l.filter(b => tipoExtremo(b.i === id ? b.ri : b.rj) === 2); return q.length && q.length < l.length ? `${l.map(b => m.nombreBarra(b.id)).join(' y ')} comparten la placa de N${id}, y no todas se mueven igual: pon en sus extremos el mismo apoyo o, si se mueven juntas, haz deslizante el apoyo de N${id}` : ''; }
/* La zapata depende de la placa (vuelos, punzonamiento, canto para los pernos) y la placa de la zapata (bordes y canto) */
/* Bordes de la zapata en ejes X e Y, medidos desde el eje del pilar, en m: [x0, x1, y0, y1]. Si va girada (la de un muro inclinado en planta), el rectángulo sin girar que seguro queda dentro alrededor de la placa */
function bordesZapata(q) {
  const g = giroDe(q); if (!g) return [q.c[0] - q.a / 2, q.c[0] + q.a / 2, q.c[1] - q.b / 2, q.c[1] + q.b / 2]; const L = [Infinity, Infinity, Infinity, Infinity], p = q.pil, medio = [Math.abs(p.px || 0) + p.c1 / 2, Math.abs(p.py || 0) + p.c2 / 2];
  for (let i = 0; i < 4; i++) { const a = g + i * Math.PI / 2, k = Math.round(a / (Math.PI / 2)), s = i < 2 ? 1 : -1, D = (i % 2 ? q.b : q.a) / 2 + s * q.c[i % 2], j = ((k % 4) + 4) % 4; L[j] = Math.min(L[j], D - medio[j % 2 ? 0 : 1] * Math.abs(Math.sin(a - k * Math.PI / 2))); for (let e = 0; e < 4; e++) { const n = Math.cos(a - e * Math.PI / 2); if (n > 1e-9) L[e] = Math.min(L[e], (D - medio[e % 2 ? 0 : 1] * Math.abs(Math.sin(a - e * Math.PI / 2))) / n); } /* en línea recta tampoco se sale por otro lado */ }
  return [-L[2], L[0], -L[3], L[1]];
}
function calcularBases(m, R) {
  let PL = {}, res, placas; const est = {}, sec = new Map(), cb = new Map(), dz = new Map(), /* lo que se mueve cada apoyo deslizante */ hechas = R._placas || (R._placas = new Map()); // placas ya resueltas con estos esfuerzos: al editar una no se repiten las demás
  const Lc = {}, va = new Map(); for (let v = 0; v < 12; v++) { /* si el cono conjunto de dos placas vecinas no aguanta, pernos igual de largos y, si no basta, más largos */
  for (let k = 0; k < 6; k++) {
    res = calcularCimentacion(m, R, PL); const nuevo = {}; placas = [];
    for (const q of res.zapatas) {
      if (!q.a || !q.pil.placa) continue; if (q.pil.sec.mat !== 'acero') { placas.push({ id: q.id, sinCalculo: true, pil: q.pil }); continue; } const por = pieMixto(m, q.id); if (por) { placas.push({ id: q.id, sinCalculo: true, por, pil: q.pil }); continue; }
      const z = { ...zapataDe(m, q.id) }; if (!sec.has(q.id)) { sec.set(q.id, seccionPlaca(q.pil)); cb.set(q.id, combinacionesPlaca(R, q.id)); const l = libresApoyo(m.nudo(q.id)), ex = pieDeslizante(m, q.id), lx = ex.flatMap(x => dirsDeslizante(m, x.b, x.lado)); if (l.length || lx.length) dz.set(q.id, { l: [...l, ...lx], s: Math.max(0, ...R.casos.map(c => { const u = [0, 1, 2].map(k => c.u[R.P.dof(q.id, k)]); return Math.hypot(...l.map(v => V.dot(u, v))); })) + (lx.length ? corridoHor(R, ex) : 0) }); }
      const [lx0, lx1, ly0, ly1] = bordesZapata(q), zap = { x0: lx0 * 1000, x1: lx1 * 1000, y0: ly0 * 1000, y1: ly1 * 1000, h: q.h * 1000, fck: m.cim.fck, rec: m.cim.rec * 1000, ...(Lc[q.id] ? { Lmin: Lc[q.id] } : {}) }, w = dz.get(q.id); if (w) zap.des = deslizaPlaca(w.l, [1, 0, 0], [0, 1, 0], recorridoPlaca(z.pl, w.s), w.s * 1000) || undefined;
      const ck = JSON.stringify([q.id, z, zap, m.cim.pla, m.cim.rec, est[q.id], k === 5]); if (!hechas.has(ck)) hechas.set(ck, disenarPlaca(sec.get(q.id), q.pil, z, zap, m.cim, cb.get(q.id), est[q.id], k === 5));
      const r = hechas.get(ck); est[q.id] = r.estado; placas.push({ id: q.id, pil: q.pil, S: sec.get(q.id), zap, ...(zap.des ? { des: zap.des, car: zap.des.car, corrido: w.s } : {}), ...r }); nuevo[q.id] = { lado: r.estado.lado / 1000, e: r.p.tp, hmin: multiplo(r.p.L + 50, 50) / 1000 };
    }
    if (JSON.stringify(nuevo) === JSON.stringify(PL)) break; if (k < 5) PL = nuevo;
  }
  let otra = false; for (const { l, eta } of conosZapatas(m, res.comunes || [], placas, cb)) {
    const ck = l.map(r => r.id).join(), M = Math.max(...l.map(r => r.p.L)), libres = l.filter(r => !(zapataDe(m, r.id).pl || {}).L), corto = libres.filter(r => r.p.L < M - 1), antes = va.get(ck); if (!libres.length || (antes && !(eta < antes - 1e-3))) continue; va.set(ck, eta);
    for (const r of corto.length ? corto : libres) { Lc[r.id] = corto.length ? M : M + 50; otra = true; }
  } if (!otra) break; }
  res.placas = placas; return res;
}
