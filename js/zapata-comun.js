/* Zapatas que se pisan: pasan a ser una sola, la zapata común.
   · 'r', un rectángulo que cubre todos sus pilares y muros. Se calcula entera: suelo con la resultante de todo, flexión en las dos direcciones con el diagrama de momentos (también arriba, entre pilares), cortante y punzonamiento de cada pilar.
   · 'u', cada una con su forma y unidas donde se cruzan: muros en L, en T o en cajón, o un pilar al costado de un muro. Cada zapata cumple por separado con lo suyo y, además, el conjunto se comprueba como un solo cuerpo rígido, sin contar dos veces el suelo en que se pisan.
   · 's', separadas porque lo pide el usuario: si se pisan, no cumplen.
   Si nadie elige, va el rectángulo cuando todas son paralelas y apenas añade hormigón. En las comunes de rectángulo no hay vigas centradoras: la excentricidad la toma el suelo */
'use strict';
const FORMAS_COM = { auto: 'La elige el programa', r: 'Un solo rectángulo', u: 'Cada una la suya, unidas', s: 'Separadas' }, COM_SOBRA = 1.35; // COM_SOBRA: superficie del rectángulo frente a la de las zapatas, como mucho, para proponerlo
const claveComun = ids => [...ids].sort((a, b) => a - b).join('-');
/* {clave: {f, v: [−x, +x, −y, +y] vuelos fijados en m o null, h}} */
function validarComunes(c) {
  const R = {}; if (c && typeof c === 'object') for (const [k, q] of Object.entries(c)) {
    if (!/^\d+(-\d+)+$/.test(k) || !q || typeof q !== 'object') continue; const f = ['r', 'u', 's'].includes(q.f) ? q.f : 'auto', v = Array.isArray(q.v) && q.v.length === 4 && q.v.every(x => Number.isFinite(x) && x >= 0 && x <= 20) ? [...q.v] : null, h = Number.isFinite(q.h) && q.h > 0 ? q.h : 0; if (f !== 'auto' || v || h) R[k] = { f, v, h };
  } return R;
}

/* ---------- Superficies: polígonos convexos en planta ---------- */
const areaPol = P => { let s = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; }); return s / 2; };
/* Parte de P donde a·x + b·y + c ≥ 0 */
function cortarPol(P, a, b, c) {
  const R = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], f = a * p[0] + b * p[1] + c, g = a * q[0] + b * q[1] + c; if (f >= 0) R.push(p); if ((f > 0 && g < 0) || (f < 0 && g > 0)) { const t = f / (f - g); R.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); return R.length > 2 && Math.abs(areaPol(R)) > 1e-10 ? R : null;
}
/* Trozos de P que no están en Q, los dos convexos y en sentido antihorario */
function restarPol(P, Q) {
  const R = []; let d = P; for (let i = 0; i < Q.length && d; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], a = p[1] - q[1], b = q[0] - p[0], c = -(a * p[0] + b * p[1]), f = cortarPol(d, -a, -b, -c); if (f) R.push(f); d = cortarPol(d, a, b, c); } return d ? R : [P];
}
/* La unión de varios, en trozos que no se pisan */
const unirPols = L => L.reduce((R, P, i) => { let l = [P]; for (let k = 0; k < i; k++) l = l.flatMap(p => restarPol(p, L[k])); return [...R, ...l]; }, []);
/* Integrales sobre un polígono: [1, x, y, x², xy, y²] */
function momentosPol(P) {
  const s = [0, 0, 0, 0, 0, 0], [a] = P; for (let i = 1; i + 1 < P.length; i++) {
    const b = P[i], c = P[i + 1], A = ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2, x = [a[0], b[0], c[0]], y = [a[1], b[1], c[1]], sx = x[0] + x[1] + x[2], sy = y[0] + y[1] + y[2], p = (u, v, su, sv) => A / 12 * (su * sv + u[0] * v[0] + u[1] * v[1] + u[2] * v[2]);
    s[0] += A; s[1] += A * sx / 3; s[2] += A * sy / 3; s[3] += p(x, x, sx, sx); s[4] += p(x, y, sx, sy); s[5] += p(y, y, sy, sy);
  } return s;
}
/* Presión plana p = α + βx + γy, sin tracciones, bajo una superficie cualquiera: equilibra la fuerza R aplicada en (x, y). Devuelve la función p(x, y), o null si la resultante cae fuera.
   Se resuelve con Newton, llevando la fuerza poco a poco desde el centro hasta su sitio: así cada paso parte de una solución cercana */
function presionPlana(S, R, x, y) {
  if (!(R > 0)) return null; const suma = L => L.reduce((t, P) => momentosPol(P).map((v, i) => t[i] + v), [0, 0, 0, 0, 0, 0]), T = suma(S), O = [T[1] / T[0], T[2] / T[0]], k = Math.sqrt(T[0]), L = S.map(P => P.map(p => [(p[0] - O[0]) / k, (p[1] - O[1]) / k])), X = (x - O[0]) / k, Y = (y - O[1]) / k; // medidas relativas al centro y a la raíz de la superficie
  const resto = (q, b) => { const t = suma(L.map(P => cortarPol(P, q[1], q[2], q[0])).filter(Boolean)), A = [[t[0], t[1], t[2]], [t[1], t[3], t[4]], [t[2], t[4], t[5]]]; return { A, r: A.map((f, j) => b[j] - f[0] * q[0] - f[1] * q[1] - f[2] * q[2]) }; }, tam = r => Math.hypot(...r);
  const busca = (q, b) => { let s = resto(q, b); for (let i = 0; i < 40; i++) { if (tam(s.r) < 1e-11) return q; const d = resolverLineal(s.A, s.r); if (!d) return null; let t = 1, n = null; for (; t > 1e-3; t /= 2) { const q2 = q.map((v, j) => v + t * d[j]), s2 = resto(q2, b); if (tam(s2.r) < tam(s.r) * (1 - t / 4)) { n = [q2, s2]; break; } } if (!n) return tam(s.r) < 1e-8 ? q : null; [q, s] = n; } return null; };
  let q = [1, 0, 0], f = 0, paso = 1; while (f < 1) { const g = Math.min(1, f + paso), n = busca(q, [1, g * X, g * Y]); if (n) { q = n; f = g; paso *= 1.5; } else { paso /= 2; if (paso < 1e-4) return null; } } // la zona apretada se cierra sobre un borde: la resultante está fuera
  const c = R / (k * k); return (u, v) => c * (q[0] + q[1] * (u - O[0]) / k + q[2] * (v - O[1]) / k);
}
const rectPol = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const plantaPol = w => { const P = esquinasPan(w).map(p => [p[0], p[1]]); return areaPol(P) < 0 ? P.reverse() : P; };

/* ---------- Agrupar ---------- */
/* Clave con que el usuario ha dejado separadas todas estas zapatas, o '' */
const separadasPor = (C, g) => (Object.entries(C.com).find(([k, o]) => o.f === 's' && (s => g.every(i => s.has(i)))(new Set(k.split('-').map(Number)))) || [''])[0];
const mismaCota = (m, a, b) => Math.abs(m.nudo(a.id).z - m.nudo(b.id).z) < 0.01;
/* Sustituye las zapatas que se pisan por la común de su grupo. D: Map(id → lo que hizo falta para calcular cada una). Devuelve las comunes; quita de «vigas» las centradoras que sobran */
function unirZapatas(m, zapatas, D, q) {
  const Z = zapatas.filter(z => z.a), pl = new Map(Z.map(z => [z.id, [{ ...plantaZapata(m, z), h: z.h }]])), de = new Map(Z.map(z => [z.id, z])), K = new Map(); let G = Z.map(z => [z.id]);
  const choca = (A, B) => A.some(a => B.some(b => Math.min(a.c[2], b.c[2]) - Math.max(a.c[2] - a.h, b.c[2] - b.h) > 0.005 && tocanPlanta(a, b, -0.005))), forma = g => g.length > 1 && K.has(claveComun(g)) ? K.get(claveComun(g)).pl : g.flatMap(i => pl.get(i));
  for (let vuelta = 0; vuelta < 10; vuelta++) {
    let hubo = false; for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) { const g = [...G[i], ...G[j]]; if (separadasPor(q.C, g) || !mismaCota(m, de.get(G[i][0]), de.get(G[j][0])) || !choca(forma(G[i]), forma(G[j]))) continue; G[i] = g; G.splice(j, 1); hubo = true; j = i; }
    if (!hubo) break; for (const g of G) if (g.length > 1 && !K.has(claveComun(g))) K.set(claveComun(g), zapataComun(m, g.map(i => ({ z: de.get(i), d: D.get(i), n: m.nudo(i) })), q));
  }
  const R = G.filter(g => g.length > 1).map(g => K.get(claveComun(g)));
  for (const k of R) for (const r of k.miembros) { Object.assign(de.get(r.id), r, { com: k }); if (k.f === 'r') for (let i = q.vigas.length - 1; i >= 0; i--) if (q.vigas[i].desde === r.id) q.vigas.splice(i, 1); }
  // las que se siguen pisando: separadas a propósito o a distinta cota
  for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) for (const a of G[i]) for (const b of G[j]) {
    const A = de.get(a), B = de.get(b); if (!choca([{ ...plantaZapata(m, A), h: A.h }], [{ ...plantaZapata(m, B), h: B.h }])) continue; const mal = mismaCota(m, A, B) ? ' y están puestas como separadas. Cambia sus medidas o déjalas unidas' : ' y están a distinta cota. Ponlas a la misma, para que puedan ser una sola, o sepáralas';
    for (const [p, o] of [[A, B], [B, A]]) { p.comp = [...p.comp, [`Se pisa con la zapata de N${o.id}${mal}`, false]]; p.cumple = false; if (mismaCota(m, A, B)) p.claveSep = separadasPor(q.C, [A.id, B.id]) || claveComun([...G[i], ...G[j]]); }
  }
  return R;
}

/* ---------- Dimensionado ---------- */
/* L: [{z: zapata ya calculada por separado, d: sus datos, n: nudo}]. Devuelve la común, con «miembros»: lo que cambia en cada zapata */
function zapataComun(m, L, q) {
  const C = q.C, clave = claveComun(L.map(l => l.z.id)), op = C.com[clave] || { f: 'auto', v: null, h: 0 }, giro = l => l.d.pil.giro || 0, par = L.every(l => Math.abs(giro(l) - giro(L[0])) < 1e-6);
  const g = par ? giro(L[0]) : giro(L.reduce((a, b) => b.z.a * b.z.b > a.z.a * a.z.b ? b : a)), O = L[0].n, loc = p => girarXY([p[0] - O.x, p[1] - O.y], -g), caja = P => [Math.min(...P.map(p => p[0])), Math.max(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[1]))];
  const M = L.map(l => { const p = l.d.pil, e = girarXY([p.px, p.py], giro(l)), w = { c: [l.n.x + e[0], l.n.y + e[1], 0], u: [Math.cos(giro(l)), Math.sin(giro(l)), 0], v: [-Math.sin(giro(l)), Math.cos(giro(l)), 0], hl: p.c1 / 2, he: p.c2 / 2, z0: 0 }; return { ...l, id: l.z.id, pil: p, p: loc([l.n.x, l.n.y]), fp: caja(plantaPol(w).map(loc)), rz: caja(plantaPol(plantaZapata(m, l.z)).map(loc)) }; });
  const S = unirPols(L.map(l => plantaPol(plantaZapata(m, l.z)))).reduce((s, P) => s + areaPol(P), 0), E = caja(M.flatMap(k => [[k.rz[0], k.rz[2]], [k.rz[1], k.rz[3]]])), f = op.f === 'r' || op.f === 'u' ? op.f : par && (L.some(l => l.z.T.sinEq) || (E[1] - E[0]) * (E[3] - E[2]) <= COM_SOBRA * S) ? 'r' : 'u';
  const k = { clave, ids: M.map(l => l.id), f, op, g, avisos: M.filter(l => l.pil.supuesto).map(l => `No hay pilar vertical que arranque de N${l.id}: se supone 30 × 30 cm.`) };
  for (const l of L) if (f === 'r' && l.z.T.sinEq) k.avisos.push(`Con sus medidas, la centradora de N${l.id ?? l.z.id} no la equilibra. Unida a la de al lado en un rectángulo no la necesita.`);
  if (f === 'r') return comunRect(m, M, k, { ...q, O, g, par, E }); const u = comunUnida(m, M, { ...k }, q); if (u.cumple || op.f === 'u' || !par) return u;
  const r = comunRect(m, M, { ...k, f: 'r' }, { ...q, O, g, par, E }); return r.cumple ? r : u; // unidas no hay manera: el rectángulo, si así cumple
}
const nomComun = ids => ids.map(i => 'N' + i).join(' + ');

/* Un solo rectángulo */
function comunRect(m, M, k, { ELS, ELU, C, O, g, E, anade = () => 0 }) {
  const red = v => Math.round(v * 1e4) / 1e4, B = [Math.min(...M.map(l => l.fp[0])), Math.max(...M.map(l => l.fp[1])), Math.min(...M.map(l => l.fp[2])), Math.max(...M.map(l => l.fp[3]))], par = M.every(l => Math.abs((l.pil.giro || 0) - g) < 1e-6);
  const tope = [0, 1, 2, 3].map(i => par && M.some(l => { const s = i < 2 ? l.d.z.sx : l.d.z.sy; return s === (i % 2 ? 1 : -1); })), fijo = !!k.op.v, v = fijo ? [...k.op.v] : [B[0] - E[0], E[1] - B[1], B[2] - E[2], E[3] - B[3]].map((x, i) => tope[i] ? 0 : Math.ceil(Math.max(0, x) * 20 - 1e-6) / 20), rec = v => [B[0] - v[0], B[1] + v[1], B[2] - v[2], B[3] + v[3]];
  const lim = C.terr === 2 ? C.sadm : 1.25 * C.sadm, cas = l => [1, 0].flatMap(s => s && !l.some(c => M.some(q => anade(q.id, c, k.ids))) ? [] : l.map(c => ({ nombre: c.nombre, r: M.map(q => { const r = c.reac.get(q.id); return [...girarXY(r.slice(0, 2), -g), r[2] + (s && anade(q.id, c, k.ids)), ...girarXY(r.slice(3, 5), -g), r[5]]; }) }))), /* con lo que añaden las centradoras de otras zapatas y sin ello */ els = cas(ELS), elu = cas(ELU);
  /* resultante de todo en la base, respecto al centro del rectángulo */
  const suma = (c, h, x, y) => { let N = 0, mx = 0, my = 0; const l = c.r.map((r, i) => { const b = cargaBase(r, h); N += b.N; mx += b.Mb[0] + (y - M[i].p[1]) * b.N; my += b.Mb[1] - (x - M[i].p[0]) * b.N; return b; }); return { N, mx, my, l }; };
  const suelo = (v, h) => { const [x0, x1, y0, y1] = rec(v), a = x1 - x0, b = y1 - y0, W = C.gh * a * b * h; let g = null; for (const c of els) { const s = suma(c, h, (x0 + x1) / 2, (y0 + y1) / 2), R = s.N + W, ex = s.my / R, ey = -s.mx / R, p = presiones(R, ex, ey, a, b), u = Math.max(p.med / C.sadm, p.max / lim, C.terr === 2 ? p.k : 0); if (!g || u > g.u) g = { u, ...p, R, ex, ey, nombre: c.nombre }; } for (const c of elu) { const s = suma(c, h, (x0 + x1) / 2, (y0 + y1) / 2), R = s.N + W, u = R > 0 ? Math.max(Math.abs(s.my) / R / (0.49 * a), Math.abs(s.mx) / R / (0.49 * b)) : Infinity; g.vu = Math.max(g.vu || 0, u); } g.u = Math.max(g.u, g.vu); return g; };
  const hs = M.map(l => l.z.h), hfijo = k.op.h > 0 || M.some(l => l.d.z.h > 0); let hx = Math.max(...hs), h = 0, T = null, e = null; const canto = v => k.op.h > 0 ? k.op.h : hfijo ? hx : Math.max(hx, Math.ceil(Math.max(...v) / 2 * 20 - 1e-9) / 20);
  h = canto(v); T = suelo(v, h);
  for (let vuelta = 0; vuelta < 8; vuelta++) {
    for (let it = 0; !fijo && it < 400 && T.u > 1.0001; it++) { // se alarga por donde más alivia el suelo con menos hormigón
      const [x0, x1, y0, y1] = rec(v), A = (x1 - x0) * (y1 - y0); let mejor = null; for (const l of [[0, 1], [2, 3], [0], [1], [2], [3], [0, 1, 2, 3]].map(l => l.filter(i => !tope[i]))) { if (!l.length) continue; const w = v.map((x, i) => l.includes(i) ? red(x + 0.05) : x), t = suelo(w, canto(w)), [a0, a1, b0, b1] = rec(w), u = Math.min(T.u, 1e6), r = (u - Math.min(t.u, 1e6)) / ((a1 - a0) * (b1 - b0) - A); if (r > 1e-9 && (!mejor || r > mejor.r * (l.length === 1 ? 1.2 : 1 + 1e-6))) mejor = { r, w, t }; } // por un solo lado, únicamente si compensa claramente
      if (!mejor && !Number.isFinite(T.u)) { const w = v.map((x, i) => tope[i] ? x : red(x + 0.05)); mejor = { w, t: suelo(w, canto(w)) }; if (it > 160) break; } if (!mejor) break; mejor.w.forEach((x, i) => { v[i] = x; }); h = canto(v); T = suelo(v, h);
    }
    const h0 = h; e = estructuraComun(M, rec(v), h, elu, suma, C); for (let i = 0; i < 40 && !e.ok && e.canto && !hfijo && h < 2; i++) { h = Math.round((h + 0.05) * 100) / 100; e = estructuraComun(M, rec(v), h, elu, suma, C); } if (!e.ok && h !== h0) { h = h0; e = estructuraComun(M, rec(v), h, elu, suma, C); }
    T = suelo(v, h); if (fijo || T.u <= 1.0001 || h === h0) break; hx = h;
  }
  const [x0, x1, y0, y1] = rec(v), a = red(x1 - x0), b = red(y1 - y0), ctr = [(x0 + x1) / 2, (y0 + y1) / 2], G = girarXY(ctr, g), n = v => _fx(v, 0);
  const comp = [[`Zapata común de ${nomComun(k.ids)}: tensión media ${n(T.med)} ≤ σadm ${n(C.sadm)} kN/m² (${T.nombre})`, T.med <= C.sadm * 1.0001], [`Tensión máxima ${Number.isFinite(T.max) ? n(T.max) : '∞ (la resultante sale de la zapata)'} ≤ ${C.terr === 2 ? 'σadm' : '1,25·σadm'} ${n(lim)} kN/m²${T.triangular ? ' (reparto triangular)' : ''}`, T.max <= lim * 1.0001], ...(C.terr === 2 ? [['Sin despegue: resultante en el núcleo central', T.k <= 1.0001]] : []), ['En ELU la resultante cae dentro de la base, con el peso de la zapata', T.vu <= 1.0001], ...e.comp]; const esqs = rectPol(x0, x1, y0, y1).map(p => girarXY(p, g)); // hasta dónde se mete en la medianería de cada una (con piezas paralelas no pasa nunca)
  for (const l of M) for (const [s, i] of [[l.d.z.sx, 0], [l.d.z.sy, 1]]) if (s) { const gl = l.pil.giro || 0, c = girarXY(l.p, g), u = girarXY(i ? [0, s] : [s, 0], gl), cara = c[0] * u[0] + c[1] * u[1] + s * (i ? l.pil.py : l.pil.px) + (i ? l.pil.c2 : l.pil.c1) / 2, sale = Math.max(...esqs.map(p => p[0] * u[0] + p[1] * u[1])) - cara; if (sale > 0.005) comp.push([`El rectángulo se mete ${_fx(sale, 2)} m en la medianería de N${l.id}: elige «Cada una la suya, unidas»`, false]); }
  Object.assign(k, { a, b, h, vuelos: [...v], tope, fija: fijo || k.op.h > 0, T, comp, cumple: comp.every(c => c[1]), vol: a * b * h, armX: e.armX, armY: e.armY, supX: e.supX, supY: e.supY, pl: [{ c: [O.x + G[0], O.y + G[1], O.z], u: [Math.cos(g), Math.sin(g), 0], v: [-Math.sin(g), Math.cos(g), 0], hl: a / 2, he: b / 2, h }] });
  k.miembros = M.map(l => { const c = [ctr[0] - l.p[0], ctr[1] - l.p[1]]; return { id: l.id, a, b, h, c, giro: g, T, E: e, comp, avisos: k.avisos, vol: k.vol / M.length, vuelos: [l.fp[0] - x0, x1 - l.fp[1], l.fp[2] - y0, y1 - l.fp[3]], fija: k.fija, vigas: [], cumple: k.cumple, error: false }; }); return k;
}

/* Armado y comprobaciones en ELU de un rectángulo [x0, x1, y0, y1] con varios pilares y muros */
function estructuraComun(M, Q, h, elu, suma, C) {
  const { fck, fyk, rec } = C, comp = [], a = Q[1] - Q[0], b = Q[3] - Q[2], cx = (Q[0] + Q[1]) / 2, cy = (Q[2] + Q[3]) / 2, W = C.gh * a * b * h, casos = elu.map(c => { const s = suma(c, h, cx, cy), R = s.N + W; return { c, ...s, pl: planoSuelo(R, s.my / R, -s.mx / R, a, b) }; }); // el peso de la zapata cuenta para sujetar el conjunto y se descuenta de lo que la flecta
  if (casos.some(s => s.N + W <= 0 || Math.abs(s.my) / (s.N + W) >= a / 2 || Math.abs(s.mx) / (s.N + W) >= b / 2)) return { ok: false, canto: false, comp: [], armX: null, armY: null };
  /* lo que hay a cada lado de un pilar: hasta el borde o, si hay otro enfrente, hasta la mitad del hueco */
  const lados = M.map((l, i) => [0, 1, 2, 3].map(s => { const e = s < 2 ? 0 : 2, o = 2 - e, mas = s % 2; let d = mas ? Q[e + 1] - l.fp[e + 1] : l.fp[e] - Q[e]; M.forEach((k, j) => { if (j === i || Math.min(k.fp[o + 1], l.fp[o + 1]) - Math.max(k.fp[o], l.fp[o]) < -0.01) return; const w = mas ? k.fp[e] - l.fp[e + 1] : l.fp[e] - k.fp[e + 1]; if (w > -1e-6) d = Math.min(d, Math.max(0, w) / 2); }); return Math.max(0, d); }));
  /* dir 0: flexión a lo largo de X (armadura paralela a X); 1: de Y */
  const analiza = (dir, d) => {
    const e = dir * 2, L0 = Q[e], L1 = Q[e + 1], L = L1 - L0, sc = (L0 + L1) / 2, ancho = dir ? a : b, F = M.map(l => ({ f0: l.fp[e], f1: l.fp[e + 1], x: l.p[dir], muro: l.pil.pant && l.fp[e + 1] - l.fp[e] > l.fp[3 - e] - l.fp[2 - e], c: l.pil.pant ? Math.min(l.pil.c1, l.pil.c2) : l.fp[e + 1] - l.fp[e] }));
    const ds = x => Math.min(...F.map((f, i) => f.muro && !solo[i] ? Infinity : x < f.f0 ? f.f0 - x : x > f.f1 ? x - f.f1 : 0)), solo = M.map((l, i) => F[i].muro && M.every((q, j) => j === i || (q.fp[2 - e] > l.fp[2 - e] - d && q.fp[3 - e] < l.fp[3 - e] + d))), /* solo: el muro coge en su franja todo lo demás, y bajo él la zapata no flecta */
      cubre = x => F.some((f, i) => solo[i] && x > f.f0 + 0.15 * f.c + 1e-9 && x < f.f1 - 0.15 * f.c - 1e-9), P = []; F.forEach(f => P.push(f.f0 + 0.15 * f.c, f.f1 - 0.15 * f.c)); for (let i = 0; i <= 120; i++) { const x = L0 + L * i / 120; if (ds(x) > 0) P.push(x); } F.forEach(f => { for (const x of [f.f0 - d, f.f1 + d]) if (x > L0 && x < L1) P.push(x); });
    const cruza = (i, j, s) => { const f = F[j], g = F[i], c = 2 - e; return Math.min(M[j].fp[c + 1], M[i].fp[c + 1]) - Math.max(M[j].fp[c], M[i].fp[c]) > -0.01 && f.f0 < g.f1 + 0.01 && f.f1 > g.f0 - 0.01 && (s ? f.f1 > g.f1 + 0.01 : f.f0 < g.f0 - 0.01); }; /* ¿sale el muro j del i por el lado s? */
    let Mp = 0, Mn = 0, V = 0, p = 0, banda = 0, Vb = 0, pb = 0, cb = ''; for (const s of casos) {
      const R = s.N + W, ex = (dir ? -s.mx : s.my) / R, w0 = W / L, tri = Math.abs(ex) > L / 6, lt = 3 * (L / 2 - Math.abs(ex)), qm = 2 * R / lt; /* fuerza y momento de la reacción del suelo entre L0 y x, respecto a x */
      const izq = t => tri ? (ex < 0 ? (t < lt ? [qm * t - qm * t * t / 2 / lt, qm * t * t / 2 - qm * t ** 3 / 6 / lt] : [R, R * (t - lt / 3)]) : (z => z <= 0 ? [0, 0] : [qm * z * z / 2 / lt, qm * z ** 3 / 6 / lt])(t - (L - lt))) : [R / L * t * (1 - 6 * ex / L) + 6 * R * ex / L ** 3 * t * t, R / L * t * t / 2 * (1 - 6 * ex / L) + 2 * R * ex / L ** 3 * t ** 3];
      p = Math.max(p, ((tri ? qm : R / L * (1 + 6 * Math.abs(ex) / L)) - w0) / ancho);
      for (const x of P) { const z = x - L0, [q, mq] = izq(z); let v = q - w0 * z, mo = mq - w0 * z * z / 2; s.l.forEach((b, i) => { const f = F[i], Mo = dir ? -b.Mb[0] : b.Mb[1];
        if (f.muro) { const Lw = f.f1 - f.f0, t = Math.min(x, f.f1) - f.f0; if (t <= 0) return; const k = 12 * Mo / Lw ** 3, n0 = b.N / Lw - k * Lw / 2, r = x - f.f0; v -= n0 * t + k * t * t / 2; mo -= n0 * (r * t - t * t / 2) + k * (r * t * t / 2 - t ** 3 / 3); return; } // la carga del muro va repartida en su largo
        if (F[i].x < x) { v -= b.N; mo -= b.N * (x - F[i].x) - (dir ? -b.Mb[0] : b.Mb[1]); } }); if (!cubre(x)) { if (mo > Mp) { Mp = mo; cb = s.c.nombre; } Mn = Math.min(Mn, mo); } if (ds(x) >= d - 1e-9 && !F.some(f => f.muro && x > f.f0 && x < f.f1)) V = Math.max(V, Math.abs(v)); } /* donde corre un muro, el cortante lo lleva él */
      // cada pilar reparte su carga en una franja de su ancho más d a cada lado
      s.l.forEach((c, i) => { if (c.N <= 0) return; const l = M[i], u = lados[i], o = 2 - e, trib = F[i].f1 - F[i].f0 + u[e] + u[e + 1], bs = l.fp[o + 1] - l.fp[o] + Math.min(d, u[o]) + Math.min(d, u[o + 1]), de = l.pil.pant && !F[i].muro ? l.fp[o + 1] - l.fp[o] : 0, /* de través a un muro: su metro más cargado, con el momento que trae en su plano */
        pi = de > 1 ? (c.N / de + 12 * Math.abs(dir ? c.Mb[1] : c.Mb[0]) / de ** 3 * (de / 2 - 0.5)) / trib : c.N / (trib * bs), sale = s => l.pil.pant && !F[i].muro && F.some((f, j) => f.muro && cruza(i, j, s)), vu = Math.max(...[0, 1].map(s => sale(s) ? 0 : u[e + s])); banda = Math.max(banda, pi * (vu + 0.15 * F[i].c) ** 2 / 2); Vb = Math.max(Vb, pi * Math.max(0, vu - d)); pb = Math.max(pb, pi); });
    }
    const dentro = 0.15 * Math.max(...F.map(f => f.c)), o = 2 - e, w = W / (a * b), borde = [L0, L1].map((q, k) => Math.abs((k ? Math.max(...F.map(f => f.f1)) : Math.min(...F.map(f => f.f0))) - q));
    const caja = (k, t) => { const r = [-a / 2, a / 2, -b / 2, b / 2], i = e + k; r[i ^ 1] = k ? r[i] - t : r[i] + t; return r; }; /* las t primeras del borde k, en los ejes del centro */
    [0, 1].forEach(k => { // el ala que sale de un muro de borde, en el metro en que más aprieta el suelo
      const i = F.findIndex((f, j) => Math.abs((k ? f.f1 : f.f0) - (k ? L1 - borde[1] : L0 + borde[0])) < 1e-6 && M[j].pil.pant && !f.muro); if (i < 0 || ancho <= 1 || borde[k] < 1e-6) return;
      for (const s of casos) if (s.pl) { const un = t => { const r = caja(k, t); if (s.pl[2 - dir] > 0) r[o] = r[o + 1] - 1; else r[o + 1] = r[o] + 1; return empujeSuelo(s.pl, w, r, (e + k) ^ 1); }; banda = Math.max(banda, un(borde[k] + 0.15 * F[i].c)[1]); if (borde[k] > d) Vb = Math.max(Vb, un(borde[k] - d)[0]); } });
    /* un muro con otro que sale de él: el otro sujeta la losa cerca de donde se cruzan; más allá, vuela desde la cara del muro lo que se aleja de ese cruce, como mucho, y se mira en el metro del final */
    F.forEach((f, i) => { const q = M[i].fp, lar = q[o + 1] - q[o], an = Math.min(1, lar); if (M[i].pil.pant && !f.muro) [0, 1].forEach(k => {
      const J = M.filter((l, j) => F[j].muro && cruza(i, j, k)).map(l => [l.fp[o], l.fp[o + 1]]).sort((x, y) => x[0] - y[0]); if (!J.length) return;
      const cr = [dir ? cy : cx, dir ? cx : cy], sec = (k ? f.f1 - 0.15 * f.c : f.f0 + 0.15 * f.c) - cr[0], cara = (k ? f.f1 : f.f0) - cr[0], g = k ? 1 : -1, tramos = [[J[0][0] - q[o], q[o]], [q[o + 1] - J[J.length - 1][1], q[o + 1] - an], ...J.slice(1).map((v, x) => [(v[0] - J[x][1]) / 2, (v[0] + J[x][1] - an) / 2])];
      const hay = M.reduce((s, l, j) => { const w = k ? l.fp[e] - q[e + 1] : q[e] - l.fp[e + 1]; return j === i || w < -1e-6 || (F[j].muro && cruza(i, j, k)) || Math.min(l.fp[o + 1], q[o + 1]) - Math.max(l.fp[o], q[o]) < -0.01 ? s : Math.min(s, Math.max(0, w) / 2); }, Math.max(0, k ? L1 - q[e + 1] : q[e] - L0)); /* lo que hay hasta el borde o la mitad del hueco, sin contar los muros que salen de él, aunque arranquen en su cara */
      for (const [t, y] of tramos) { const v = Math.min(hay, t); if (v < 0.05) continue; const rect = (x0, x1) => { const r = [0, 0, 0, 0]; r[e] = Math.min(x0, x1); r[e + 1] = Math.max(x0, x1); r[o] = y - cr[1]; r[o + 1] = y - cr[1] + an; return r; };
        for (const s of casos) if (s.pl) { banda = Math.max(banda, empujeSuelo(s.pl, w, rect(sec, cara + g * v), (e + k) ^ 1)[1] / an); if (v > d) Vb = Math.max(Vb, empujeSuelo(s.pl, w, rect(cara + g * d, cara + g * v), (e + k) ^ 1)[0] / an); } }
    }); });
    /* anclaje: momento en la sección de cálculo de lo que empuja a menos de x del borde */
    const ancla = (k, x) => { const br = borde[k] + dentro; let m = pb * ancho * x * (br - x / 2); for (const s of casos) if (s.pl) { const v = empujeSuelo(s.pl, w, caja(k, x), (e + k) ^ 1); m = Math.max(m, v[1] + v[0] * (br - x)); } return m; };
    return { ancho, Mp, Mn, V, p: Math.max(p, pb), ancla, banda, Vb, cb, dentro };
  };
  let r = null, px = C.phiZ || 12, py = px; for (let i = 0; i < 5; i++) { // las barras paralelas a X van abajo
    const dX = h - rec - px / 2000, dY = h - rec - px / 1000 - py / 2000, uno = (dir, d) => { const q = analiza(dir, d), f = armaduraFlexion(q.Mp, q.ancho, d, fck, fyk), w = armaduraFlexion(q.banda, 1, d, fck, fyk), As = Math.max(f.As, w.As * q.ancho), arm = Number.isFinite(As) ? parrilla(As, q.ancho, rec, C.phiZ) : { ok: false, phi: px, s: 10, n: 0, As: 0, texto: 'No basta el canto' }; let sup = null, fs = null; if (q.Mn < -0.5) { fs = armaduraFlexion(q.Mn, q.ancho, d, fck, fyk); sup = Number.isFinite(fs.As) ? parrilla(fs.As, q.ancho, rec, C.phiZ) : { ok: false, texto: 'No basta el canto' }; } return { ...q, d, f, w, As, arm, sup, fs }; };
    r = [uno(0, dX), uno(1, dY)]; if (r[0].arm.phi <= px && r[1].arm.phi <= py) break; px = Math.max(px, r[0].arm.phi); py = Math.max(py, r[1].arm.phi);
  }
  const vu = [Math.min(...M.map(l => l.fp[0])) - Q[0], Q[1] - Math.max(...M.map(l => l.fp[1])), Math.min(...M.map(l => l.fp[2])) - Q[2], Q[3] - Math.max(...M.map(l => l.fp[3]))].map(v => Math.max(0, v));
  r.forEach((q, i) => {
    const X = 'XY'[i], ok = q.f.ok && q.w.ok && q.arm.ok; comp.push([`Flexión, armadura paralela a ${X}: Md = ${_fx(q.Mp, 1)} kN·m en todo el ancho y ${_fx(q.banda, 1)} kN·m/m junto a los pilares → As = ${_fx(q.As, 2)} cm² → ${q.arm.texto}`, ok]);
    if (q.sup) comp.push([`Flexión arriba, entre pilares, paralela a ${X}: Md = ${_fx(-q.Mn, 1)} kN·m → As = ${_fx(q.fs.As, 2)} cm² → ${q.sup.texto}`, q.fs.ok && q.sup.ok]);
    if (ok) { const n = anclajeParrilla(q.ancla, q.ancho, vu.slice(2 * i, 2 * i + 2), q.dentro, q.arm, q.d, h, C); q.arm.patilla = n.patilla; if (n.patilla) q.arm.texto += `, patilla ${_fx(n.patilla * 100, 0)} cm`; comp.push([`Anclaje de la armadura paralela a ${X}: ${n.patilla ? `patilla de ${_fx(n.patilla * 100, 0)} cm` : 'barra recta suficiente'} (9.8.2.2)`, n.patilla <= h - 2 * rec + 1e-9]); }
    const rho = Math.max(q.arm.As / (q.ancho * q.d * 1e4), 1e-5), VR = vRdcCE(q.d, rho, fck) * 1000 * q.d, Vd = Math.max(q.V / q.ancho, q.Vb); q.rho = rho; comp.push([`Cortante a d de los pilares en ${X}: Vd = ${_fx(Vd, 1)} ≤ VRd,c = ${_fx(VR, 1)} kN/m (6.2.2)`, Vd <= VR]);
  });
  M.forEach((l, i) => {
    if (!l.pil.pant) { const p = punzonar(casos.map(s => ({ N: s.l[i].N, Mb: s.l[i].Mb, med: Math.max(0, s.N) / (a * b) })), l.pil, lados[i], (r[0].d + r[1].d) / 2, Math.sqrt(r[0].rho * r[1].rho), C); comp.push([`N${l.id}, punzonamiento a r ≤ 2d: aprovechamiento ${_fx(p.rp * 100, 0)} %${p.donde === 'interior' ? '' : ` (perímetro abierto: pilar de ${p.donde})`} (6.4.4(2))`, p.rp <= 1], [`N${l.id}, compresión en el perímetro del pilar: aprovechamiento ${_fx(p.r0 * 100, 0)} % (6.4.5(3))`, p.r0 <= 1]); }
    if (!l.pil.placa && l.pil.sec) { const s = esperasPilar(l.id, l.pil, l.d.elu, h, [l.fp[0] - Q[0], Q[1] - l.fp[1], l.fp[2] - Q[2], Q[3] - l.fp[3]], px + py, C); comp.push([`N${l.id}, ${s[0][0].toLowerCase()}${s[0].slice(1)}`, s[1]]); }
  });
  comp.push([`Zapata rígida: vuelo ≤ 2·h (${_fx(Math.max(...vu), 2)} ≤ ${_fx(2 * h, 2)} m)`, Math.max(...vu) <= 2 * h + 1e-6]); if (Math.min(...M.flatMap(l => [l.fp[0] - Q[0], Q[1] - l.fp[1], l.fp[2] - Q[2], Q[3] - l.fp[3]])) < -1e-6) comp.push(['La zapata cubre todos los pilares y muros', false]);
  return { ok: comp.every(c => c[1]), canto: true, comp, armX: r[0].arm, armY: r[1].arm, supX: r[0].sup, supY: r[1].sup, MX: r[0].Mp, MY: r[1].Mp, MnX: r[0].Mn, MnY: r[1].Mn, VX: r[0].V, VY: r[1].V, comb: r[0].cb, dX: r[0].d, dY: r[1].d };
}

/* Cada una con su forma, unidas */
function comunUnida(m, M, k, { ELS, ELU, C }) {
  const lim = C.terr === 2 ? C.sadm : 1.25 * C.sadm; let h = Math.max(k.op.h, ...M.map(l => l.z.h)), l = M.map(q => q.d.con(q.z.a, q.z.b, h, 0)), T = null, pu = null, S = null, A = 0;
  const plantas = () => l.map((q, i) => ({ ...plantaZapata(m, { ...q, id: M[i].id, pil: M[i].pil }), h }));
  /* resultante de la unión en el caso c: la de cada zapata en su sitio (con sus centradoras) y el peso en el centro */
  const total = (casos, i, W, G) => { let R = W, X = W * G[0], Y = W * G[1]; M.forEach((q, j) => { const r = q.d[casos][i].reac.get(q.id), b = cargaBase(r, h), c = l[j].c, e = equilibrioZapata(b.N, b.Mb, 0, c, q.d.V), g = q.pil.giro || 0; if (!e) return; const s = Math.abs(e.R) > 1e-9 ? [e.R * (c[0] + e.ex), e.R * (c[1] + e.ey)] : [b.Mb[1], -b.Mb[0]], p = girarXY(s, g); R += e.R; X += e.R * q.n.x + p[0]; Y += e.R * q.n.y + p[1]; }); return [R, X / R, Y / R]; };
  const mide = () => {
    const P = plantas().map(plantaPol); S = unirPols(P); const s = S.reduce((t, p) => momentosPol(p).map((v, i) => t[i] + v), [0, 0, 0, 0, 0, 0]), G = [s[1] / s[0], s[2] / s[0]]; A = s[0]; T = null; pu = M.map(() => 0);
    ELS.forEach((c, i) => { const [R, x, y] = total('els', i, C.gh * A * h, G), p = presionPlana(S, R, x, y), med = R / A, es = P.flat(), max = p ? Math.max(...es.map(q => p(...q))) : Infinity, min = p ? Math.min(...es.map(q => p(...q))) : -1, u = Math.max(med / C.sadm, max / lim, C.terr === 2 && min < -1e-6 * med ? 1.01 : 0); if (!T || u > T.u) T = { u, med, max, min, R, nombre: c.nombre, triangular: min < -1e-6 * med }; });
    T.vuelca = false; ELU.forEach((c, i) => { const [R, x, y] = total('elu', i, C.gh * A * h, G), p = R > 0 && presionPlana(S, R, x, y); if (p) P.forEach((q, j) => { pu[j] = Math.max(pu[j], ...q.map(v => p(...v) - C.gh * h)); }); else { T.vuelca = true; T.u = Math.max(T.u, 1.01); } });
  };
  mide(); const libre = M.map(q => !(q.d.z.a > 0 && q.d.z.b > 0)), extra = M.map(() => 0);
  /* primero el suelo, el de cada una y el del conjunto; después el canto. Una que solo tira hacia arriba no se arregla con más canto */
  const hf = k.op.h > 0 || M.some(q => q.d.z.h > 0), suelo = q => q.T.u <= 1.0001, falla = q => !q.E.ok && !!q.E.armX, arma = () => { l = M.map((q, i) => q.d.con(l[i].a, l[i].b, h, pu[i])); }, h0 = h, l0 = l;
  for (let it = 0; it < 120; it++) {
    const cr = l.map((q, i) => libre[i] && extra[i] < 4 && (T.u > 1.0001 || !suelo(q))); if (cr.some(Boolean)) { cr.forEach((c, i) => { if (c) extra[i] = Math.round((extra[i] + 0.05) * 100) / 100; }); l = M.map((q, i) => cr[i] ? q.d.con(...q.d.crece(q.z, extra[i]), h, 0) : l[i]); mide(); continue; }
    arma(); if (hf || h >= 2 || !l.some(falla)) break; h = Math.round((h + 0.05) * 100) / 100; l = M.map((q, i) => q.d.con(l[i].a, l[i].b, h, 0)); mide();
  }
  arma(); if (h > h0 && l.some(falla)) { h = h0; l = l0; mide(); arma(); } // ningún canto lo resuelve: se enseña el fallo con el de partida
  const n = v => _fx(v, 0), nom = nomComun(k.ids), comp = [[`Unida a ${k.ids.length > 2 ? 'las demás' : 'la otra'} (${nom}): tensión media del conjunto ${n(T.med)} ≤ σadm ${n(C.sadm)} kN/m² (${T.nombre})`, T.med <= C.sadm * 1.0001], [`Tensión máxima del conjunto ${Number.isFinite(T.max) ? n(T.max) : '∞ (la resultante sale de la zapata)'} ≤ ${C.terr === 2 ? 'σadm' : '1,25·σadm'} ${n(lim)} kN/m²${T.triangular ? ' (parte de la base no aprieta)' : ''}`, T.max <= lim * 1.0001], ...(C.terr === 2 ? [['El conjunto no se despega del suelo', !T.triangular]] : []), ['En ELU la resultante del conjunto cae dentro de la base, con el peso de la zapata', !T.vuelca]];
  const pl = plantas(); Object.assign(k, { h, en: new Map(M.map(q => [q.id, [q.n.x, q.n.y]])), T, comp, area: A, vol: A * h, pl, fija: k.op.h > 0, miembros: l.map((q, i) => ({ id: M[i].id, ...q, comp: [...q.comp, ...comp], cumple: q.comp.every(c => c[1]) && comp.every(c => c[1]), vol: A * h / M.length })) }); k.cumple = k.miembros.every(q => q.cumple); return k;
}
/* Contorno de la unión: segmentos de los lados que no quedan dentro de otra, [[p, q]] en planta */
function contornoComun(pl) {
  const P = pl.map(plantaPol), R = []; P.forEach((A, i) => A.forEach((p, k) => {
    const q = A[(k + 1) % 4]; let l = [[0, 1]]; P.forEach((B, j) => { if (j === i) return; let t0 = 0, t1 = 1; B.forEach((b, s) => { const c = B[(s + 1) % 4], n = [b[1] - c[1], c[0] - b[0]], w = Math.hypot(...n), f = x => ((x[0] - b[0]) * n[0] + (x[1] - b[1]) * n[1]) / w - 1e-6, u = f(p), v = f(q); if (u < 0 && v < 0) t1 = -1; else if (u < 0) t0 = Math.max(t0, u / (u - v)); else if (v < 0) t1 = Math.min(t1, u / (u - v)); }); if (t1 > t0) l = l.flatMap(([a, b]) => [[a, Math.min(b, t0)], [Math.max(a, t1), b]].filter(([x, y]) => y - x > 1e-6)); });
    const en = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; l.forEach(([a, b]) => R.push([en(a), en(b)]));
  })); return R;
}
/* Distancia desde el nudo p hasta salir de una zapata de varios rectángulos en la dirección u */
function salidaComun(pl, p, u) {
  let t = 0; for (let k = 0; k <= pl.length; k++) { let n = t; for (const w of pl) { const d = [p[0] + u[0] * (t + 1e-6) - w.c[0], p[1] + u[1] * (t + 1e-6) - w.c[1], 0], v = [u[0], u[1], 0], q = [[V.dot(d, w.u), V.dot(v, w.u), w.hl], [V.dot(d, w.v), V.dot(v, w.v), w.he]]; if (q.some(([x, , r]) => Math.abs(x) > r + 1e-6)) continue; n = Math.max(n, t + Math.min(...q.filter(e => Math.abs(e[1]) > 1e-9).map(([x, y, r]) => (Math.sign(y) * r - x) / y))); } if (n <= t + 1e-6) break; t = n; } return t;
}
