/* Unión atornillada con chapa de testa: la viga, con o sin cartela, se suelda en taller a una chapa, y esta se atornilla al ala del pilar.
   Método de los componentes (EN 1993-1-8 6.2.4 a 6.2.7 y 6.3), contrastado con los ejemplos de SCI P398. Es para las vigas que llegan a las alas, J.vigas; las del alma siguen soldadas.
   Cada fila tiene dos tornillos. Las de arriba (up) dan la tracción cuando el momento tira de arriba y las de abajo (dn) cuando tira de abajo; la compresión va por el centro del ala contraria.
   Una cumbrera o un empalme (J.emp) es el lado de la viga por partida doble: dos chapas iguales, una contra otra, sin pilar (6.2.7.2(10); SCI P398, 4.4).
   D.te guarda la chapa de cada viga. Alturas t en los ejes del nudo, como en uniones.js. Unidades: N, mm y MPa */
'use strict';
const TIPOS_RIG = { sol: 'Soldada', tes: 'Atornillada con chapa de testa' }, PROL_TES = { no: 'Enrasada con la viga', sup: 'Sobresale por arriba', inf: 'Sobresale por abajo', dos: 'Sobresale por los dos lados' };
/* td y tc: diámetro y clase; n1 y n2: filas entre las alas, junto a la de arriba y a la de abajo; tg y ta: grosor y ancho de la chapa; ts y tv: separación horizontal y vertical entre tornillos; px: si sobresale */
const RANGO_TES = { tg: [8, 60], ta: [60, 600], ts: [40, 400], tv: [30, 400] }, ENTERO_TES = { n1: [1, 6], n2: [1, 6] };
const tipoRig = (u, gen, J) => (u && u.ti) || (J && J.emp ? gen.emp : gen.rig) || 'sol';
function validarTesta(u, o) {
  if (TIPOS_RIG[u.ti]) o.ti = u.ti; if (PROL_TES[u.px]) o.px = u.px; if (CLASE_VIG[u.tc]) o.tc = u.tc; if (TOR_VIG[u.td]) o.td = +u.td;
  for (const [k, [a, b]] of Object.entries(ENTERO_TES)) if (Number.isInteger(u[k]) && u[k] >= a && u[k] <= b) o[k] = u[k]; for (const [k, [a, b]] of Object.entries(RANGO_TES)) if (Number.isFinite(u[k]) && u[k] >= a && u[k] <= b) o[k] = u[k];
}

/* ---------- Medidas ---------- */
const CABEZA = { 12: [18, 19.85], 16: [24, 26.17], 20: [30, 32.95], 24: [36, 39.55], 27: [41, 45.2], 30: [46, 50.85] }, _pie = a => a * Math.SQRT2; // ancho de la cabeza hexagonal entre caras y entre vértices (ISO 4014); lado del cordón
/* Tracción de un tornillo, con el punzonamiento de la chapa más fina que aprieta (tabla 3.4) */
const traccionTor = (d, cl, t, fu) => Math.min(0.9 * CLASE_VIG[cl].fub * TOR_VIG[d], 0.6 * Math.PI * (CABEZA[d][0] + CABEZA[d][1]) / 2 * t * fu) / GM2_AC;
/* Chapa de la viga i con lo elegido, o = {d, cl, px, n1, n2, tp}, y lo que fija el usuario, u. cabe: falso si no entran las filas que propone el programa; las que pide el usuario se quedan en las que quepan */
function medidasTesta(J, D, i, o, u = {}) {
  const v = J.vigas[i], q = J.d.q, p = v.d.q, k = v.ca, s = D.v[i], { d, cl, tp } = o, d0 = agujeroVig(d), S = aceroPl(D.ac, tp), tani = k ? k.tani : v.tan, notas = [];
  // separación de un ala a la fila más cercana, para que entre la llave; cierra: lo que el ala inclinada se acerca al tornillo
  const hueco = (a, cierra) => multiplo(_pie(a) + 1.1 * d + Math.max(0, cierra) * 1.5 * d, 5);
  const top = v.sup + v.tan * tp, base = v.inf + tani * tp, T1 = top - v.tf, B1 = base + v.tfi, sube = J.cara(v.s * q.h / 2), baja = J.ini(v.s * q.h / 2), arr = (o.px === 'sup' || o.px === 'dos') && sube === Infinity, aba = (o.px === 'inf' || o.px === 'dos') && baja === -Infinity; // sube y baja: hasta dónde hay ala a la que atornillar
  if (u.px && ((u.px === 'sup' || u.px === 'dos') && !arr)) notas.push(`${J.tapa ? 'En la cabeza del pilar' : `Donde el pilar cambia de ${J.cambia ? 'sección' : 'dirección'}`} la chapa de testa no puede sobresalir por arriba: no hay ala a la que atornillarla.`); if (u.px && ((u.px === 'inf' || u.px === 'dos') && !aba)) notas.push('El pilar empieza en este nudo: la chapa de testa no puede sobresalir por abajo.');
  // alturas en las que no cabe un tornillo: el ala de la viga que queda en medio con cartela y, por dentro del pilar, las chapas de continuidad, la diagonal y las alas de las vigas que llegan al alma
  const m0 = v.inf0 + v.tan * tp, no = k ? [[m0 - hueco(s.aw, -v.tan), m0 + v.tf + hueco(s.aw, v.tan)]] : [], fondo = 1.25 * d, llave = 1.1 * d; for (const n of nivelesUnion(J, D)) { const t = n.s === v.s || !n.tan ? n.t : n.t - n.tan * q.h, l = D.tr / 2 + _pie(D.ar) + llave + Math.abs(n.tan) * fondo; no.push([t - l, t + l]); }
  if (D.dg) { const e = diagonalUnion(J, D.dm), [a, b] = Math.sign(e[0][0]) === v.s ? e : [e[1], e[0]], m = (b[1] - a[1]) / Math.abs(b[0] - a[0]), l = D.dt / 2 * Math.hypot(1, m) + _pie(D.ad) + llave, t = a[1] + m * fondo; no.push([Math.min(a[1], t) - l, Math.max(a[1], t) + l]); }
  J.alma.forEach((x, n) => { if (Math.abs(x.xo) + x.d.q.b / 2 > q.h / 2 - q.tf - fondo) for (const c of [x.sup - x.tf / 2, x.inf + x.tf / 2]) { const l = x.tf / 2 + _pie(D.w[n].af) + llave; no.push([c - l, c + l]); } }); // las alas de una viga perpendicular ancha
  const salta = (t, g) => { for (let n = 0; n <= no.length; n++) { const x = no.find(x => t > x[0] + 1e-6 && t < x[1] - 1e-6); if (!x) break; t = g > 0 ? Math.ceil(x[1]) : Math.floor(x[0]); } return t; }, paso = u.tv || multiplo(3.5 * d, 5), pmin = 2.2 * d0, filas = [];
  const h1 = T1 - hueco(s.af, -v.tan), h2 = B1 + hueco(s.afi, tani), t1 = salta(Math.min(h1, Math.floor(sube - 1.2 * d0)), -1), t2 = salta(Math.max(h2, Math.ceil(baja + 1.2 * d0)), 1); let cabe = true;
  if (arr) filas.push({ t: salta(top + hueco(s.af, v.tan), 1), up: true, ext: true });
  if (t1 - t2 < pmin) { filas.push({ t: (t1 + t2) / 2, up: true, dn: true }); cabe = t1 >= t2 - 1e-6 && (o.n1 === 1 || !!u.n1) && (o.n2 === 1 || !!u.n2); if (t1 < t2 - 1e-6) notas.push(`Entre las alas de ${v.nombre}${no.length ? ' y los refuerzos del pilar' : ''} no queda sitio para apretar un tornillo M${d}${t2 > h2 && baja > base + 2 || t1 < h1 && sube < top - 2 ? ' en el trozo que toca al pilar' : ''}.`); }
  else {
    const U = [t1], A = [t2]; for (let n = 1; n < o.n1; n++) { const t = salta(U[n - 1] - paso, -1); if (t - A[0] < Math.min(paso, 2.5 * d0) - 1e-6) { cabe = !!u.n1; break; } U.push(t); }
    for (let n = 1; n < o.n2; n++) { const t = salta(A[n - 1] + paso, 1); if (U[U.length - 1] - t < Math.min(paso, 2.5 * d0) - 1e-6) { cabe = cabe && !!u.n2; break; } A.push(t); }
    U.forEach(t => filas.push({ t, up: true })); A.reverse().forEach(t => filas.push({ t, dn: true })); if (U[U.length - 1] < A[0]) cabe = false;
  }
  if (aba) filas.push({ t: salta(base - hueco(s.afi, -tani), -1), dn: true, ext: true });
  // milímetros enteros entre filas, siempre alejándose de las alas, y altura de la chapa múltiplo de 5
  const r0 = filas[0].t; for (const f of filas) f.t = r0 - (f.dn && !f.ext && !f.up ? Math.floor(r0 - f.t + 1e-6) : Math.ceil(r0 - f.t - 1e-6));
  const e1 = multiplo(1.5 * d0, 5), sale = a => multiplo(_pie(a) + 4, 5), y1 = r0 + (arr ? e1 : Math.ceil(top + sale(s.af) - r0 - 1e-6)), y0 = y1 - multiplo(y1 - (aba ? filas[filas.length - 1].t - e1 : base - sale(s.afi)), 5), tw = Math.max(p.tw, k ? k.tw : 0);
  const wmin = Math.max(q.tw + 2 * Math.max(q.r, D.wp ? D.wt + 5 : 0) + 1.86 * d, tw + 2 * (_pie(s.aw) + 1.1 * d), 2.4 * d0), w = u.ts || multiplo(wmin, 10), ba = Math.max(p.b, k ? k.b : 0), b = u.ta || multiplo(Math.max(ba, w + 2.4 * d0, Math.min(w + 3 * d0, q.b)), 10);
  const ps = filas.slice(1).map((f, n) => filas[n].t - f.t);
  return { d, d0, cl, tp, S, b, w, wmin, y0, y1, e1, filas, cabe, notas, p: Math.min(...ps, 1e9), ep: (b - w) / 2, ec: ((J.emp ? b : q.b) - w) / 2, T1, B1, m0, ba, px: arr && aba ? 'dos' : arr ? 'sup' : aba ? 'inf' : 'no', n1: filas.filter(f => f.up && !f.ext).length, n2: filas.filter(f => f.dn && !f.ext).length, Ft: J.emp ? traccionTor(d, cl, tp, S.fu) : traccionTor(d, cl, Math.min(tp, q.tf), Math.min(S.fu, J.d.fu)), top, base, pide: [u.n1 || 0, u.n2 || 0], una: filas.some(f => f.up && f.dn), sube, baja, memo: {} };
}
/* Reparto a 45° de la compresión por la chapa: tp por dentro y, por fuera, lo que sobresalga de la soldadura */
const repartoChapa = (P, a, af) => P.tp + Math.max(0, Math.min(P.tp, (a ? P.base - P.y0 : P.y1 - P.top) - _pie(af)));

/* ---------- Casquillos en T ---------- */
/* Resistencia según la tabla 6.2, contando siempre con el efecto palanca, y modo en que falla. El modo 1, por el método 2, que reparte la fuerza del tornillo bajo su cabeza. l1 y l2: longitudes eficaces de los modos 1 y 2; Ft: la de todos sus tornillos; d: su diámetro */
function casquilloT(t, f0, m, e, l1, l2, Ft, d) { const n = Math.min(Math.max(1, e), 1.25 * m), ew = Math.min(CABEZA[d][1] / 4, 0.6 * m * n / (m + n)), F1 = (8 * n - 2 * ew) * l1 * t * t * f0 / 4 / (2 * m * n - ew * (m + n)), F2 = (l2 * t * t * f0 / 2 + n * Ft) / (m + n), F = Math.min(F1, F2, Ft); return { R: F, modo: F === F1 ? 1 : F === F2 ? 2 : 3, l: F === F1 ? l1 : l2 }; }
/* α de la figura 6.11, con las expresiones de SCI P398, apéndice G. La recta de la figura, sin influencia del rigidizador, equivale a 4m + 1,25e */
function alfaTes(m, e, m2) { const k = m + '|' + e + '|' + m2; let a = _alfas.get(k); if (a === undefined) { if (_alfas.size > 2e4) _alfas.clear(); _alfas.set(k, a = _alfaTes(m, e, m2)); } return a; }
const _alfas = new Map(); // los ya calculados
function _alfaTes(m, e, m2) {
  const a1 = m / (m + e), a2 = Math.max(0, m2) / (m + e), base = 2.75 + 1.25 / a1, la = al => { const L = 1.25 / (al - 2.75), M = al * L / 2; return a2 >= M ? L : L + (1 - L) * ((M - a2) / M) ** (0.185 * al ** 1.785); };
  let x = Math.max(4.45, base), y = 8; if (x >= y) return base; if (la(x) <= a1 + 1e-9) return x; if (la(y) >= a1) return y; for (let i = 0; i < 24; i++) { const z = (x + y) / 2; if (la(z) > a1) x = z; else y = z; } return x;
}
/* Lo que pone la fila x en la longitud eficaz de un grupo de la j a la k (tablas 6.4, 6.5 y 6.6). F: filas {t, o, i, e1, e2}: distancia al rigidizador o al ala de la viga, por fuera y por dentro, y al final del ala, igual */
function parteTes(F, x, j, k, m, e) {
  const f = F[x], c = 2 * m + 0.625 * e, al = m2 => alfaTes(m, e, m2) * m;
  if (j === k) { const m2 = Math.min(f.o, f.i), L = m2 < 1e8 ? al(m2) : 2 * c, ex = Math.min(f.e1, f.e2); return { cp: Math.min(2 * Math.PI * m, Math.PI * m + 2 * ex), nc: Math.min(L, L - c + ex) }; }
  if (x > j && x < k) { const s = Math.abs(F[x - 1].t - F[x + 1].t); return { cp: s, nc: s / 2 }; }
  const p = Math.abs(f.t - F[x === j ? x + 1 : x - 1].t), [m2, ex] = x === j ? [f.o, f.e1] : [f.i, f.e2]; return { cp: Math.min(Math.PI * m + p, 2 * ex + p), nc: Math.min((m2 < 1e8 ? al(m2) - c : c) + p / 2, ex + p / 2) };
}
const NOMBRE_TES = { fc: 'el ala del pilar a flexión', wc: 'el alma del pilar a tracción', ep: 'la chapa de testa a flexión', wb: 'el alma de la viga a tracción', bt: 'los tornillos a tracción', tri: 'el reparto triangular, porque una fila más alejada falla por los tornillos' };
/* Resistencia a tracción de cada fila, sola y en grupo con las anteriores (6.2.7.2). a: 0 si la tracción está arriba, 1 si está abajo y 2 si la viga tira de toda la chapa; bt: el β del panel en ese lado.
   Las filas van de la más alejada del centro de compresión a la más cercana; con a = 2, de arriba abajo */
function filasTesta(J, D, i, P, a, bt) {
  bt = Math.ceil(bt * 20 - 1e-6) / 20; const kb = a + '|' + bt; if (P.memo[kb]) return P.memo[kb]; const { L0, C, E, mc, pil, cha, tt } = P.memo[a] || (P.memo[a] = gruposTesta(J, D, i, P, a)), n = L0.length, dos = a === 2, Av = J.d.Avz + (D.wp ? D.bs * J.d.q.tw : 0), f0 = J.d.fy / GM0_AC;
  const menor = (x, y) => y.R < x.R ? y : x, pilar = (j, k) => { const q = pil[j][k]; return q.junto ? q : menor(q, { R: omegaUnion(bt, q.l * tt / Av) * q.l * tt * f0, c: 'wc' }); }, chapa = (j, k) => cha[j][k];
  // cada fila, sola y en todos los grupos seguidos que forma con las que ya tienen su fuerza; si tira de toda la chapa, desde los dos bordes hacia el centro
  const F = L0.map(() => null), L = []; let lim = null;
  for (const j of L0.map((_, k) => !dos ? k : k % 2 ? n - (k + 1) / 2 : k / 2)) {
    const f = L0[j]; let r = menor(pilar(j, j), chapa(j, j));
    for (const [Z, fn] of [[C, pilar], [E, chapa]]) for (let x = j, antes = 0; ;) { let ya = antes; for (let y = j; ;) { if (y > x) r = menor(r, (w => ({ ...w, R: Math.max(0, w.R - ya), grupo: y - x + 1 }))(fn(x, y))); if (++y >= n || F[y] === null || Z[y].corte) break; ya += F[y]; } if (!x || F[x - 1] === null || Z[x].corte) break; antes += F[--x]; }
    if (!dos) { if (lim && r.R > lim.F * f.h / lim.h) r = { R: lim.F * f.h / lim.h, c: 'tri' }; if (!lim && r.R > 1.9 * P.Ft) lim = { F: r.R, h: f.h }; } F[j] = r.R; L[j] = { ...f, F: r.R, c: r.c, modo: r.modo, grupo: r.grupo };
  }
  return P.memo[kb] = { L, mc, S: F.reduce((x, y) => x + y, 0), M: L.reduce((x, f) => x + f.F * f.h, 0) };
}
/* Lo de filasTesta que no depende de β: L0, las filas; C y E, sus apoyos por el lado del pilar y por el de la viga; y la resistencia de cada grupo de la fila j a la k: pil, el ala del pilar, con su longitud l en el alma, y cha, la chapa y el alma de la viga */
function gruposTesta(J, D, i, P, a) {
  const v = J.vigas[i], q = J.d.q, p = v.d.q, f0 = J.d.fy / GM0_AC, fp = P.S.fy / GM0_AC, fb = v.d.fy / GM0_AC, s = D.v[i], dos = a === 2, g = a === 1 ? -1 : 1, tt = almaTraccion(J, D), zc = a ? v.sup - v.tf / 2 : v.inf + v.tfi / 2, Ft2 = 2 * P.Ft, emin = Math.min(P.ec, P.ep), mc = Math.max(5, (P.w - q.tw) / 2 - 0.8 * q.r), fin = J.fin(v.s * q.h / 2), ini = J.ini(v.s * q.h / 2), sol = 0.8 * _pie(D.ar);
  const L = P.filas.filter(f => dos || (a ? f.dn : f.up)).map(f => ({ f, t: f.t, h: dos ? 0 : g * (f.t - zc) })).filter(f => dos || f.h > 1).sort((x, y) => g * (y.t - x.t)), niv = nivelesUnion(J, D).map(n => n.s === v.s || !n.tan ? n.t : n.t - n.tan * q.h), rig = 2 * D.bst + q.tw >= 1.33 * P.w - 0.5 ? niv : []; // las chapas del pilar sujetan su ala si son bastante anchas (SCI P398, paso 1)
  // por el lado del pilar: rigidizadores a cada lado de la fila, distancia al final del pilar, y dónde parten los grupos
  const C = L.map((f, j) => {
    const entre = (x, y) => rig.filter(r => g * (r - x) < 0 && g * (r - y) > 0), cerca = l => l.length ? Math.max(1, Math.min(...l.map(r => Math.abs(r - f.t))) - D.tr / 2 - sol) : 1e9, fu = entre(j ? L[j - 1].t : g * 1e9, f.t), de = entre(f.t, j < L.length - 1 ? L[j + 1].t : -g * 1e9), libre = u => rig.some(r => u * (r - f.t) > 0) ? 1e9 : Math.max(0, u > 0 ? fin - f.t : f.t - ini);
    return { t: f.t, o: cerca(fu), i: cerca(de), e1: libre(g), e2: libre(-g), corte: j > 0 && fu.length > 0, junto: Math.min(...niv.map(r => Math.abs(r - f.t)), 1e9) <= 0.87 * P.w };
  });
  // por el lado de la viga: las filas de fuera van solas; la primera de dentro se apoya también en el ala traccionada, si es bastante ancha; el ala que queda en medio con cartela parte los grupos
  const den = L.filter(f => !f.f.ext), apoyo = (f, k) => 1.33 * P.w <= P.ba + 0.5 ? Math.max(1, (k ? f.t - P.B1 : P.T1 - f.t) - 0.8 * _pie(k ? s.afi : s.af)) : 1e9, E = L.map((f, j) => {
    const bajo = v.ca && f.t < P.m0, w = Math.max(p.tw * !bajo, bajo ? v.ca.tw : 0); return { t: f.t, ext: f.f.ext, o: f === den[0] ? apoyo(f, a === 1) : 1e9, i: dos && f === den[den.length - 1] ? apoyo(f, 1) : 1e9, e1: 1e9, e2: 1e9, tw: w, m: Math.max(5, (P.w - w) / 2 - 0.8 * _pie(s.aw)), corte: j > 0 && (f.f.ext || L[j - 1].f.ext || (v.ca && (L[j - 1].t < P.m0) !== bajo)) };
  });
  const suma = (F, j, k, m, e) => { let cp = 0, nc = 0; for (let x = j; x <= k; x++) { const r = parteTes(F, x, j, k, m, e); cp += r.cp; nc += r.nc; } return [Math.min(cp, nc), nc]; }, menor = (x, y) => y.R < x.R ? y : x;
  const pilar = J.emp ? () => ({ R: 1e18, junto: true }) /* enfrente hay otra chapa igual, que resiste lo mismo */ : (j, k) => { const [l1, l2] = suma(C, j, k, mc, P.ec), T = casquilloT(q.tf, f0, mc, emin, l1, l2, (k - j + 1) * Ft2, P.d); return { R: T.R, c: T.modo === 3 ? 'bt' : 'fc', modo: T.modo, l: T.l, junto: j === k && C[j].junto }; };
  const chapa = (j, k) => {
    if (E[j].ext) { const ab = L[j].t < P.base, mx = Math.max(5, (ab ? P.base - L[j].t : L[j].t - P.top) - 0.8 * _pie(ab ? s.afi : s.af)), ex = P.e1, e = P.ep, cp = Math.min(2 * Math.PI * mx, Math.PI * mx + P.w, Math.PI * mx + 2 * e), nc = Math.min(4 * mx + 1.25 * ex, e + 2 * mx + 0.625 * ex, P.b / 2, P.w / 2 + 2 * mx + 0.625 * ex), T = casquilloT(P.tp, fp, mx, ex, Math.min(cp, nc), nc, Ft2, P.d); E[j].lx = Math.min(cp, nc); E[j].m = mx; return { R: T.R, c: T.modo === 3 ? 'bt' : 'ep', modo: T.modo }; }
    const m = E[j].m, [l1, l2] = suma(E, j, k, m, P.ep), T = casquilloT(P.tp, fp, m, emin, l1, l2, (k - j + 1) * Ft2, P.d); return menor({ R: T.R, c: T.modo === 3 ? 'bt' : 'ep', modo: T.modo }, { R: T.l * E[j].tw * fb, c: 'wb' });
  };
  const n = L.length, tabla = (Z, fn) => L.map((_, j) => { const f = []; for (let k = j; k < n && (k === j || !Z[k].corte); k++) f[k] = fn(j, k); return f; }), pil = tabla(C, pilar), cha = tabla(E, chapa);
  // longitud eficaz para la rigidez: la menor, sola o en el grupo entero
  const corta = (Z, j, m, e) => { let x = j, y = j; while (x > 0 && !Z[x].corte) x--; while (y < Z.length - 1 && !Z[y + 1].corte) y++; const A = parteTes(Z, j, j, j, m, e), B = x < y ? parteTes(Z, j, x, y, m, e) : A; return Math.min(A.cp, A.nc, B.cp, B.nc); };
  L.forEach((f, j) => { f.lc = corta(C, j, mc, P.ec); f.mp = E[j].m; f.lp = E[j].ext ? E[j].lx : corta(E, j, E[j].m, P.ep); });
  return { L0: L, C, E, mc, pil, cha, tt };
}

/* ---------- Reparto de los esfuerzos ---------- */
/* Tracción de cada fila para un momento M respecto al centro de compresión: primero las más alejadas, hasta lo que resisten. Si no basta, todas pasadas en la misma proporción */
function llenaTesta(Q, M) { const eta = Q.M > 0 ? M / Q.M : 9.99; if (eta > 1) return { eta, u: Q.L.map(f => f.F * eta), S: Q.S * eta }; let m = M; const u = Q.L.map(f => { const x = Math.max(0, Math.min(f.F, m / f.h)); m -= x * f.h; return x; }); return { eta, u, S: u.reduce((a, b) => a + b, 0) }; }
/* Fuerza total arriba y abajo (tracción +), aprovechamiento de las filas y lo que lleva cada una: [[fila, fuerza, lo que resiste]]. a: dónde está la tracción, como en filasTesta, o -1 si no la hay */
function repartoTesta(J, D, i, P, f, bt) {
  const v = J.vigas[i], zb = v.inf + v.tfi / 2, zt = v.sup - v.tf / 2, X = [f.M + f.N * (v.te - zb), -f.M + f.N * (zt - v.te)];
  for (const a of f.M >= 0 ? [0, 1] : [1, 0]) { if (X[a] <= 0) continue; const Q = filasTesta(J, D, i, P, a, bt[a]), r = llenaTesta(Q, X[a]), C = r.S - f.N; if (C >= -1) { const T = [r.S, -Math.max(0, C)]; return { T: a ? T.reverse() : T, eta: r.eta, l: Q.L.map((x, n) => [x.f, r.u[n], x]), a, M: X[a], MR: Q.M }; } }
  const T = X.map(x => x / v.z); if (X[0] <= 0 && X[1] <= 0) return { T, eta: 0, l: [], a: -1, M: 0, MR: 0 };
  // tira de los dos lados, sin compresión: entre todas las filas suman el axil y el momento, cargando antes las del lado del que más tira
  const Q = filasTesta(J, D, i, P, 2, Math.max(...bt)), L = Q.L, llena = (e, g) => { let N = f.N, M = 0; const u = L.map(() => 0); for (let k = g > 0 ? 0 : L.length - 1; L[k]; k += g) { u[k] = Math.max(0, Math.min(N, e * L[k].F)); N -= u[k]; M += u[k] * (L[k].t - v.te); } return { u, M }; };
  let e = Q.S > 1 ? f.N / Q.S : 9.99, r = llena(e, 1); const g = f.M >= r.M ? 1 : -1; if (e < 9.98 && Math.abs(f.M - r.M) > 1) { let x = e, y = 10; for (let k = 0; k < 40; k++) { const z = (x + y) / 2; if (g * (llena(z, g).M - f.M) >= 0) y = z; else x = z; } e = y; r = llena(e, g); }
  return { T, eta: e, l: L.map((x, n) => [x.f, r.u[n], x]), a: 2, M: f.N, MR: Q.S, dos: true };
}
/* Cortante: los tornillos que no hacen falta para la tracción, enteros, y 0,4/1,4 de los otros (6.2.2(2)), cada uno con la menor de sus resistencias a cortante y a aplastamiento */
function cortanteTesta(J, P, v, l) {
  const q = J.d.q, F = P.filas, n = F.length, p1 = P.p, fin = Math.min(J.fin(v.s * q.h / 2) - F[0].t, F[n - 1].t - J.ini(v.s * q.h / 2)), e1 = Math.min(P.y1 - F[0].t, F[n - 1].t - P.y0), un = P.un || (P.un = Math.min(fvVig(P.d, P.cl), aplastaVig(P.d, P.tp, P.S.fu, P.cl, e1, p1, P.ep, P.w), J.emp ? 1e18 : aplastaVig(P.d, q.tf, J.d.fu, P.cl, Math.max(0, fin), p1, P.ec, P.w))), tr = new Set(l.filter(x => x[1] > 1).map(x => x[0])).size;
  return { R: Math.max(1, 2 * un * (n - tr + 0.4 / 1.4 * tr)), tr, n, un };
}
/* Tracción que pasa a la pareja de chapas de continuidad del ala a, la mayor de dos reglas (SCI P398, paso 6A): lo que no cabe en el alma del pilar, y lo que llega a la chapa al doblarse el ala entre el alma y ella */
function chapaTraccion(J, D, i, P, rep, a, bt) {
  const v = J.vigas[i], q = J.d.q, ts = a ? v.inf + v.tfi / 2 : v.sup - v.tf / 2, mc = Math.max(5, (P.w - q.tw) / 2 - 0.8 * q.r), R = rep.l.filter(x => x[1] > 1).map(x => ({ t: x[0].t, F: x[1] })).sort((x, y) => y.t - x.t), k = R.findIndex(r => r.t < ts), j = k < 0 ? R.length : k, ar = R[j - 1], ab = R[j], me = 0.866 * P.w; if (!ar && !ab) return 0;
  const lado = (r, o, g) => Math.min(me, o ? Math.abs(o.t - r.t) / 2 : 1e9, Math.max(0, g > 0 ? J.fin(v.s * q.h / 2) - r.t : r.t - J.ini(v.s * q.h / 2))), t1 = ar ? ar.t + lado(ar, R[j - 2], 1) : Math.min(ab.t + lado(ab, null, 1), J.fin(v.s * q.h / 2)), t0 = ab ? ab.t - lado(ab, R[j + 1], -1) : ar.t - lado(ar, null, -1), Lw = Math.max(0, t1 - t0), tt = almaTraccion(J, D), Av = J.d.Avz + (D.wp ? D.bs * q.tw : 0);
  const r1 = [ar, ab].reduce((s, r) => s + (r ? r.F : 0), 0) - omegaUnion(bt, Lw * tt / Av) * Lw * tt * J.d.fy / GM0_AC, r2 = [ar, ab].reduce((s, r) => s + (r ? r.F * mc / (mc + Math.max(1, Math.abs(r.t - ts) - D.tr / 2 - 0.8 * _pie(D.ar))) : 0), 0); return Math.max(0, r1, r2);
}
/* Momento resistente y rigidez inicial (6.2.7 y 6.3.3.1) en el sentido del caso peor. lim: lo que limita la compresión, [[nombre, fuerza]] */
function rigidezTesta(J, D, i, P, f, bt, lim, k1b, k2) {
  const v = J.vigas[i], q = J.d.q, a = f.M >= 0 ? 0 : 1, Q = filasTesta(J, D, i, P, a, bt), br = a ? v.sup - v.tf / 2 - v.te : v.te - v.inf - v.tfi / 2, tope = lim.reduce((x, y) => y[1] < x[1] ? y : x), max = Math.max(0, tope[1] + f.N); let S = 0, M = 0;
  for (const r of Q.L) { const x = Math.min(r.F, max - S); if (x <= 0) break; S += x; M += x * r.h; } const manda = Q.S > max ? tope[0] : Q.L.length ? NOMBRE_TES[Q.L[0].c].replace(/^(el|la|los) /, '') : 'sin filas a tracción';
  const Lb = P.tp + (J.emp ? P.tp : q.tf) + 1.07 * P.d, k10 = 1.6 * TOR_VIG[P.d] / Lb, tt = almaTraccion(J, D), kr = Q.L.map(r => ({ h: r.h, k: 1 / (J.emp ? 2 * r.mp ** 3 / (0.9 * r.lp * P.tp ** 3) + 1 / k10 /* las dos chapas y los tornillos (6.3.3.1(5)) */ : D.bs / (0.7 * r.lc * tt) + Q.mc ** 3 / (0.9 * r.lc * q.tf ** 3) + r.mp ** 3 / (0.9 * r.lp * P.tp ** 3) + 1 / k10) })), s1 = kr.reduce((s, r) => s + r.k * r.h, 0), s2 = kr.reduce((s, r) => s + r.k * r.h * r.h, 0), z = s1 ? s2 / s1 : v.z, keq = s1 ? s1 / z : 0, k1 = k1b / z;
  return { MRd: Math.max(1, max > 0 ? M - f.N * br : tope[1] * v.z + f.N * (v.z - br)), /* con más compresión de la que admite el ala, sin tornillos a tracción */ manda, k: [k1, k2, keq], z, Si: keq ? E_AC * z * z / (1 / k1 + 1 / k2 + 1 / keq) : 1 };
}

/* ---------- Dimensionado ---------- */
/* Comparar soluciones: kilos de acero, contando doble los de las chapas por cortarlas y taladrarlas, y en la misma escala lo que cuesta poner cada tornillo o cada refuerzo */
const COSTE_TOR = { 12: 1.5, 16: 2, 20: 3, 24: 4.5, 27: 6.5, 30: 8 }, ESP_TES = [10, 12, 15, 20, 25, 30, 40], D_TES = [16, 20, 24, 30];
const costeTesta = P => 1.57e-5 * P.b * (P.y1 - P.y0) * P.tp + 2 * P.filas.length * COSTE_TOR[P.d] * (P.cl === '10.9' ? 1.3 : 1);
const costeRefuerzo = (J, D) => (D.rs + D.ri) * (22 + 3.14e-5 * D.bst * D.hw * D.tr) + D.wp * (45 + 1.57e-5 * D.bs * 1.3 * Math.max(...todasUnion(J).map(v => v.z)) * D.wt) + (D.dg ? 55 : 0);
/* Casos que pueden decidir la chapa de la viga i. Sin resultados, la mitad de lo que resiste la viga, para dibujar algo parecido a lo que saldrá */
function casosTesta(J, Fz, i) {
  const v = J.vigas[i], L = Fz.map(c => ({ f: c.v[i], bt: betaUnion(J, c, i), c })); if (!L.length) return [{ f: { N: 0, V: -0.1 * v.d.Avz * v.d.fy, M: (J.emp ? -0.5 : 0.5) /* un empalme suele tener la tracción abajo */ * v.d.Wply * v.d.fy / GM0_AC }, bt: J.vigas.length > 1 ? [0, 0] : [1, 1] }];
  const zb = v.inf + v.tfi / 2, zt = v.sup - v.tf / 2, S = new Set(), a = Math.abs; for (const g of [x => x.f.M + x.f.N * (v.te - zb), x => (x.f.M + x.f.N * (v.te - zb)) * (4 + x.bt[0]), x => -x.f.M + x.f.N * (zt - v.te), x => (-x.f.M + x.f.N * (zt - v.te)) * (4 + x.bt[1]), x => x.f.N, x => a(x.f.V), x => a(x.f.V) + a(x.f.M) / v.z]) S.add(L.reduce((x, y) => g(y) > g(x) ? y : x)); return [...S];
}
/* Lo más que baja la compresión alejando las filas, y si con eso basta para lo que admiten el pilar y la viga, lim = [con la tracción arriba, con la tracción abajo] */
const brazoMax = (J, i, a, u) => { const v = J.vigas[i], x = v.s * J.d.q.h / 2; return v.z + ((a ? J.ini(x) === -Infinity : J.cara(x) === Infinity) && (!u.px || u.px === 'dos' || u.px === (a ? 'inf' : 'sup')) ? 100 : 0); };
const cabeLimite = (J, i, f, lim, u) => { const v = J.vigas[i]; return [f.M + f.N * (v.te - v.inf - v.tfi / 2), -f.M + f.N * (v.sup - v.tf / 2 - v.te)].every((M, a) => M <= 0 || M / brazoMax(J, i, a, u) - f.N <= lim[a]); };
/* La chapa más barata que resiste los casos con unos refuerzos del pilar, o la que menos se pasa. casos: [{f, bt, lim}]. Con un coste máximo, max, null si no hay ninguna más barata */
function buscarTesta(J, D, i, casos, u, max = 1e9) {
  const v = J.vigas[i], zb = v.inf + v.tfi / 2, zt = v.sup - v.tf / 2, cl = u.tc || '8.8', solo = (x, l) => x === undefined ? l : [x], fijo = { up: u.px ? [+(u.px === 'sup' || u.px === 'dos')] : [0, 1], dn: u.px ? [+(u.px === 'inf' || u.px === 'dos')] : [0, 1] }, H = Math.max(1, Math.ceil(v.z / 160)), nm = Math.min(4, 1 + H), G = { k: max, P: null }, X = { e: 1e9, P: null }, px = (x, y) => x && y ? 'dos' : x ? 'sup' : y ? 'inf' : 'no';
  const cu = [0, 1].map(a => casos.map(c => ({ M: a ? -c.f.M + c.f.N * (zt - v.te) : c.f.M + c.f.N * (v.te - zb), bt: c.bt[a], N: c.f.N, C: c.lim ? c.lim[a] : 1e18 })).filter(c => c.M > 1)), nudo = (o, us) => medidasTesta(J, D, i, o, us);
  const cumple = P => { let e = P.cabe ? 0 : 5; for (const c of casos) { const r = repartoTesta(J, D, i, P, c.f, c.bt); e = Math.max(e, r.eta, c.lim && (r.a === 0 || r.a === 1) ? -r.T[1 - r.a] / Math.max(1, c.lim[r.a]) : 0, Math.abs(c.f.V) / cortanteTesta(J, P, v, r.l).R); if (!(e <= 9)) return 99; } return e; };
  const vale = P => P.w >= P.wmin - 0.01 && P.ec >= 1.2 * P.d0 - 0.01 && P.ep >= 1.2 * P.d0 - 0.01, base = { cl, px: 'no', n1: 1, n2: 1 }; let ds = u.td ? [u.td] : D_TES.filter(d => vale(nudo({ ...base, d, tp: 20 }, u)) && !nudo({ ...base, d, tp: 20 }, u).notas.some(t => /queda sitio/.test(t))); if (D.dmax && !u.td) { const m = casos.dos ? Math.min(...D.dmax) : D.dmax[i], l = ds.filter(d => agujeroVig(d) <= m); ds = l.length ? l : ds.slice(0, 1); } if (!ds.length) ds = [12]; // sin debilitar de más el ala del pilar con los agujeros
  const estrecha = !u.px && nudo({ ...base, d: ds[0], tp: 20 }, u); if (estrecha && estrecha.w > estrecha.ba) { fijo.up = [0]; fijo.dn = [0]; } // con los tornillos más separados que el ancho del ala, una fila por fuera de ella no trabaja como en el modelo
  if (J.emp && !D.arr && !u.px) fijo.up = [0]; /* por arriba estorbaría a la cubierta o al forjado: solo si no hay otra */ if (J.cara(v.s * J.d.q.h / 2) < Infinity) fijo.up = [0]; if (J.ini(v.s * J.d.q.h / 2) > -Infinity) fijo.dn = [0];
  /* La mejor chapa de un grosor con tornillos de un diámetro. Cada lado por separado, porque sus filas no dependen de las del otro. Si no bastan ni los tornillos solos, no hace falta mirar más */
  const prueba = (d, tp) => {
    const lado = a => {
      const l = []; for (const x of a ? fijo.dn : fijo.up) for (const n of solo(a ? u.n2 : u.n1, Array.from({ length: a ? Math.min(3, nm) : nm }, (_, k) => k + 1))) l.push([x, n]); l.sort((p, q) => (p[0] + p[1]) - (q[0] + q[1]) || q[0] - p[0]); if (!cu[a].length) return { x: l[0][0], n: l[0][1], e: 0 };
      let m = null; for (const [x, n] of l) {
        const P = nudo({ d, cl, tp, px: a ? px(0, x) : px(x, 0), n1: a ? 1 : n, n2: a ? n : 1 }, { ...u, px: undefined }); if (!P.cabe && l.some(q => q[1] < n)) continue; const tor = 2 * P.Ft * P.filas.reduce((s, f) => s + ((a ? f.dn : f.up) ? Math.max(0, a ? zt - f.t : f.t - zb) : 0), 0);
        const e = Math.max(...cu[a].map(c => { if (tor < c.M) return c.M / Math.max(1, tor); const Q = filasTesta(J, D, i, P, a, c.bt); return Math.max(c.M / Math.max(1, Q.M), c.C < 1e17 ? (llenaTesta(Q, c.M).S - c.N) / Math.max(1, c.C) : 0); })); if (!m || e < m.e - 1e-9) m = { x, n, e }; if (e <= 1.0001) break;
      }
      return m;
    };
    const A = lado(0), B = lado(1); let n1 = A.n, n2 = B.n, P, e;
    for (let k = 0; ; k++) { P = nudo({ d, cl, tp, px: px(A.x, B.x), n1, n2 }, u); e = cumple(P); if (e <= 1.0001 || k > 5 || Math.max(A.e, B.e) > 1.0001 || !P.cabe) break; if (u.n2 === undefined && n2 < 4) n2++; else if (u.n1 === undefined && n1 < 6) n1++; else break; } // más filas si lo que falta es cortante
    return { P, e };
  };
  // el cordón de las alas no puede pasar de 0,7 veces el grosor de la chapa
  const g = D.sa ? 0 : Math.max(D.v[i].af, D.v[i].afi) - 0.05, vale7 = ESP_TES.filter(t => 0.7 * t >= g), esp = u.tg ? [u.tg] : vale7.length ? vale7 : [Math.min(60, multiplo(g / 0.7, 5))], nt = esp.length;
  for (const d of ds) {
    if (costeTesta(nudo({ ...base, d, tp: esp[0] }, u)) >= G.k) continue;
    // más gruesa no es peor: si la mayor no basta, la más fina que casi la iguala; si basta, desde la más fina que cumple, por si otra mayor ahorra filas
    const R = [], da = k => R[k] || (R[k] = prueba(d, esp[k])), fin = da(nt - 1), tope = fin.e <= 1.0001 ? 1.0001 : fin.e * 1.01; let x = 0, y = nt - 1; while (x < y) { const z = (x + y) >> 1; if (da(z).e <= tope) y = z; else x = z + 1; }
    if (fin.e > 1.0001) { const r = da(y); if (r.e < X.e - 1e-6) { X.e = r.e; X.P = r.P; } continue; }
    for (let k = y; k < nt && costeTesta(nudo({ ...base, d, tp: esp[k] }, u)) < G.k; k++) { const r = da(k), c = costeTesta(r.P); if (r.e <= 1.0001 && c < G.k) { G.k = c; G.P = r.P; } }
  }
  if (G.P) return { P: G.P, k: G.k, bien: true }; return max < 1e9 || !X.P ? null : { P: X.P, k: costeTesta(X.P), bien: false };
}
/* Chapas de todas las vigas de un nudo, en D.te: verdadero si bastan, y null si no las hay por menos de max. Dos vigas iguales, una a cada lado, llevan la misma */
function ponerTesta(J, D, casos, u, max) {
  const v = J.vigas, igual = J.emp || v.length > 1 && !D.dg && firmaViga(v[0]) === firmaViga(v[1]) && JSON.stringify([v[0].ca, 0]) === JSON.stringify([v[1].ca, 0]); if (!igual) { const l = []; for (let i = 0; i < v.length; i++) { const x = buscarTesta(J, D, i, casos[i], u, max); if (!x) return null; if (max) max -= x.k; l.push(x); } D.te = l.map(x => x.P); return l.every(x => x.bien); }
  const r = buscarTesta(J, D, 0, Object.assign([...casos[0], ...casos[1]], { dos: true }), u, max && max / 2); if (!r) return null; const { d, cl, tp, px, n1, n2 } = r.P; D.te = [r.P, medidasTesta(J, D, 1, { d, cl, tp, px, n1, n2 }, u)]; return r.bien;
}

/* ---------- Comprobación ---------- */
/* Evalúa la unión con la chapa que propone el programa. Si con ella falla una combinación que no se había tenido en cuenta al elegirla, o el pilar o la viga por la compresión, busca otra que lo evite.
   Para no repasar todas las combinaciones con cada intento, se prueba antes con las que suelen mandar, Fs; las demás, solo si con esas cumple. parte: no ha cumplido, y se ha mirado solo con esas
   previa: chapas ya buscadas con otro grosor de los refuerzos, cuando ninguna cumplía. max: coste máximo; null si no hay chapa por menos. nunca: falla la viga, y ninguna chapa ni refuerzo lo arregla */
function evaluarTesta(J, D, Fz, u, gen, casos, Fs, previa, max) {
  const evalua = () => { if (Fs.length >= Fz.length) return evaluarUnion(J, D, Fz, gen); let e = evaluarUnion(J, D, Fs, gen); if (!e.cumple) return { ...e, parte: true }; e = evaluarUnion(J, D, Fz, gen); if (!e.cumple) for (const n of new Set(e.comp.filter(c => c.eta > 1.0001).map(c => c.comb))) { const c = Fz.find(c => c.nombre === n); if (c && !Fs.includes(c)) Fs.push(c); } return e; };
  // D.dm: signo con el que se pone la diagonal
  D.dm = Fz.reduce((m, c) => c.v.reduce((x, f) => Math.abs(f.M) > Math.abs(x) ? f.M : x, m), 0); if (previa) { D.te = previa.map((P, i) => medidasTesta(J, D, i, P, u)); return evalua(); }
  const cs = casos.map(l => l.map(c => ({ ...c }))); const bien = ponerTesta(J, D, cs, u, max); if (bien === null) return null; let e = evalua();
  for (let k = 0; bien && !e.cumple && k < 6; k++) {
    let mas = false; const cabe = D.te.every((P, i) => {
      if (P.peor && P.peor.eta > 1.0001) { const c = { f: P.peor.f, bt: P.peor.bt }; casos[i].push(c); cs[i].push({ ...c }); mas = true; }
      return [...P.mal].every(([f, { bt, lim }]) => { let c = cs[i].find(c => c.f === f); if (!c) cs[i].push(c = { f, bt }); const l = c.lim || [1e18, 1e18]; c.lim = l.map((x, a) => Math.min(x, lim[a])); if (c.lim.some((x, a) => x < l[a] - 1)) mas = true; return cabeLimite(J, i, f, c.lim, u); });
    });
    if (!mas || !cabe) break; const te = D.te; if (!ponerTesta(J, D, cs, u, max)) { D.te = te; break; } const r = evalua(), peor = q => Math.max(...q.comp.filter(c => !c.req || c.eta > 1.0001).map(c => c.eta)); if (!r.cumple && peor(r) > peor(e) + 0.02) { D.te = te; break; } e = r;
  }
  const viga = e.comp.find(c => c.id === 'viga'); return { ...e, bien, nunca: !!viga && viga.eta > 1.0001 && Fz.some(c => c.v.some((f, i) => !cabeLimite(J, i, f, [e.Rfb[i][1], e.Rfb[i][0]], u))) };
}
/* Tracción que recibe la soldadura del ala a: la de las tres filas más cercanas a ella, o dos si la chapa no sobresale (SCI P398, paso 7). Y la mayor por milímetro que recibe el alma de la viga de una fila */
const cercaTesta = (v, rep, a) => { const t = a ? v.inf : v.sup, l = rep.l.filter(x => a ? x[0].dn : x[0].up).sort((x, y) => Math.abs(x[0].t - t) - Math.abs(y[0].t - t)); return l.slice(0, l.some(x => x[0].ext) ? 3 : 2).reduce((s, x) => s + x[1], 0); }, almaTesta = rep => Math.max(0, ...rep.l.filter(x => !x[0].ext).map(x => x[1] / x[2].lp));
/* Lo que añade la chapa de testa de la viga i en una combinación */
function comprobarTesta(J, D, i, P, rep, f, c, bt, pon, zonas) {
  const v = J.vigas[i], n = v.nombre, kN = x => _fx(x / 1e3, 0), V = Math.abs(f.V), Q = cortanteTesta(J, P, v, rep.l), T = rep.l.filter(x => x[1] > 1), peor = Math.max(rep.eta, V / Q.R); if (!P.peor || peor > P.peor.eta) P.peor = { eta: peor, f, bt }; T.forEach(x => P.act.set(x[0], Math.max(P.act.get(x[0]) || 0, x[1])));
  if (rep.a >= 0) {
    const pesa = x => rep.dos ? x[1] / Math.max(1, x[2].F) : x[1] * x[2].h, c1 = T.reduce((x, y) => !x || pesa(y) > pesa(x) ? y : x, null), que = c1 ? NOMBRE_TES[c1[2].c] : ''; pon('tfil', 'Tornillos', 'Filas de tornillos a tracción', 'EN 1993-1-8 6.2.7.2', rep.eta, () => rep.dos ? `la viga tira de toda la unión: ${_ekN(f.N)} entre ${T.length} filas (${n})` : `${_ekNm(rep.M)} ≤ ${_ekNm(rep.MR)} respecto al ala comprimida: ${T.length === 1 ? 'una fila' : T.length + ' filas'} de 2 M${P.d} ${P.cl}, con ${T.map(x => kN(x[1])).join(', ').replace(/, ([^,]*)$/, ' y $1')} kN (límite: ${que}; ${n})`, c.nombre, 'tes' + i);
    const zo = c1 && { fc: 'ala-', wc: 'alma-' }[c1[2].c]; if (zo) { const k = zo + (c1[0].t < v.te ? 'inf' : 'sup') + i; zonas[k] = Math.max(zonas[k] || 0, Math.min(9.99, rep.eta)); }
  }
  pon('tcor', 'Tornillos', 'Tornillos a cortante y a aplastamiento', 'EN 1993-1-8 6.2.2(2)', V / Q.R, () => `${_ekN(V)} ≤ ${_ekN(Q.R)}: ${Q.n === Q.tr ? `los ${2 * Q.n} tornillos van también a tracción y cuentan al 29 %` : `${2 * (Q.n - Q.tr)} tornillos enteros${Q.tr ? ` y ${2 * Q.tr}, que también van a tracción, al 29 %` : ''}`}, a ${_fx(Q.un / 1e3, 1)} kN cada uno (${n})`, c.nombre, 'tes' + i);
}
/* Medidas y avisos, que no dependen de la combinación */
function geometriaTesta(J, D, i, P, pon, avisos) {
  const v = J.vigas[i], n = v.nombre, d0 = P.d0, F = P.filas, pide = x => x[1] > 0 ? x[2] / x[1] : 99, l = [['al borde de la chapa', P.ep, 1.2 * d0], ['al extremo del pilar', Math.min(P.sube - F[0].t, F[F.length - 1].t - P.baja), 1.2 * d0], ...(J.emp ? [] : [['al borde del ala del pilar', P.ec, 1.2 * d0]]), ['entre filas', P.p, 2.2 * d0], ['entre los dos de una fila', P.w, P.wmin]].filter(x => x[1] < 1e8).reduce((a, b) => pide(b) > pide(a) ? b : a);
  pon('tgeo', 'Tornillos', 'Distancias de los tornillos', 'EN 1993-1-8 tabla 3.3', Math.min(9, pide(l)), () => `${l[0]}: ${_fx(l[1], 0)} mm ≥ ${_fx(l[2], 0)} mm${l[0].startsWith('entre los') ? ', para que quepan la arandela y la llave' : ''} (${n})`, '');
  if (P.b < P.ba - 0.5) pon('tgeo', 'Tornillos', 'Distancias de los tornillos', 'EN 1993-1-8 tabla 3.3', P.ba / P.b, () => `la chapa, de ${_fx(P.b, 0)} mm, es más estrecha que el ala de la viga, de ${_fx(P.ba, 0)} mm, y no se puede soldar entera (${n})`, '');
  if (!P.cabe) pon('tgeo', 'Tornillos', 'Distancias de los tornillos', 'EN 1993-1-8 tabla 3.3', 9, () => `las filas no caben entre las alas y los refuerzos (${n})`, ''); P.notas.forEach(t => avisos.add(t)); if (P.pide[0] > P.n1 || P.pide[1] > P.n2) avisos.add(`En la chapa de ${n} no caben todas las filas que has puesto: ${P.una ? 'solo cabe una, en medio' : `se quedan en ${P.n1} arriba y ${P.n2} abajo`}.`); if (J.bies) { const h = J.bies(v, [P.y0, P.y1]); if (Math.abs(h.bies) > 3 && Math.abs(v.bies || 0) <= 3) avisos.add(avisoBies(J.nombre, { ...v, ...h }, 'cortar la chapa de testa')); } if (P.w > P.ba && P.filas.some(f => f.ext)) avisos.add(`Los tornillos de ${n} van más separados que el ancho de su ala: las filas de fuera trabajan peor de lo que supone el cálculo.`);
  const al = [...new Set(J.ver.filter(x => x.al).map(x => x.nombre))]; if (al.length) avisos.add(`Con ${al.join(' y ')} en el alma del pilar, comprueba que queda sitio para apretar los tornillos por dentro.`);
}

/* ---------- En el espacio ---------- */
/* Chapa y tornillos de las vigas de un nudo: prismas {B, h, tipo, i}, en metros */
function solidosTesta(r) {
  const { J, D } = r, q = J.d.q, L = [], P3 = (x, t, y) => V.add(J.O, V.add(V.add(V.mul(J.zc, x / 1000), V.mul(J.up, t / 1000)), V.mul(J.yc, y / 1000))); if (!D.te) return L;
  D.te.forEach((P, i) => { /* en un empalme, cada tornillo atraviesa las dos chapas: se dibuja una vez */
    const v = J.vigas[i], s = v.s, x0 = q.h / 2, caja = (a, b, y0, y1, t0, t1, tipo) => L.push({ B: [P3(s * a, t0, y0), P3(s * a, t0, y1), P3(s * a, t1, y1), P3(s * a, t1, y0)], h: V.mul(J.zc, s * (b - a) / 1000), tipo, i }); caja(x0, x0 + P.tp, v.xo - P.b / 2, v.xo + P.b / 2, P.y0, P.y1, 'testa');
    const hex = (y, t, a, b, R, m, tipo) => L.push({ B: Array.from({ length: m }, (_, k) => { const w = 2 * Math.PI * k / m; return P3(s * a, t + R * Math.sin(w), y + R * Math.cos(w)); }), h: V.mul(J.zc, s * (b - a) / 1000), tipo, i });
    if (!J.emp || !i) for (const f of P.filas) for (const g of [-1, 1]) { const y = v.xo + g * P.w / 2, a = x0 - (J.emp ? P.tp : q.tf), b = x0 + P.tp; hex(y, f.t, b, b + 0.65 * P.d, 0.87 * P.d, 6, 'tornillo'); hex(y, f.t, a - 0.85 * P.d, a, 0.87 * P.d, 6, 'tornillo'); hex(y, f.t, a - 1.2 * P.d, a - 0.85 * P.d, P.d / 2, 8, 'tornillo'); }
  });
  return L;
}
const textoTesta = P => `${_fx(P.y1 - P.y0, 0)} × ${_fx(P.b, 0)} × ${_fx(P.tp, P.tp % 1 ? 1 : 0)}`, tornillosTesta = P => `${2 * P.filas.length} M${P.d} ${P.cl}`;
