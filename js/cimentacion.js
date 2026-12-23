/* Cimentación: zapatas aisladas centradas, de medianera y de esquina, con vigas centradoras.
   Unidades: kN, m y kN/m². Criterios (los del programa de pórticos de hormigón):
   · Terreno con las combinaciones ELS características y el peso propio de la zapata. Dos criterios a elegir:
     1: σmed ≤ σadm y σmáx ≤ 1,25·σadm, con reparto trapecial o triangular (admite despegue); 2: σmáx ≤ σadm sin despegue.
   · Zapata en ELU (Código Estructural, Anejo 19): flexión en la sección a 0,15·c dentro del pilar, cortante a d
     de la cara y punzonamiento con la reducción por la presión del terreno (6.4.4(2)). Presión neta, sin peso propio.
   · Zapatas excéntricas: la viga centradora recoge la excentricidad por equilibrio (clásico) y el terreno trabaja
     con presión uniforme en esa dirección. Medianera: una viga; esquina: dos, una por dirección.
     La zapata del pilar interior no se descarga con ΔN; se comprueba que ese pilar no se levante (0,90·G ≥ ΔN). */
'use strict';
const CIM_DEF = () => ({ sadm: 200, hmin: 0.5, fck: 25, fyk: 500, gh: 25, phiC: 20, bC: 0.4, ratio: 1.6, rec: 0.05, phiZ: 0, phiE: 16, terr: 1, rio: 1, bR: 0.4, hR: 0.4, Lr: 10, rios: {}, pla: PLA_DEF(), v: 2, zap: {} });
const TIPOS_ZAP = { centrada: 'Centrada', medianera: 'De medianera', esquina: 'De esquina' };
const _fx = (v, d = 2) => v.toFixed(d).replace('.', ',');

function validarCim(c) {
  const d = CIM_DEF(); if (!c || typeof c !== 'object') return d;
  for (const k of ['sadm', 'hmin', 'fck', 'fyk', 'gh', 'phiC', 'bC', 'ratio', 'bR', 'hR', 'Lr', 'rec', 'phiZ', 'phiE', 'terr']) if (Number.isFinite(c[k]) && c[k] > 0) d[k] = c[k];
  d.pla = validarPla(c.pla); if (c.rio === 0) d.rio = 0;
  if (c.rios && typeof c.rios === 'object') for (const [k, v] of Object.entries(c.rios)) if (/^\d+-\d+$/.test(k)) d.rios[k] = v ? 1 : 0; // puestas (1) o quitadas (0) a mano
  const sg = v => v > 0 ? 1 : v < 0 ? -1 : 0, ent = v => Number.isInteger(v) && v > 0 ? v : 0, pos = v => Number.isFinite(v) && v > 0 ? v : 0;
  if (c.zap && typeof c.zap === 'object') for (const [k, z] of Object.entries(c.zap)) {
    const id = Number(k); if (!Number.isInteger(id) || id < 1 || !z || typeof z !== 'object') continue;
    const tipo = TIPOS_ZAP[z.tipo] ? z.tipo : 'centrada'; let sx = sg(z.sx), sy = sg(z.sy);
    if (tipo === 'centrada') sx = sy = 0; else if (tipo === 'medianera') { if (sx && sy) sy = 0; if (!sx && !sy) sx = 1; } else { sx = sx || 1; sy = sy || 1; }
    const num = v => Number.isFinite(v) && Math.abs(v) < 5 && (c.v >= 2 || v) ? v : null; // null: automático (en la versión 1 era el 0)
    // placa de anclaje (pilares metálicos o de madera): pa × pb y desplazamiento de su centro respecto al eje del pilar
    d.zap[id] = { tipo, sx, sy, cx: ent(z.cx), cy: ent(z.cy), a: pos(z.a), b: pos(z.b), h: pos(z.h), pa: pos(z.pa), pb: pos(z.pb), px: num(z.px), py: num(z.py), ox: sx ? null : num(z.ox), oy: sy ? null : num(z.oy), pl: validarPlaca(z.pl) }; // ox, oy: centro de la zapata respecto al de la placa o pilar
  }
  return d;
}
const zapataDe = (m, id) => m.cim.zap[id] || { tipo: 'centrada', sx: 0, sy: 0, cx: 0, cy: 0, a: 0, b: 0, h: 0, pa: 0, pb: 0, px: null, py: null, ox: null, oy: null, pl: validarPlaca() };

/* Nudos que llevan zapata: apoyados en vertical sobre un plano horizontal */
function nudosZapata(m) { return m.nudos.filter(n => n.ap[2] && Math.abs(normalApoyo(n.ej)[2]) > 0.99); }

/* Placa de anclaje por defecto: cuadrada desde 20 × 20 cm, de 5 en 5 cm, hasta volar al menos 5 cm por cada lado del
   lado más largo del perfil. En las caras de medianera solo vuela 2 cm: la placa se corre hacia el interior */
const PLACA = { min: 20, paso: 5, vuelo: 5, medianera: 0.02, e: 10 }; // cm, cm, cm, m, mm
const ladoPlaca = w => Math.max(PLACA.min, Math.ceil((w * 100 + 2 * PLACA.vuelo) / PLACA.paso - 1e-6) * PLACA.paso) / 100;

/* Pilar que arranca del nudo: lo que apoya en la zapata (c1 en X × c2 en Y, con centro en px, py respecto al eje del pilar).
   En hormigón, el propio pilar; en los demás materiales, su placa de anclaje */
function pilarEn(P, id, z = {}, pl = null) { // pl: placa ya dimensionada {lado, e}
  const p = pilarBase(P, id); if (!p.placa) return { ...p, c1: p.w1, c2: p.w2, px: (p.x0 + p.x1) / 2, py: (p.y0 + p.y1) / 2 };
  return { ...conPlaca(p, z, pl ? pl.lado : ladoPlaca(Math.max(p.w1, p.w2))), e: pl ? pl.e : PLACA.e };
}
/* Añade al pilar p su placa: cuadrada de lado s, salvo lo que haya fijado el usuario */
function conPlaca(p, z, s) {
  const c1 = z.pa || s, c2 = z.pb || s, eje = (v, lado, c, a, b) => v ?? (lado > 0 ? b + PLACA.medianera - c / 2 : lado < 0 ? a - PLACA.medianera + c / 2 : (a + b) / 2);
  return { ...p, c1, c2, px: eje(z.px, z.sx, c1, p.x0, p.x1), py: eje(z.py, z.sy, c2, p.y0, p.y1), definida: !!(z.pa || z.pb) || (z.px ?? null) !== null || (z.py ?? null) !== null };
}
/* Rectángulo que envuelve la sección del pilar, en ejes globales y respecto a su eje */
function pilarBase(P, id) {
  for (const e of P.E) {
    const ini = e.b.i === id; if (!ini && e.b.j !== id) continue; const x = e.R[0]; if (Math.abs(x[2]) < 0.7 || (ini ? x[2] : -x[2]) <= 0) continue;
    const p = propiedades(e.z.sec), q = [p.y0, p.y1].flatMap(y => [p.z0, p.z1].map(z => [0, 1].map(k => (e.R[1][k] * y + e.R[2][k] * z) / 1000))), X = q.map(v => v[0]), Y = q.map(v => v[1]);
    const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
    return { x0, x1, y0, y1, w1: x1 - x0, w2: y1 - y0, placa: e.z.sec.mat !== 'hormigon', barra: e.z.id, sec: e.z.sec, ejes: [e.R[1], e.R[2]] };
  }
  return { x0: -0.15, x1: 0.15, y0: -0.15, y1: 0.15, w1: 0.3, w2: 0.3, placa: false, barra: 0, supuesto: true };
}
/* Vuelos de la zapata desde las caras del pilar o de la placa: [−X, +X, −Y, +Y] */
function vuelosZapata(pil, a, b, c) { const x = c[0] - pil.px, y = c[1] - pil.py, m = (a - pil.c1) / 2, n = (b - pil.c2) / 2; return [m - x, m + x, n - y, n + y]; }
/* Distancia desde el eje del pilar hasta el borde de su zapata en la dirección unitaria u */
function salidaZapata(z, u) { return Math.min(...[[u[0], z.c[0], z.a], [u[1], z.c[1], z.b]].filter(q => Math.abs(q[0]) > 1e-9).map(([d, c, l]) => (c + Math.sign(d) * l / 2) / d)); }

/* Apoyo hacia el que va la centradora: el más próximo en la dirección u (desde el nudo hacia el interior) */
function destinoCentradora(m, n, u, forzado, ids) {
  const vale = q => { const d = [q.x - n.x, q.y - n.y], L = Math.hypot(...d); return L > 0.3 && (d[0] * u[0] + d[1] * u[1]) / L > 0.9 ? L : 0; };
  if (forzado) { const q = m.nudo(forzado); return q && ids.has(q.id) && vale(q) ? q : null; }
  let r = null, Lm = Infinity; for (const q of m.nudos) { if (q.id === n.id || !ids.has(q.id)) continue; const L = vale(q); if (L && L < Lm) { Lm = L; r = q; } }
  return r;
}

/* Presiones bajo una zapata a (X) × b (Y) con carga N y excentricidades ex, ey. Sin tracciones */
function presiones(N, ex, ey, a, b) {
  ex = Math.abs(ex); ey = Math.abs(ey); const med = N / (a * b);
  if (N <= 0) return { med: 0, max: Infinity, k: Infinity, levanta: true };
  const k = 6 * (ex / a + ey / b); // k ≤ 1: resultante en el núcleo central, sin despegue
  if (k <= 1 + 1e-12) return { med, k, max: med * (1 + 6 * ex / a + 6 * ey / b), min: med * (1 - 6 * ex / a - 6 * ey / b) };
  if (ex >= a / 2 || ey >= b / 2) return { med, k, max: Infinity, vuelca: true };
  const tri = (ed, ld, eo, lo) => ed <= ld / 6 ? N / (ld * (lo - 2 * eo)) * (1 + 6 * ed / ld) : 2 * N / (3 * (lo - 2 * eo) * (ld / 2 - ed));
  return { med, k, max: Math.max(tri(ex, a, ey, b), tri(ey, b, ex, a)), min: 0, triangular: true };
}

/* Hormigón armado (Anejo 19) */
const fctmCE = fck => fck <= 50 ? 0.30 * fck ** (2 / 3) : 2.12 * Math.log(1 + (fck + 8) / 10);
function vRdcCE(d, rho, fck) { const k = Math.min(2, 1 + Math.sqrt(0.2 / d)); return Math.max(0.18 / 1.5 * k * (100 * Math.min(rho, 0.02) * fck) ** (1 / 3), 0.035 * k ** 1.5 * Math.sqrt(fck)); } // MPa
/* Armadura de tracción (cm²) para M (kN·m) en una sección bw × d (m); bloque rectangular */
function armaduraFlexion(M, bw, d, fck, fyk) {
  const fcd = fck / 1.5 * 1000, fyd = fyk / 1.15 * 1000, mu = Math.abs(M) / (bw * d * d * fcd), min = Math.max(0.26 * fctmCE(fck) / fyk, 0.0013) * bw * d * 1e4;
  if (mu > 0.372) return { As: Infinity, min, mu, ok: false };
  const w = 1 - Math.sqrt(1 - 2 * mu); return { As: Math.max(w * bw * d * fcd / fyd * 1e4, min), min, mu, ok: true };
}
/* Parrilla: diámetro y separación para As (cm²) repartida en un ancho (m) */
function parrilla(As, ancho, rec = 0.05, phiZ = 0) {
  const lista = phiZ ? [phiZ] : [12, 16, 20, 25], util = (ancho - 2 * rec) * 100;
  for (const phi of lista) {
    const aB = Math.PI * phi * phi / 400, n = Math.max(3, Math.ceil(As / aB)), s = Math.min(30, Math.floor(util / (n - 1) / 2.5) * 2.5);
    if (s >= 10) { const nr = Math.floor(util / s) + 1; return { ok: true, phi, s, n: nr, As: nr * aB, texto: `Ø${phi} c/${fmtC(s)} cm` }; }
  }
  const phi = lista[lista.length - 1]; return { ok: false, phi, s: 10, n: 0, As: 0, texto: `No cabe con Ø${phi} c/10 cm` };
}
/* Tensión de adherencia de cálculo (8.4.2, buena adherencia) y longitud básica de anclaje en mm para la tensión σ (MPa) */
const fbdCE = fck => 2.25 * 0.7 * fctmCE(fck) / 1.5, lbCE = (phi, sig, fck) => phi / 4 * sig / fbdCE(fck);
const cm5 = mm => Math.ceil(mm / 50 - 1e-9) * 0.05; // de mm a m, de 5 en 5 cm
/* Anclaje de la parrilla (9.8.2.2): a cada distancia x del borde, desde h/2, la barra ancla Fs = R·ze/zi.
   p: presión de cálculo; v: vuelos a los dos lados; dentro: 0,15·c. Devuelve la patilla necesaria (0: barra recta) */
function anclajeParrilla(p, ancho, v, dentro, par, d, h, { fck, fyk, rec }) {
  const fyd = fyk / 1.15, phi = par.phi, cd = Math.min((par.s * 10 - phi) / 2, rec * 1000), a1 = cd > 3 * phi ? 0.7 : 1, min = Math.max(0.3 * lbCE(phi, fyd, fck), 10 * phi, 100); let recta = true, Lp = 0, peor = null;
  for (const w of v) if (w > 1e-6) for (let i = 0, x0 = Math.min(h / 2, w); i <= 10; i++) {
    const x = x0 + (w - x0) * i / 10, Fs = p * ancho * x * (w + dentro - x / 2) / (0.9 * d), lb = lbCE(phi, Math.min(fyd, Fs / par.As * 10), fck), hay = Math.max(0, x - rec) * 1000;
    if (Math.max(lb, min) > hay + 1e-6) recta = false; if (!peor || Math.max(lb, min) - hay > peor.pide - peor.hay) peor = { pide: Math.max(lb, min), hay }; Lp = Math.max(Lp, Math.max(a1 * lb, min) - hay);
  }
  return { patilla: recta ? 0 : cm5(Math.max(Lp, 10 * phi)), ...peor };
}
/* Perímetro de punzonamiento a la distancia r de un pilar c1 × c2, dentro de una zapata con vuelos vu. Si un borde queda
   a menos de r, el perímetro se abre hacia él (6.4.2(4)); con bordes opuestos a menos de r ya no hay punzonamiento */
function perimetroPunz(c1, c2, vu, r) {
  const x = vu.slice(0, 2).filter(v => v < r - 1e-9), y = vu.slice(2).filter(v => v < r - 1e-9); if (x.length > 1 || y.length > 1) return null; const q = Math.PI * r;
  if (x.length && y.length) { const L = c1 + x[0], K = c2 + y[0]; return { u: L + K + q / 2, A: L * K + r * (L + K) + q * r / 4, beta: 1.5, tipo: 'esquina' }; }
  if (x.length || y.length) { const L = x.length ? c1 + x[0] : c2 + y[0], K = x.length ? c2 : c1; return { u: 2 * L + K + q, A: L * (K + 2 * r) + K * r + q * r / 2, beta: 1.4, tipo: 'borde' }; }
  return { u: 2 * (c1 + c2) + 2 * q, A: c1 * c2 + 2 * r * (c1 + c2) + q * r, beta: 1, tipo: 'interior' };
}
const fmtC = v => String(Math.round(v * 10) / 10).replace('.', ',');
const barrasPara = (As, phi) => Math.max(2, Math.ceil(As / (Math.PI * phi * phi / 400)));

/* ---------- Esfuerzos en la base de cada zapata ---------- */
/* Del pilar a la zapata: F = −reacción. Momento en la cara inferior, en el eje del pilar: Mb = Mo + (0,0,h) × F */
function cargaBase(r, h) { const F = [-r[0], -r[1], -r[2]], Mo = [-r[3], -r[4], -r[5]]; return { N: r[2], H: Math.hypot(F[0], F[1]), Mb: [Mo[0] - h * F[1], Mo[1] + h * F[0]] }; }
function resolverLineal(A, b) {
  const n = b.length, M = A.map((f, i) => [...f, b[i]]);
  for (let c = 0; c < n; c++) { let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-12) return null; for (let i = 0; i < n; i++) if (i !== c) { const f = M[i][c] / M[c][c]; for (let k = c; k <= n; k++) M[i][k] -= f * M[c][k]; } }
  return M.map((f, i) => f[n] / f[i]);
}
/* Equilibrio de pilar + zapata + centradoras. Pilar en el origen; centro de la zapata en c = (dx, dy); vigas hacia los
   puntos P_k, donde el pilar interior sujeta la viga con ΔN_k (hacia abajo). Incógnitas: R (terreno), ΔN_k.
   Ecuaciones: ΣFz y los momentos que recogen las vigas; el momento que no recoge ninguna pasa al terreno */
function equilibrioZapata(N, Mb, W, c, vigas) {
  const [dx, dy] = c, n = vigas.length, A = [[1, ...vigas.map(() => -1)]], b = [N + W];
  const ecX = () => { A.push([dy, ...vigas.map(v => -v.P[1])]); b.push(-Mb[0] + dy * W); }, ecY = () => { A.push([-dx, ...vigas.map(v => v.P[0])]); b.push(-Mb[1] - dx * W); };
  if (n === 2) { ecX(); ecY(); } else if (n === 1) (vigas[0].dir === 'x' ? ecY : ecX)();
  const s = n ? resolverLineal(A, b) : [N + W]; if (!s) return null;
  const R = s[0], dN = s.slice(1), Mr = [Mb[0] + dy * (R - W) - vigas.reduce((t, v, k) => t + v.P[1] * dN[k], 0), Mb[1] - dx * (R - W) + vigas.reduce((t, v, k) => t + v.P[0] * dN[k], 0)];
  // excentricidad de la resultante respecto al centro (el momento residual lo absorbe el terreno)
  return { R, dN, ex: n === 2 || (n === 1 && vigas[0].dir === 'x') ? 0 : Mr[1] / R, ey: n === 2 || (n === 1 && vigas[0].dir === 'y') ? 0 : -Mr[0] / R };
}

/* ---------- Cálculo de toda la cimentación ---------- */
function calcularCimentacion(m, R, PL = {}) { // PL: placas dimensionadas {nudo: {lado, e, hmin}}
  const C = m.cim, P = R.P, nz = nudosZapata(m), ids = new Set(nz.map(n => n.id)), avisos = [];
  if (!nz.length) throw new Error('No hay apoyos sobre un plano horizontal: no hay zapatas que calcular.');
  const els = R.casos.filter(c => c.tipo === 'ELS característica'), elu = R.casos.filter(c => c.tipo === 'ELU');
  if (!els.length || !elu.length) throw new Error('Faltan las combinaciones ELU o ELS características: revisa las hipótesis.');
  const famG = new Set(m.hip.filter(h => TIPOS_HIP[h.tipo].fam === 'G').map(h => 'h' + h.id)), casG = R.casos.filter(c => famG.has(c.clave));
  const NG = id => casG.reduce((s, c) => s + c.reac.get(id)[2], 0);
  const zapatas = [], vigas = [];
  for (const n of nz) {
    const z = zapataDe(m, n.id), pil = pilarEn(P, n.id, z, PL[n.id]), V = [], res = { id: n.id, tipo: z.tipo, pil, avisos: [], comp: [] };
    if (pil.supuesto) res.avisos.push('No hay pilar vertical que arranque de este nudo: se supone 30 × 30 cm.');
    // vigas centradoras
    const dirs = []; if (z.sx) dirs.push(['x', [-z.sx, 0], z.cx]); if (z.sy) dirs.push(['y', [0, -z.sy], z.cy]);
    for (const [dir, u, f] of dirs) {
      const q = destinoCentradora(m, n, u, f, ids);
      if (!q) { res.avisos.push(`No hay ningún apoyo con zapata hacia ${u[0] > 0 ? '+X' : u[0] < 0 ? '−X' : u[1] > 0 ? '+Y' : '−Y'} para la viga centradora${f ? ` (N${f} no vale)` : ''}.`); continue; }
      V.push({ dir, u, q, P: [q.x - n.x, q.y - n.y], L: Math.hypot(q.x - n.x, q.y - n.y) });
    }
    if (dirs.length && V.length < dirs.length) { res.error = true; res.cumple = false; zapatas.push(res); continue; }
    const fijo = z.a > 0 && z.b > 0, lim = C.terr === 2 ? C.sadm : 1.25 * C.sadm; let hx = PL[n.id] ? PL[n.id].hmin : 0; // hx: canto que han pedido los pernos o la estructura
    // dimensiones iniciales
    // a0: lado perpendicular a la medianería (o lado de la zapata cuadrada); el paralelo es ratio·a0
    let a, b; const proporcion = (a0) => z.tipo === 'medianera' ? (z.sx ? [a0, Math.ceil(a0 * C.ratio * 20) / 20] : [Math.ceil(a0 * C.ratio * 20) / 20, a0]) : [a0, a0];
    const Nmax = Math.max(...els.map(c => c.reac.get(n.id)[2]), 1);
    let a0 = Math.max(Math.ceil(Math.sqrt(Nmax / C.sadm / (z.tipo === 'medianera' ? C.ratio : 1)) * 20) / 20, pil.c1 + 0.3, pil.c2 + 0.3, 0.8);
    if (fijo) { a = z.a; b = z.b; } else [a, b] = proporcion(a0);
    // centro respecto al eje del pilar: bajo la placa (más el desplazamiento que fije el usuario); en las excéntricas, con el borde de la placa en la medianería
    const centro = (a, b) => [pil.px + (z.sx ? -z.sx * (a - pil.c1) / 2 : z.ox || 0), pil.py + (z.sy ? -z.sy * (b - pil.c2) / 2 : z.oy || 0)];
    const canto = (a, b) => z.h > 0 ? z.h : Math.max(C.hmin, 0.4, hx, Math.ceil(Math.max(...vuelosZapata(pil, a, b, centro(a, b))) / 2 * 20 - 1e-9) / 20);
    const terreno = (a, b, h) => { let g = null; const W = C.gh * a * b * h, c = centro(a, b);
      for (const k of els) { const cb = cargaBase(k.reac.get(n.id), h), q = equilibrioZapata(cb.N, cb.Mb, W, c, V); if (!q) return { u: Infinity, nombre: k.nombre, med: 0, max: Infinity };
        if (V.length && q.R <= W + 1e-9 && cb.N > 0) return { u: Infinity, nombre: k.nombre, med: 0, max: Infinity, sinEq: true };
        const p = presiones(q.R, q.ex, q.ey, a, b), u = Math.max(p.med / C.sadm, p.max / lim, C.terr === 2 ? p.k : 0); if (!g || u > g.u) g = { u, ...p, R: q.R, ex: q.ex, ey: q.ey, dN: q.dN, nombre: k.nombre }; }
      return g; };
    let h = canto(a, b), T = terreno(a, b, h);
    let E = null; const arma = () => estructuraZapata(n.id, z, pil, a, b, h, centro(a, b), V, elu, C);
    for (let vuelta = 0; vuelta < 8; vuelta++) {
      // crecer hasta cumplir. En las excéntricas, al crecer la zapata crece su excentricidad y la carga de la centradora:
      // si el aprovechamiento deja de bajar, no hay solución con esas luces y se conserva el mejor tamaño
      let mejor = { a0, u: T.u, it: 0 }, it = 0;
      for (; !fijo && it < 300 && T.u > 1.0001 && (V.length ? !T.levanta && it - mejor.it < 12 : it < 160); it++) { a0 = Math.round((a0 + 0.05) * 100) / 100; [a, b] = proporcion(a0); h = canto(a, b); T = terreno(a, b, h); if (T.u < mejor.u) mejor = { a0, u: T.u, it }; }
      if (!fijo && T.u > 1.0001 && (Number.isFinite(mejor.u) || !V.length) && mejor.a0 !== a0) { a0 = mejor.a0; [a, b] = proporcion(a0); h = canto(a, b); T = terreno(a, b, h); }
      if (!Number.isFinite(T.u) && V.length) break;
      // estructura (ELU), aumentando el canto si hace falta; si el peso añadido agota el terreno, otra vuelta
      const h0 = h; E = arma();
      for (let k = 0; k < 40 && !E.ok && !(z.h > 0) && h < 2; k++) { h = Math.round((h + 0.05) * 100) / 100; E = arma(); }
      if (!E.ok && h !== h0) { h = h0; E = arma(); } // ningún canto lo resuelve: se enseña el fallo con el de partida
      T = terreno(a, b, h); if (fijo || T.u <= 1.0001 || h === h0) break; hx = h;
    }
    if (!fijo && T.u > 1.0001 && V.length) res.avisos.push('No hay tamaño de zapata que cumpla: al crecer, crecen su excentricidad y la carga que la centradora pasa al pilar interior. Aumenta σadm, acerca el apoyo interior o fija unas dimensiones (rectangular).');
    if (T.sinEq) res.avisos.push('Con estas dimensiones la centradora no equilibra la zapata (la resultante queda fuera). Reduce la zapata o alarga la centradora.');
    if (!Number.isFinite(T.u) && V.length) { // sin equilibrio posible: no se arma
      Object.assign(res, { a, b, h, c: centro(a, b), T, E: { comp: [], armX: null, armY: null }, vol: a * b * h, vigas: [], error: true, cumple: false });
      res.comp.push(['Equilibrio de la zapata con sus vigas centradoras', false]); zapatas.push(res); continue;
    }
    Object.assign(res, { a, b, h, c: centro(a, b), T, E, vol: a * b * h, vuelos: vuelosZapata(pil, a, b, centro(a, b)), fija: fijo || z.h > 0, vigas: V.map(v => v.q.id) });
    if (Math.min(...res.vuelos) < -1e-6) res.comp.push(['La zapata cubre todo el pilar o la placa', false]);
    const f = v => _fx(v, 0);
    res.comp.push([`Tensión media ${f(T.med)} ≤ σadm ${f(C.sadm)} kN/m² (${T.nombre})`, T.med <= C.sadm * 1.0001]);
    res.comp.push([`Tensión máxima ${Number.isFinite(T.max) ? f(T.max) : '∞ (la resultante sale de la zapata)'} ≤ ${C.terr === 2 ? 'σadm' : '1,25·σadm'} ${f(lim)} kN/m²${T.triangular ? ' (reparto triangular)' : ''}`, T.max <= lim * 1.0001]);
    if (C.terr === 2) res.comp.push(['Sin despegue: resultante en el núcleo central', T.k <= 1.0001]);
    res.comp.push(...E.comp);
    // vigas centradoras
    for (let k = 0; k < V.length; k++) { const v = dimensionarCentradora(n, V, k, a, b, h, centro(a, b), elu, NG, C, pil); vigas.push(v); if (!v.cumple) res.avisos.push(`La viga centradora N${n.id}–N${v.hasta} no cumple.`); }
    res.cumple = res.comp.every(x => x[1]) && !res.error; zapatas.push(res);
  }
  // cantos de zapata y centradora unificados si difieren poco (enrase)
  for (const v of vigas) { const zp = zapatas.find(q => q.id === v.desde); if (zp && v.h < zp.h) v.h = zp.h; }
  vigas.forEach(v => colocarViga(m, v, zapatas));
  const riostras = calcularRiostras(m, zapatas, vigas);
  const volZ = zapatas.reduce((s, q) => s + (q.vol || 0), 0), volV = vigas.reduce((s, v) => s + v.b * v.h * v.Llibre, 0);
  return { zapatas, vigas, riostras, avisos, volZ, volV, volR: riostras.reduce((s, v) => s + v.b * v.h * v.Llibre, 0), nELS: els.length, nELU: elu.length };
}

/* Situación de una viga entre dos zapatas: tramo libre de borde a borde y desplazamiento lateral */
function colocarViga(m, v, zapatas) {
  const a = m.nudo(v.desde), b = m.nudo(v.hasta), u = [(b.x - a.x) / v.L, (b.y - a.y) / v.L], q = [v.desde, v.hasta].map(i => zapatas.find(z => z.id === i));
  v.u = u; v.t0 = salidaZapata(q[0], u); v.t1 = v.L - (q[1].a ? salidaZapata(q[1], [-u[0], -u[1]]) : 0); v.Llibre = Math.max(0, v.t1 - v.t0);
  // si corre a lo largo de una medianería, su cara exterior se enrasa con la de la zapata (la más interior de las dos)
  const k = v.dir === 'x' ? 1 : 0, S = [v.desde, v.hasta].map(i => zapataDe(m, i)[k ? 'sy' : 'sx']), s = S[0] || S[1];
  v.des = [0, 0]; if (s) v.des[k] = s * (Math.min(...q.filter((z, i) => z.a && S[i] === s).map(z => s * z.c[k] + (k ? z.b : z.a) / 2)) - v.b / 2);
  if (!Number.isFinite(v.des[k])) v.des[k] = 0;
  return v;
}

/* Riostras: atan cada zapata con la vecina en X y en Y si no las une ya una centradora. No intervienen en el cálculo:
   llevan las cuantías mínimas de viga (9.2.1.1 y 9.2.2), como en el programa de pórticos */
const claveRiostra = (i, j) => Math.min(i, j) + '-' + Math.max(i, j);
function calcularRiostras(m, zapatas, vigas) {
  const C = m.cim, ids = new Set(zapatas.filter(z => z.a).map(z => z.id)), pares = new Map(), R = [];
  const mete = (i, j) => { const k = claveRiostra(i, j); if (!pares.has(k)) pares.set(k, k.split('-').map(Number)); };
  if (C.rio) for (const i of ids) for (const u of [[1, 0], [0, 1]]) { // vecinas mutuas, al mismo nivel y a menos de la luz máxima
    const n = m.nudo(i), q = destinoCentradora(m, n, u, 0, ids); if (!q || C.rios[claveRiostra(i, q.id)] === 0) continue; const v = destinoCentradora(m, q, [-u[0], -u[1]], 0, ids);
    if (v && v.id === i && Math.hypot(q.x - n.x, q.y - n.y) <= C.Lr + 1e-9 && Math.abs(q.z - n.z) <= 0.5) mete(i, q.id);
  }
  for (const [k, v] of Object.entries(C.rios)) { const [i, j] = k.split('-').map(Number); if (v && i !== j && ids.has(i) && ids.has(j)) mete(i, j); }
  // una centradora ya ata las zapatas que une y las que quedan sobre su trazado
  const sobre = (n, v) => { const a = m.nudo(v.desde), x = n.x - a.x, y = n.y - a.y, t = x * v.u[0] + y * v.u[1]; return Math.abs(x * v.u[1] - y * v.u[0]) < 0.2 && t > -0.2 && t < v.L + 0.2; };
  for (const [i, j] of pares.values()) {
    const a = m.nudo(i), b = m.nudo(j), L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.3 || vigas.some(v => sobre(a, v) && sobre(b, v))) continue;
    const v = colocarViga(m, { desde: i, hasta: j, dir: Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 'x' : 'y', L, b: C.bR, h: C.hR, cumple: true }, zapatas); if (v.Llibre > 0.05) R.push(Object.assign(v, armarRiostra(C)));
  }
  return R;
}
function armarRiostra({ bR: b, hR: h, fck, fyk, rec }) {
  let r = null; for (const phi of [12, 16, 20, 25]) { // As,min por cara = máx(0,26·fctm/fyk; 0,0013)·b·d, con 4 cm libres al menos entre barras
    const d = h - rec - 0.008 - phi / 2000, As = Math.max(0.26 * fctmCE(fck) / fyk, 0.0013) * b * d * 1e4, n = barrasPara(As, phi), libre = (b - 2 * (rec + 0.008) - n * phi / 1000) / (n - 1);
    r = { d, AsMin: As, As: n * Math.PI * phi * phi / 400, n, phi, cabe: d > 0 && libre >= 0.04 }; if (r.cabe) break;
  }
  const sMax = Math.min(100.53e-6 / (0.08 * Math.sqrt(fck) / fyk * b), 0.75 * r.d, 0.20), s = Math.max(0.05, Math.floor(sMax * 40 + 1e-9) / 40); // cØ8 a dos ramas, 20 cm como máximo
  return { AsMin: r.AsMin, As: r.As, sup: `${r.n} Ø${r.phi}`, inf: `${r.n} Ø${r.phi}`, s, cercos: `cØ8 c/${fmtC(s * 100)} cm`, cumple: r.cabe && s <= sMax + 1e-9 };
}

/* Comprobación estructural de la zapata en ELU */
function estructuraZapata(id, z, pil, a, b, h, c, V, elu, C) {
  const { fck, fyk, rec } = C, fcd = fck / 1.5, comp = [], { c1, c2 } = pil, vu = vuelosZapata(pil, a, b, c);
  const casos = elu.map(k => { const cb = cargaBase(k.reac.get(id), h), q = equilibrioZapata(cb.N, cb.Mb, 0, c, V); return q && q.R > 0 ? { k, q, ...cb } : null; }).filter(Boolean);
  if (!casos.length) return { ok: false, comp: [['El pilar no llega comprimido en ninguna combinación ELU: zapata a tracción, no calculada', false]], armX: null, armY: null };
  // manda el mayor vuelo de cada dirección; en las que llevan centradora, desde la cara del pilar hacia un solo lado
  const vx = Math.max(vu[0], vu[1]), vy = Math.max(vu[2], vu[3]), sx = z.sx ? 0 : 0.15 * c1, sy = z.sy ? 0 : 0.15 * c2;
  // en la de medianera, la dirección de la centradora no flecta la zapata (la viga la recoge): armadura mínima
  const kx = z.tipo === 'medianera' && z.sx ? 0 : 1, ky = z.tipo === 'medianera' && z.sy ? 0 : 1; let pX = 0, pY = 0, comb = '';
  for (const { k, q } of casos) { // presión neta de cálculo: uniforme en las direcciones centradas por viga; la máxima del borde en las demás
    const med = q.R / (a * b), x = q.ex ? Math.min(presiones(q.R, q.ex, 0, a, b).max, 3 * med) : med, y = q.ey ? Math.min(presiones(q.R, 0, q.ey, a, b).max, 3 * med) : med;
    if (x > pX) { pX = x; comb = k.nombre; } pY = Math.max(pY, y);
  }
  const MX = kx * pX * b * (vx + sx) ** 2 / 2, MY = ky * pY * a * (vy + sy) ** 2 / 2;
  let fX, fY, aX, aY, dX, dY, px = C.phiZ || 12, py = px; // las barras paralelas a X van abajo; cantos útiles con el Ø resultante
  for (let i = 0; i < 5; i++) {
    dX = h - rec - px / 2000; dY = h - rec - px / 1000 - py / 2000; fX = armaduraFlexion(MX, b, dX, fck, fyk); fY = armaduraFlexion(MY, a, dY, fck, fyk); aX = parrilla(fX.As, b, rec, C.phiZ); aY = parrilla(fY.As, a, rec, C.phiZ);
    if (aX.phi <= px && aY.phi <= py) break; px = Math.max(px, aX.phi); py = Math.max(py, aY.phi);
  }
  for (const [n, M, f, ar] of [['X', MX, fX, aX], ['Y', MY, fY, aY]]) comp.push([`Flexión, armadura paralela a ${n}: Md = ${_fx(M, 1)} kN·m → As = ${_fx(f.As, 2)} cm² → ${ar.texto}`, f.ok && ar.ok]);
  for (const [n, k, p, ancho, v, s, ar, d] of [['X', kx, pX, b, [vu[0], vu[1]], sx, aX, dX], ['Y', ky, pY, a, [vu[2], vu[3]], sy, aY, dY]]) if (ar.ok) {
    const an = anclajeParrilla(k * p, ancho, v, s, ar, d, h, C); ar.patilla = an.patilla; if (an.patilla) ar.texto += `, patilla ${_fx(an.patilla * 100, 0)} cm`;
    comp.push([`Anclaje de la armadura paralela a ${n}: ${an.patilla ? `patilla de ${_fx(an.patilla * 100, 0)} cm (recta: pide ${_fx(an.pide, 0)} mm y hay ${_fx(an.hay, 0)})` : 'barra recta suficiente'} (9.8.2.2)`, an.patilla <= h - 2 * rec + 1e-9]);
  }
  const rX = Math.max(aX.As / (b * dX * 1e4), 1e-5), rY = Math.max(aY.As / (a * dY * 1e4), 1e-5);
  for (const [n, k, p, ancho, v, r, d] of [['X', kx, pX, b, vx, rX, dX], ['Y', ky, pY, a, vy, rY, dY]]) { const Vd = k * p * ancho * Math.max(0, v - d), VR = vRdcCE(d, r, fck) * 1000 * ancho * d; comp.push([`Cortante a d de la cara en ${n}: Vd = ${_fx(Vd, 1)} ≤ VRd,c = ${_fx(VR, 1)} kN (6.2.2)`, Vd <= VR]); }
  // punzonamiento (6.4.4(2)): solo en zapatas centradas; en las excéntricas el pilar está en el borde y la centradora lo recoge
  if (z.tipo === 'centrada') {
    const d = (dX + dY) / 2, vRd = vRdcCE(d, Math.sqrt(rX * rY), fck) * 1000, p0 = perimetroPunz(c1, c2, vu, d) || { beta: 1.5, tipo: 'esquina' }; let rp = 0, r0 = 0, donde = 'interior';
    const u0 = p0.tipo === 'interior' ? 2 * (c1 + c2) : p0.tipo === 'borde' ? Math.min(vu[0] < d || vu[1] < d ? c2 + 3 * d : c1 + 3 * d, 2 * (c1 + c2)) : Math.min(3 * d, c1 + c2);
    for (const { q, N, Mb } of casos) {
      // β = 1 + 1,8·√((ex/by)² + (ey/bx)²) (6.4.3), con el momento respecto al centro del pilar o de la placa
      const Mx = Math.abs(Mb[0] + pil.py * N), My = Math.abs(Mb[1] - pil.px * N), med = q.R / (a * b), dM = r => 1.8 * Math.hypot(My / (c2 + 2 * r), Mx / (c1 + 2 * r));
      for (let i = 1; i <= 20; i++) { const r = 2 * d * i / 20, w = perimetroPunz(c1, c2, vu, r); if (!w) continue; const Vr = N - med * w.A; if (Vr <= 0) continue; const x = Math.max(w.beta * Vr, Vr + dM(r)) / (w.u * d) / (vRd * 2 * d / r); if (x > rp) { rp = x; donde = w.tipo; } }
      r0 = Math.max(r0, Math.max(p0.beta * N, N + dM(2 * d)) / (u0 * d) / 1000 / (0.4 * 0.6 * (1 - fck / 250) * fcd));
    }
    comp.push([`Punzonamiento a r ≤ 2d: aprovechamiento ${_fx(rp * 100, 0)} %${donde === 'interior' ? '' : ` (perímetro abierto: pilar de ${donde})`} (6.4.4(2))`, rp <= 1]);
    comp.push([`Compresión en el perímetro del pilar: aprovechamiento ${_fx(r0 * 100, 0)} % (6.4.5(3))`, r0 <= 1]);
  }
  if (!pil.placa && pil.sec) comp.push(esperasPilar(id, pil, elu, h, vu, px + py, C));
  comp.push([`Zapata rígida: vuelo ≤ 2·h (${_fx(Math.max(vx, vy), 2)} ≤ ${_fx(2 * h, 2)} m)`, Math.max(vx, vy) <= 2 * h + 1e-6]);
  return { ok: comp.every(x => x[1]), comp, armX: aX, armY: aY, MX, MY, comb, dX, dY };
}
/* Esperas de un pilar de hormigón, ancladas a fyd. La patilla solo cuenta a tracción (8.4.1): si el hormigón del pilar no
   basta por sí solo a compresión (σc > fcd, en sección bruta), las esperas tienen que caber rectas */
function esperasPilar(id, pil, elu, h, vu, parr, { fck, fyk, rec, phiE }) {
  const p = propiedades(pil.sec), A = p.A / 1e6, lleno = Math.abs(pil.w1 * pil.w2 - A) < 1e-3 * A, Wm = Math.min(p.Wy, p.Wz) / 1e9, W = lleno ? [pil.w1 * pil.w2 ** 2 / 6, pil.w2 * pil.w1 ** 2 / 6] : [Wm, Wm];
  const fcd = Math.min(fck, +String(pil.sec.grado).replace(/\D/g, '') || fck) / 1.5, sc = Math.max(...elu.map(k => { const r = k.reac.get(id); return (r[2] / A + Math.abs(r[3]) / W[0] + Math.abs(r[4]) / W[1]) / 1000; }));
  const lb = lbCE(phiE, fyk / 1.15, fck), hay = (h - rec) * 1000 - parr, t = `Esperas Ø${phiE}: `;
  if (hay >= lb) return [`${t}rectas, hay ${_fx(hay, 0)} mm ≥ lb = ${_fx(lb, 0)} mm (8.4)`, true];
  if (sc > fcd) return [`${t}hay ${_fx(hay, 0)} mm rectos < lb = ${_fx(lb, 0)} mm y trabajan a compresión (σc = ${_fx(sc, 1)} > fcd = ${_fx(fcd, 1)} MPa): la patilla no cuenta (8.4.1)`, false];
  const Lp = cm5(Math.max(10 * phiE, 0.7 * lb - hay)), sitio = Math.max(...vu) - rec; return [`${t}patilla de ${_fx(Lp * 100, 0)} cm (rectas: ${_fx(hay, 0)} mm < lb = ${_fx(lb, 0)} mm; el hormigón del pilar basta a compresión) (8.4)`, Lp <= sitio + 1e-9];
}

/* Viga centradora: recoge ΔN en el pilar interior; momento máximo ΔN·(L − e) sobre la resultante del terreno */
function dimensionarCentradora(n, V, k, a, b, h, c, elu, NG, C, pil) {
  const { fck, fyk } = C, fcd = fck / 1.5 * 1000, v = V[k], dr = C.rec + 0.008 + C.phiC / 2000; let Md = 0, Vd = 0, dNmax = 0, comb = '';
  const e = Math.abs(c[v.dir === 'x' ? 0 : 1]);
  for (const q of elu) { const cb = cargaBase(q.reac.get(n.id), h), s = equilibrioZapata(cb.N, cb.Mb, 0, c, V); if (!s) continue;
    const dN = s.dN[k], Mv = Math.abs(dN) * Math.max(v.L - e, 0.1); if (Mv > Md) { Md = Mv; Vd = Math.abs(dN); comb = q.nombre; } dNmax = Math.max(dNmax, dN); }
  const bw = C.bC; let hv = Math.max(0.5, h, Math.ceil((Math.sqrt(Md / (0.25 * bw * fcd)) + dr) * 20) / 20);
  const nu1 = 0.6 * (1 - fck / 250); while (hv < 2 && 0.5 * bw * 0.9 * (hv - dr) * nu1 * fcd < Vd) hv = Math.round((hv + 0.05) * 100) / 100;
  const dv = hv - dr, zv = 0.9 * dv, f = armaduraFlexion(Md, bw, dv, fck, fyk), Asi = Math.max(0.25 * f.As, f.min);
  // cercos Ø8 a dos ramas: Asw/s ≥ Vd/(z·fywd) (cotθ = 1) y ρw ≥ 0,08·√fck/fyk; s ≤ 0,75·d y ≤ 30 cm
  const Asw = 2 * Math.PI * 64 / 4 / 1e6, sV = Vd > 0 ? Asw * zv * fyk / 1.15 * 1000 / Vd : Infinity, sMin = Asw / (0.08 * Math.sqrt(fck) / fyk * bw);
  const s = Math.max(0.075, Math.floor(Math.min(sV, sMin, 0.75 * dv, 0.30) * 40) / 40);
  const Fs = dNmax > 0.01 ? 0.9 * NG(v.q.id) / dNmax : Infinity;
  const comp = [[`Flexión: Md = ${_fx(Md, 1)} kN·m → As sup. = ${_fx(f.As, 2)} cm² (${comb})`, f.ok], [`Cortante: Vd = ${_fx(Vd, 1)} kN ≤ VRd,max = ${_fx(0.5 * bw * zv * nu1 * fcd, 1)} kN`, 0.5 * bw * zv * nu1 * fcd >= Vd],
    [`Pilar interior N${v.q.id} sin levantarse: 0,90·G = ${_fx(0.9 * NG(v.q.id), 1)} kN ≥ ΔN = ${_fx(Math.max(dNmax, 0), 1)} kN${Number.isFinite(Fs) ? ` (${_fx(Fs, 2)})` : ''}`, Fs >= 1]];
  return { desde: n.id, hasta: v.q.id, dir: v.dir, L: v.L, b: bw, h: hv, Md, Vd, dN: dNmax, comb,
    sup: `${barrasPara(f.As, C.phiC)} Ø${C.phiC}`, inf: `${barrasPara(Asi, 16)} Ø16`, cercos: `cØ8 c/${fmtC(s * 100)} cm`, comp, cumple: comp.every(x => x[1]) };
}
