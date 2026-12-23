/* Cálculo lineal de pórticos espaciales por el método de rigidez.
   Barras de Euler-Bernoulli con axil, flexión en sus dos planos y torsión (sin deformación por cortante).
   Articulaciones por condensación estática; apoyos en cualquier orientación por penalización; tirantes solo a tracción.
   Unidades: kN, m, rad. Esfuerzos de cada tramo en sus ejes locales; N positivo a tracción.
   Convenio: esfuerzos sobre la cara de normal +x de la sección. Con él, EIz·v'' = Mz y EIy·w'' = −My. */
'use strict';

/* Propiedades mecánicas en unidades del cálculo */
const NU = { acero: 0.3, hormigon: 0.2, aluminio: 0.3 };
function torsionJ(s) { // mm⁴, aproximadas: perfiles abiertos como suma de rectángulos, cerrados por Bredt
  const rect = (a, b) => { const t = Math.min(a, b), h = Math.max(a, b); return t ** 3 * h * (1 / 3 - 0.21 * t / h * (1 - t ** 4 / (12 * h ** 4))); };
  if (s.tipo === 'circ' || s.tipo === 'RED') return Math.PI * s.d ** 4 / 32;
  if (s.tipo === 'rect' || s.tipo === 'PLE') return s.tipo === 'PLE' ? rect(s.h, s.t) : rect(s.b, s.h);
  if (s.tipo === 'tubo') { const am = (s.b - s.t) * (s.h - s.t); return 4 * am * am * s.t / (2 * (s.b + s.h - 2 * s.t)); }
  const p = PERFILES[s.tipo][s.perfil]; let J;
  if (s.tipo === 'CHS') return Math.PI * (p.d ** 4 - (p.d - 2 * p.t) ** 4) / 32;
  if (s.tipo === 'SHS' || s.tipo === 'RHS') { const am = (p.b - p.t) * (p.h - p.t); return 4 * am * am * p.t / (2 * (p.b + p.h - 2 * p.t)); }
  if (s.tipo === 'C' || s.tipo === 'Z') return (p.h + 2 * p.b + 2 * p.c - 4 * p.t) * p.t ** 3 / 3;
  if (FAM_I.includes(s.tipo) || FAM_U.includes(s.tipo)) J = (2 * p.b * p.tf ** 3 + (p.h - 2 * p.tf) * p.tw ** 3) / 3;
  else J = (p.h + p.b - p.t) * p.t ** 3 / 3; // L y T
  return s.doble ? 2 * J : J;
}
function mecanica(s) {
  const p = propiedades(s), E = p.E * 1e3, G = s.mat === 'madera' ? (s.grado.startsWith('GL') ? 650e3 : E / 16) : s.mat === 'aluminio' ? 27e6 : E / (2 * (1 + NU[s.mat]));
  return { EA: E * p.A * 1e-6, EIy: E * p.Iy * 1e-12, EIz: E * p.Iz * 1e-12, EIyz: E * (p.Iyz || 0) * 1e-12, GJ: G * torsionJ(s) * 1e-12 };
}

/* ---------- Barra: rigidez local y cargas ---------- */
function rigidezLocal(L, c, tir) {
  const K = new Float64Array(144), s = (i, j, v) => { K[i * 12 + j] = v; K[j * 12 + i] = v; }, a = c.EA / L;
  s(0, 0, a); s(0, 6, -a); s(6, 6, a); if (tir) return K;
  const t = c.GJ / L; s(3, 3, t); s(3, 9, -t); s(9, 9, t);
  const z = c.EIz, y = c.EIy, L2 = L * L, L3 = L2 * L;
  s(1, 1, 12 * z / L3); s(1, 5, 6 * z / L2); s(1, 7, -12 * z / L3); s(1, 11, 6 * z / L2); s(5, 5, 4 * z / L); s(5, 7, -6 * z / L2); s(5, 11, 2 * z / L); s(7, 7, 12 * z / L3); s(7, 11, -6 * z / L2); s(11, 11, 4 * z / L);
  if (c.EIyz) { // sección asimétrica (angulares, Z): la energía de flexión tiene el término 2·EIyz·v''·w'', y se acoplan los dos planos
    const k = [[12 / L3, 6 / L2, -12 / L3, 6 / L2], [6 / L2, 4 / L, -6 / L2, 2 / L], [-12 / L3, -6 / L2, 12 / L3, -6 / L2], [6 / L2, 2 / L, -6 / L2, 4 / L]], dv = [1, 5, 7, 11], dw = [2, 4, 8, 10], sw = [1, -1, 1, -1];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) s(dv[i], dw[j], c.EIyz * k[i][j] * sw[j]);
  }
  s(2, 2, 12 * y / L3); s(2, 4, -6 * y / L2); s(2, 8, -12 * y / L3); s(2, 10, -6 * y / L2); s(4, 4, 4 * y / L); s(4, 8, 6 * y / L2); s(4, 10, 2 * y / L); s(8, 8, 12 * y / L3); s(8, 10, 6 * y / L2); s(10, 10, 4 * y / L);
  return K;
}
/* Cargas nodales equivalentes (empotramiento perfecto) de una fuerza local P en x; en tirantes, las de una biapoyada */
function _equivPunto(f, L, x, P, tir) {
  const e = x / L; f[0] += (1 - e) * P[0]; f[6] += e * P[0];
  if (tir) { f[1] += (1 - e) * P[1]; f[7] += e * P[1]; f[2] += (1 - e) * P[2]; f[8] += e * P[2]; return; }
  const N1 = 1 - 3 * e * e + 2 * e ** 3, N2 = L * (e - 2 * e * e + e ** 3), N3 = 3 * e * e - 2 * e ** 3, N4 = L * (e ** 3 - e * e);
  f[1] += N1 * P[1]; f[5] += N2 * P[1]; f[7] += N3 * P[1]; f[11] += N4 * P[1];
  f[2] += N1 * P[2]; f[4] -= N2 * P[2]; f[8] += N3 * P[2]; f[10] -= N4 * P[2];
}
const GAUSS3 = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]];
function equivalentes(L, segs, puntos, tir) {
  const f = new Float64Array(12);
  for (const { a, b, q1, q2 } of segs) for (const [g, w] of GAUSS3) { const t = (g + 1) / 2, x = a + (b - a) * t, q = q1.map((v, k) => (v + (q2[k] - v) * t) * w * (b - a) / 2); _equivPunto(f, L, x, q, tir); }
  for (const { x, P } of puntos) _equivPunto(f, L, x, P, tir);
  return f;
}
/* Condensa los grados de libertad liberados (b): K' y la función que condensa un vector de cargas */
function condensar(K, b) {
  if (!b.length) return { K, vec: v => v };
  const a = [...Array(12).keys()].filter(i => !b.includes(i)), n = b.length, Kbb = b.map(i => b.map(j => K[i * 12 + j])), inv = _inversa(Kbb);
  const X = b.map((_, r) => Array.from({ length: 12 }, (_, j) => inv[r].reduce((s, v, k) => s + v * K[b[k] * 12 + j], 0))); // Kbb⁻¹·Kb·
  const Kc = new Float64Array(144); for (const i of a) for (const j of a) { let v = K[i * 12 + j]; for (let r = 0; r < n; r++) v -= K[i * 12 + b[r]] * X[r][j]; Kc[i * 12 + j] = v; }
  return { K: Kc, vec: p => { const o = Float64Array.from(p), y = b.map((_, r) => inv[r].reduce((s, v, k) => s + v * p[b[k]], 0)); for (const i of a) for (let r = 0; r < n; r++) o[i] -= K[i * 12 + b[r]] * y[r]; for (const i of b) o[i] = 0; return o; } };
}
function _inversa(A) {
  const n = A.length, M = A.map((f, i) => [...f, ...Array.from({ length: n }, (_, j) => +(i === j))]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c]; if (Math.abs(d) < 1e-300) throw new Error('Barra sin rigidez: revisa sus articulaciones.'); for (let k = 0; k < 2 * n; k++) M[c][k] /= d; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let k = 0; k < 2 * n; k++) M[r][k] -= f * M[c][k]; } }
  return M.map(f => f.slice(n));
}

/* ---------- Matriz en perfil (skyline) y factorización LDLᵀ ---------- */
class Perfil {
  constructor(prim) { const n = prim.length; this.n = n; this.p = prim; this.ptr = new Int32Array(n + 1); for (let j = 0; j < n; j++) this.ptr[j + 1] = this.ptr[j] + j - prim[j] + 1; this.a = new Float64Array(this.ptr[n]); }
  sumar(i, j, v) { if (i > j) [i, j] = [j, i]; this.a[this.ptr[j] + i - this.p[j]] += v; }
  diag(j) { return this.a[this.ptr[j + 1] - 1]; }
  factorizar(diag0, nombre) {
    const { a, p, ptr, n } = this, d = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      const cj = ptr[j] - p[j];
      for (let i = p[j]; i < j; i++) { const ci = ptr[i] - p[i], m = Math.max(p[i], p[j]); let s = a[cj + i]; for (let r = m; r < i; r++) s -= a[ci + r] * a[cj + r]; a[cj + i] = s; }
      let dj = a[cj + j]; for (let r = p[j]; r < j; r++) { const g = a[cj + r]; a[cj + r] = g / d[r]; dj -= a[cj + r] * g; }
      if (!(dj > 1e-10 * diag0[j])) throw new ErrorMecanismo(nombre(j)); d[j] = dj; a[cj + j] = dj;
    }
    this.d = d; return this;
  }
  resolver(b) {
    const { a, p, ptr, n, d } = this, x = Float64Array.from(b);
    for (let j = 0; j < n; j++) { const cj = ptr[j] - p[j]; let s = x[j]; for (let r = p[j]; r < j; r++) s -= a[cj + r] * x[r]; x[j] = s; }
    for (let j = 0; j < n; j++) x[j] /= d[j];
    for (let j = n - 1; j >= 0; j--) { const cj = ptr[j] - p[j], v = x[j]; for (let r = p[j]; r < j; r++) x[r] -= a[cj + r] * v; }
    return x;
  }
}
class ErrorMecanismo extends Error { }

/* Orden de nudos que reduce el perfil (Cuthill-McKee inverso) */
function ordenNudos(n, aris) {
  const ad = Array.from({ length: n }, () => new Set()); for (const [i, j] of aris) { ad[i].add(j); ad[j].add(i); }
  const o = [], vis = new Uint8Array(n), gr = i => ad[i].size;
  while (o.length < n) {
    let s = -1; for (let i = 0; i < n; i++) if (!vis[i] && (s < 0 || gr(i) < gr(s))) s = i;
    vis[s] = 1; const q = [s]; for (let k = 0; k < q.length; k++) { o.push(q[k]); for (const v of [...ad[q[k]]].sort((x, y) => gr(x) - gr(y))) if (!vis[v]) { vis[v] = 1; q.push(v); } }
  }
  return o.reverse();
}

/* ---------- Preparación del modelo ---------- */
function prepararCalculo(m) {
  if (!m.nudos.some(n => n.ap.some(Boolean))) throw new Error('La estructura no tiene apoyos: no se puede calcular.');
  const nn = m.nudos.length, idx = new Map(m.nudos.map((n, k) => [n.id, k])), orden = ordenNudos(nn, m.barras.map(b => [idx.get(b.i), idx.get(b.j)])), pos = new Int32Array(nn);
  orden.forEach((k, i) => { pos[k] = i; }); const dof = (id, c) => 6 * pos[idx.get(id)] + c;
  const piezas = m.piezas(), dePz = new Map(), cart = cartelasCalculo(m); const E = [];
  for (const z of piezas) {
    const tir = esTirante(z.sec), c = mecanica(z.sec); let o = 0; dePz.set(z.pz, []);
    for (const b of z.bs) {
      const A0 = m.pos(b.i), B = m.pos(b.j), L0 = V.len(V.sub(B, A0)); if (L0 < TOL) throw new Error(`La barra ${m.nombreBarra(b.id)} tiene un tramo de longitud nula.`);
      // la barra trabaja entre las caras de los nudos: brazos rígidos br en sus extremos. L, o y A son los del tramo flexible
      const br = brazos(m, b), L = L0 - br[0] - br[1], ej = ejesLocales(A0, B, b.giro), A = V.add(A0, V.mul(ej.x, br[0])), R = [ej.x, ej.y, ej.z], lib = tir ? [] : [...(b.ri ? [4, 5] : []), ...(b.rj ? [10, 11] : [])], va = perfilVariable(cart.get(z.pz), o + br[0], L, c, z.sec), Kf = va ? rigidezVariable(L, va) : rigidezLocal(L, c, tir), cd = condensar(Kf, lib); // va: con cartela, sección variable
      const e = { k: E.length, b, z, o: o + br[0], L, o0: o, L0, br, R, c, va, tir, cd, A, ej, dofs: [...[0, 1, 2, 3, 4, 5].map(q => dof(b.i, q)), ...[0, 1, 2, 3, 4, 5].map(q => dof(b.j, q))], cargas: new Map() };
      e.Kg = _aGlobal(br[0] || br[1] ? conBrazos(cd.K, br) : cd.K, R); E.push(e); dePz.get(z.pz).push(e); o += L0;
    }
  }
  return { m, nn, idx, pos, dof, E, dePz, nd: 6 * nn };
}
/* Brazos rígidos a lo largo del eje. H lleva el movimiento de los nudos a los extremos del tramo flexible: v' = v + θz·a, w' = w − θy·a al
   inicio y al revés al final. conBrazos: Hᵀ·K·H; alTramo: H·u; alNudoBr: Hᵀ·f (fuerzas del extremo del tramo, en el nudo) */
const _brz = br => [[1, 5, br[0]], [2, 4, -br[0]], [7, 11, -br[1]], [8, 10, br[1]]];
function conBrazos(K, br) { const G = Float64Array.from(K), h = _brz(br); for (const [i, j, a] of h) for (let r = 0; r < 12; r++) G[r * 12 + j] += a * G[r * 12 + i]; for (const [i, j, a] of h) for (let c = 0; c < 12; c++) G[j * 12 + c] += a * G[i * 12 + c]; return G; }
function alTramo(u, br) { const o = Float64Array.from(u); for (const [i, j, a] of _brz(br)) o[i] += a * u[j]; return o; }
function alNudoBr(f, br) { const o = Float64Array.from(f); for (const [i, j, a] of _brz(br)) o[j] += a * f[i]; return o; }
/* Tᵀ·K·T con T = diag(R, R, R, R) */
function _aGlobal(K, R) {
  const G = new Float64Array(144);
  for (let I = 0; I < 4; I++) for (let J = 0; J < 4; J++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    let s = 0; for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) s += R[p][a] * K[(3 * I + p) * 12 + 3 * J + q] * R[q][b]; G[(3 * I + a) * 12 + 3 * J + b] = s;
  }
  return G;
}
const _loc = (R, v) => [V.dot(R[0], v), V.dot(R[1], v), V.dot(R[2], v)];

/* Cargas de una hipótesis repartidas por tramos, en ejes locales; vector nodal global de las aplicadas en nudos */
function cargarHipotesis(P, h) {
  const { m, E, dePz, idx, dof } = P, r = m.resolverHip(h), F = new Float64Array(P.nd), nodal = new Map(), alNudo = (id, f) => { const v = nodal.get(id) || [0, 0, 0, 0, 0, 0]; f.forEach((x, k) => { v[k] += x; }); nodal.set(id, v); };
  for (const e of E) e.cargas.set(h, { segs: [], puntos: [] });
  const rigido = (e, s, Q) => { const fin = s > e.o0 + e.L0 / 2; alNudo(fin ? e.b.j : e.b.i, [...Q, ...V.cross(V.mul(e.R[0], s - e.o0 - (fin ? e.L0 : 0)), Q)]); }; // carga sobre un brazo: al nudo, con su momento
  for (const l of r.lin) for (const e of dePz.get(l.z.pz) || []) {
    const q = s => V.add(l.q1, V.mul(V.sub(l.q2, l.q1), (s - l.s0) / (l.s1 - l.s0 || 1)));
    for (const [u, v] of [[e.o0, e.o], [e.o + e.L, e.o0 + e.L0]]) { const a = Math.max(l.s0, u), b = Math.min(l.s1, v); if (b - a > 1e-9) for (const g of [-1 / Math.sqrt(3), 1 / Math.sqrt(3)]) { const s = a + (b - a) * (g + 1) / 2; rigido(e, s, V.mul(q(s), (b - a) / 2)); } }
    const a = Math.max(l.s0, e.o), b = Math.min(l.s1, e.o + e.L); if (b - a < 1e-9) continue;
    e.cargas.get(h).segs.push({ a: a - e.o, b: b - e.o, q1: _loc(e.R, q(a)), q2: _loc(e.R, q(b)) });
  }
  for (const p of r.pun) {
    const l = dePz.get(p.z.pz) || [], e = l.find(e => p.s > e.o + 1e-6 && p.s < e.o + e.L - 1e-6), g = l.find(e => p.s > e.o0 + 1e-6 && p.s < e.o0 + e.L0 - 1e-6);
    if (e) e.cargas.get(h).puntos.push({ x: p.s - e.o, P: _loc(e.R, p.P) }); else if (g) rigido(g, p.s, p.P); else { const k = l.find(e => Math.abs(p.s - e.o0) <= 1e-6), u = l[l.length - 1]; alNudo(k ? k.b.i : u.b.j, [...p.P, 0, 0, 0]); }
  }
  for (const n of r.nud) alNudo(n.n, n.F);
  for (const [id, f] of nodal) f.forEach((v, c) => { F[dof(id, c)] += v; });
  for (const e of E) { const c = e.cargas.get(h); c.p0 = e.cd.vec((e.va ? equivVariable(e.L, e.va, c.segs, c.puntos) : equivalentes(e.L, c.segs, c.puntos, e.tir)).map(v => -v)); const pn = alNudoBr(c.p0, e.br); for (let i = 0; i < 4; i++) { const g = [0, 1, 2].map(k => V.dot([e.R[0][k], e.R[1][k], e.R[2][k]], [pn[3 * i], pn[3 * i + 1], pn[3 * i + 2]])); g.forEach((v, k) => { F[e.dofs[3 * i + k]] -= v; }); } }
  return { F, nodal };
}

/* Ensambla y factoriza con un conjunto de tirantes activos */
function factorizar(P, activo) {
  const { E, nd, m, idx, pos, dof } = P, prim = Int32Array.from({ length: nd }, (_, j) => j);
  for (const e of E) { const mn = Math.min(...e.dofs); for (const d of e.dofs) prim[d] = Math.min(prim[d], 6 * Math.floor(mn / 6)); }
  for (let j = 0; j < nd; j++) prim[j] = Math.min(prim[j], 6 * Math.floor(j / 6));
  const K = new Perfil(prim);
  for (const e of E) { if (e.tir && !activo.has(e.k)) continue; for (let i = 0; i < 12; i++) for (let j = i; j < 12; j++) { const v = e.Kg[i * 12 + j]; if (v) K.sumar(e.dofs[i], e.dofs[j], v); } }
  let mx = 0; for (let j = 0; j < nd; j++) mx = Math.max(mx, K.diag(j)); if (!mx) throw new Error('La estructura no tiene barras.'); const big = mx * 1e8, nudo = j => m.nudos[[...idx.values()].find(k => pos[k] === Math.floor(j / 6))];
  // apoyos en sus ejes, y giros que ninguna barra retiene (nudos solo con barras articuladas o tirantes)
  for (const n of m.nudos) {
    const t = ejesApoyo(n.ej), d = c => dof(n.id, c), ap = n.ap;
    for (let k = 0; k < 6; k++) if (ap[k]) { const v = t['xyz'[k % 3]], o = k < 3 ? 0 : 3; for (let a = 0; a < 3; a++) for (let b = a; b < 3; b++) K.sumar(d(o + a), d(o + b), big * v[a] * v[b]); }
    const suelto = !m.barras.some(b => b.i === n.id || b.j === n.id); for (let c = 0; c < 6; c++) if (K.diag(d(c)) < mx * 1e-12 && (c >= 3 || suelto)) K.sumar(d(c), d(c), big);
  }
  const d0 = Float64Array.from({ length: nd }, (_, j) => K.diag(j)), eje = ['desplazarse en X', 'desplazarse en Y', 'desplazarse en Z', 'girar alrededor de X', 'girar alrededor de Y', 'girar alrededor de Z'];
  return K.factorizar(d0, j => `La estructura es inestable: el nudo N${nudo(j).id} puede ${eje[j % 6]} sin que nada lo impida. Revisa los apoyos, las articulaciones y los arriostramientos.`);
}

/* Resuelve hipótesis y combinaciones. casos: [{clave, nombre, tipo, t: [[hip, coef]]}] */
function calcularEstructura(m, casos) {
  const t0 = performance.now(), P = prepararCalculo(m), hips = [...new Set(casos.flatMap(c => c.t.map(x => x[0])))], cg = new Map(hips.map(h => [h, cargarHipotesis(P, h)])), avisos = [];
  // Una sola factorización, con todos los tirantes. Retirar un tirante resta su rigidez axil k·a·aᵀ (rango 1),
  // así que el efecto de los retirados se obtiene exactamente con la identidad de Woodbury sobre un sistema pequeño.
  const tirs = P.E.filter(e => e.tir).map(e => e.k), K = factorizar(P, new Set(tirs)), U0 = new Map(hips.map(h => [h, K.resolver(cg.get(h).F)]));
  const ax = tirs.map(k => { const e = P.E[k], x = e.R[0]; return { k: e.c.EA / e.L, d: [0, 1, 2].map(c => e.dofs[c]), d2: [0, 1, 2].map(c => e.dofs[6 + c]), x }; });
  const aT = (t, u) => V.dot(t.x, [0, 1, 2].map(c => u[t.d2[c]] - u[t.d[c]])); // alargamiento del tirante
  const Z = ax.map(t => { const b = new Float64Array(P.nd); for (let c = 0; c < 3; c++) { b[t.d[c]] -= t.x[c]; b[t.d2[c]] += t.x[c]; } return K.resolver(b); }), W = ax.map((_, i) => ax.map(t => aT(t, Z[i])));
  // corrige con Woodbury un desplazamiento u₀ = K⁻¹·b (todos los tirantes) para que los de fuera de act no trabajen
  const corregir = (u, act) => {
    const r = tirs.map((k, i) => act.has(k) ? -1 : i).filter(i => i >= 0); if (!r.length) return u;
    const A = r.map((i, p) => [...r.map((j, q) => (p === q ? 1 / ax[i].k : 0) - W[i][j]), aT(ax[i], u)]), n = r.length; // (C⁻¹ − UᵀK⁻¹U)·z = Uᵀu₀
    for (let c = 0; c < n; c++) { let p = c; for (let q = c; q < n; q++) if (Math.abs(A[q][c]) > Math.abs(A[p][c])) p = q; [A[c], A[p]] = [A[p], A[c]]; if (Math.abs(A[c][c]) < 1e-9 / ax[r[c]].k) throw new ErrorMecanismo('Al retirar los tirantes comprimidos la estructura queda inestable.'); for (let q = 0; q < n; q++) if (q !== c) { const f = A[q][c] / A[c][c]; if (f) for (let k = c; k <= n; k++) A[q][k] -= f * A[c][k]; } }
    r.forEach((i, c) => { const z = A[c][n] / A[c][c], v = Z[i]; for (let q = 0; q < P.nd; q++) u[q] += v[q] * z; }); return u;
  };
  const resolver = (t, act) => { const u = new Float64Array(P.nd); for (const [h, f] of t) { const x = U0.get(h); for (let i = 0; i < P.nd; i++) u[i] += f * x[i]; } return corregir(u, act); };
  const resolverB = (b, act) => corregir(K.resolver(b), act);
  /* Esfuerzos en los extremos de cada tramo (ejes locales): K·u más las cargas sobre el tramo */
  const fuerzas = (c, u, act) => P.E.map(e => { const o = new Float64Array(12); if (!(e.tir && !act.has(e.k))) { const ul = movTramo(e, u); for (let i = 0; i < 12; i++) { let s = 0; for (let j = 0; j < 12; j++) s += e.cd.K[i * 12 + j] * ul[j]; o[i] = s; } } for (const [h, f] of c.t) { const p = e.cargas.get(h).p0; for (let i = 0; i < 12; i++) o[i] += f * p[i]; } return o; });
  // Pilares: su axil da la imperfección inicial y, con los desplazamientos, el efecto P-Δ (rigidez geométrica de cuerda, N/L)
  const ana = validarAna(m.ana), pil = tramosPilar(m), EP = P.E.filter(e => pil.has(e.b.id) && !e.tir), zs = EP.flatMap(e => [m.pos(e.b.i)[2], m.pos(e.b.j)[2]]), altura = zs.length ? Math.max(...zs) - Math.min(...zs) : 0;
  const compr = F => EP.map(e => Math.max(0, F[e.k][0])); // compresión al principio del tramo
  const kgPor = (Nc, x) => { const y = new Float64Array(P.nd); EP.forEach((e, i) => { const k = Nc[i] / e.L0; if (!k) return; const d = [0, 1, 2].map(c => x[e.dofs[6 + c]] - x[e.dofs[c]]), t = V.mul(e.R[0], V.dot(d, e.R[0])), p = V.sub(d, t); for (let c = 0; c < 3; c++) { y[e.dofs[c]] -= k * p[c]; y[e.dofs[6 + c]] += k * p[c]; } }); return y; };
  const R = [];
  for (const c of casos) {
    let act = new Set(tirs), it = 0, u, aviso = '';
    for (;;) {
      try { u = resolver(c.t, act); } catch (x) { if (!(x instanceof ErrorMecanismo)) throw x; aviso = 'Al retirar los tirantes comprimidos la estructura queda inestable; se muestran los resultados con todos ellos.'; act = new Set(tirs); u = resolver(c.t, act); break; }
      const sig = new Set(tirs.filter((k, i) => { const e = P.E[k], N = ax[i].k * aT(ax[i], u) + c.t.reduce((s, [h, f]) => s + f * e.cargas.get(h).p0[6], 0); return act.has(k) ? N > -1e-6 : N > 1e-6; }));
      if (sig.size === act.size && [...sig].every(i => act.has(i))) break; if (++it > 30) { aviso = 'Los tirantes no llegan a un estado estable de tracción.'; break; } act = sig;
    }
    const reacciones = (F, u, nod, Nc) => {
      const reac = new Map(); for (const n of m.nudos) if (n.ap.some(Boolean)) reac.set(n.id, [0, 0, 0, 0, 0, 0]);
      P.E.forEach((e, q) => { const fn = alNudoBr(F[q], e.br); for (const [lado, id] of [[0, e.b.i], [1, e.b.j]]) { const r = reac.get(id); if (!r) continue; for (let a = 0; a < 2; a++) { const v = [0, 1, 2].map(k => fn[6 * lado + 3 * a + k]); for (let k = 0; k < 3; k++) r[3 * a + k] += V.dot([e.R[0][k], e.R[1][k], e.R[2][k]], v); } } });
      if (Nc) { const g = kgPor(Nc, u); for (const [id, r] of reac) for (let k = 0; k < 3; k++) r[k] -= g[P.dof(id, k)]; } // la fuerza de cuerda N·Δ/L también llega al apoyo
      for (const [h, f] of c.t) for (const [id, v] of cg.get(h).nodal) { const r = reac.get(id); if (r) v.forEach((x, k) => { r[k] -= f * x; }); }
      for (const [id, v] of nod) { const r = reac.get(id); if (r) v.forEach((x, k) => { r[k] -= x; }); }
      return reac;
    };
    const F0 = fuerzas(c, u, act), reac0 = reacciones(F0, u, new Map());
    if (c.tipo !== 'ELU' || !EP.length) { if (aviso) avisos.push(`${c.nombre}: ${aviso}`); R.push({ ...c, u, F: F0, reac: reac0, activos: act, aviso }); continue; }
    // imperfección inicial (EN 1993-1-1 5.3.2): φ = φ0·αh·αm, hacia donde empujan las cargas horizontales; sin ellas, en X y en Y por separado
    const N0 = compr(F0), base = EP.filter((e, i) => [e.b.i, e.b.j].some(id => m.nudo(id).ap[2])).map(e => N0[EP.indexOf(e)]), media = base.reduce((a, b) => a + b, 0) / (base.length || 1), nm = Math.max(1, base.filter(v => v >= 0.5 * media && v > 0).length);
    const ah = Math.min(1, Math.max(2 / 3, 2 / Math.sqrt(Math.max(altura, 1e-3)))), am = Math.sqrt(0.5 * (1 + 1 / nm)), phi = ana.imp ? ah * am / 200 : 0;
    let H = [0, 0], Vt = 0; for (const r of reac0.values()) { H[0] -= r[0]; H[1] -= r[1]; Vt += Math.abs(r[2]); } const hh = Math.hypot(...H), dirs = !phi ? [null] : hh > 0.005 * Vt ? [[H[0] / hh, H[1] / hh, 0]] : [[1, 0, 0], [0, 1, 0]];
    const bc = new Float64Array(P.nd); for (const [h, f] of c.t) { const F = cg.get(h).F; for (let i = 0; i < P.nd; i++) bc[i] += f * F[i]; }
    for (const d of dirs) {
      const b = Float64Array.from(bc), nod = new Map(); let ui = u;
      if (d) { EP.forEach((e, i) => { const [arr, ab] = m.pos(e.b.j)[2] >= m.pos(e.b.i)[2] ? [e.b.j, e.b.i] : [e.b.i, e.b.j], f = phi * N0[i]; for (const [id, s] of [[arr, 1], [ab, -1]]) { for (let k = 0; k < 2; k++) b[P.dof(id, k)] += s * f * d[k]; const v = nod.get(id) || [0, 0, 0, 0, 0, 0]; v[0] += s * f * d[0]; v[1] += s * f * d[1]; nod.set(id, v); } }); ui = resolverB(b, act); }
      // αcr con los axiles de este caso, por iteración de potencias sobre K⁻¹·Kg; si es menor que 10, análisis P-Δ
      let F = d ? fuerzas(c, ui, act) : F0, Nc = compr(F), acr = Infinity, seg = false, av = aviso;
      { let x = Float64Array.from(ui), lam = 0; const nx = v => Math.sqrt(v.reduce((s, q) => s + q * q, 0)); x = new Float64Array(P.nd); for (const n of m.nudos) for (let k = 0; k < 2; k++) x[P.dof(n.id, k)] = n.z - Math.min(...zs) + 1; // arranca de un desplome proporcional a la altura
      for (let k = 0; k < 60; k++) { const y = resolverB(kgPor(Nc, x), act), l = nx(y) / (nx(x) || 1); if (Math.abs(l - lam) < 1e-4 * Math.abs(l) && k > 5) { lam = l; break; } lam = l; const s = nx(y) || 1; x = y.map(v => v / s); } const y = resolverB(kgPor(Nc, x), act); lam = y.reduce((s, v, i) => s + v * x[i], 0); if (lam > 1e-12) acr = 1 / lam; }
      if (ana.seg && acr < 10) {
        if (acr <= 1.05) av = (av ? av + ' ' : '') + `La estructura es inestable con estas cargas (αcr = ${acr.toFixed(2).replace('.', ',')}): se muestran los resultados en primer orden.`;
        else { let w = ui; for (let k = 0; k < 200; k++) { const kg = kgPor(Nc, w), n = resolverB(b.map((v, i) => v + kg[i]), act); let dif = 0, nn = 0; for (let i = 0; i < P.nd; i++) { dif = Math.max(dif, Math.abs(n[i] - w[i])); nn = Math.max(nn, Math.abs(n[i])); } w = n; if (dif <= 1e-9 * nn) break; } ui = w; F = fuerzas(c, ui, act); seg = true; }
      }
      const nombre = d && dirs.length > 1 ? `${c.nombre} · imperfección en ${d[0] ? 'X' : 'Y'}` : c.nombre, clave = d && dirs.length > 1 ? `${c.clave}${d[0] ? 'x' : 'y'}` : c.clave;
      if (av) avisos.push(`${nombre}: ${av}`); R.push({ ...c, clave, nombre, u: ui, F, reac: reacciones(F, ui, nod, seg ? Nc : null), activos: act, aviso: av, acr, segundo: seg, phi: d ? phi : 0, dirImp: d });
    }
  }
  /* Desplazamientos que provoca un giro unidad impuesto entre el nudo y el extremo de un tramo, en su giro local d (4 o 10: en el plano fuerte) */
  const zg = new Map(), giro = (e, d, act) => {
    const k = e.k * 12 + d; if (!zg.has(k)) { const b = new Float64Array(P.nd), f = alNudoBr(Float64Array.from({ length: 12 }, (_, i) => e.cd.K[i * 12 + d]), e.br); for (let i = 0; i < 4; i++) for (let g = 0; g < 3; g++) b[e.dofs[3 * i + g]] += V.dot([e.R[0][g], e.R[1][g], e.R[2][g]], [f[3 * i], f[3 * i + 1], f[3 * i + 2]]); zg.set(k, K.resolver(b)); }
    return corregir(Float64Array.from(zg.get(k)), act);
  };
  return { P, giro, casos: R, avisos, ana, ms: Math.round(performance.now() - t0), factorizaciones: 1 };
}
/* Opciones del análisis: imp, imperfecciones iniciales en ELU; seg, segundo orden (P-Δ) cuando αcr < 10 */
const ANA_DEF = () => ({ imp: 1, seg: 1 });
const validarAna = a => ({ imp: a && a.imp === 0 ? 0 : 1, seg: a && a.seg === 0 ? 0 : 1 });

/* ---------- Resultados a lo largo de una barra ---------- */
/* Movimientos de los extremos del tramo flexible, en ejes locales */
function movTramo(e, u) { const ul = new Float64Array(12); for (let i = 0; i < 4; i++) { const g = [0, 1, 2].map(q => u[e.dofs[3 * i + q]]); for (let a = 0; a < 3; a++) ul[3 * i + a] = V.dot(e.R[a], g); } return alTramo(ul, e.br); }
function _cargasCaso(e, caso) { const s = [], p = []; for (const [h, f] of caso.t) { const c = e.cargas.get(h); for (const g of c.segs) s.push({ a: g.a, b: g.b, q1: V.mul(g.q1, f), q2: V.mul(g.q2, f) }); for (const q of c.puntos) p.push({ x: q.x, P: V.mul(q.P, f) }); } return { s, p }; }
/* Esfuerzos en x (local): [N, Vy, Vz, T, My, Mz] */
function esfuerzosEn(e, F, cargas, x) {
  const f = [F[0], F[1], F[2]], mo = V.add([F[3], F[4], F[5]], V.cross([-x, 0, 0], f)), en = (r, v) => { f[0] += v[0]; f[1] += v[1]; f[2] += v[2]; const c = V.cross([r, 0, 0], v); mo[0] += c[0]; mo[1] += c[1]; mo[2] += c[2]; };
  for (const { a, b, q1, q2 } of cargas.s) { const c = Math.min(b, x); if (c <= a) continue; for (const g of [-1 / Math.sqrt(3), 1 / Math.sqrt(3)]) { const s = a + (c - a) * (g + 1) / 2, t = (s - a) / (b - a); en(s - x, V.mul(V.add(q1, V.mul(V.sub(q2, q1), t)), (c - a) / 2)); } }
  for (const { x: s, P } of cargas.p) if (s < x) en(s - x, P);
  return [-f[0], -f[1], -f[2], -mo[0], -mo[1], -mo[2]];
}
/* Estaciones, esfuerzos y desplazamientos locales de un tramo para un caso */
function diagramaTramo(R, e, caso, n = 24) {
  const F = caso.F[e.k], c = _cargasCaso(e, caso), xs = new Set(Array.from({ length: n + 1 }, (_, i) => e.L * i / n)); c.p.forEach(p => { xs.add(p.x); xs.add(Math.min(e.L, p.x + 1e-7)); }); if (e.va) e.va.cortes.forEach(x => xs.add(x)); // la puntual entra justo después de su posición
  const x = [...xs].sort((a, b) => a - b), S = x.map(v => esfuerzosEn(e, F, c, v)), um = movTramo(e, caso.u), ue = [[um[0], um[1], um[2]], [um[6], um[7], um[8]]];
  // flecha: dos integraciones de la curvatura, ajustadas a los desplazamientos de los extremos
  const v = [0], w = [0], kap = (s, x) => { if (e.tir) return [0, 0]; if (e.va) { const d = _defSec(e.va.en(x), s); return [d[5], -d[4]]; } const { EIy: a, EIz: b, EIyz: q = 0 } = e.c, D = a * b - q * q; return [(a * s[5] + q * s[4]) / D, (-q * s[5] - b * s[4]) / D]; }; let tv = 0, tw = 0;
  for (let i = 1; i < x.length; i++) {
    const h = x[i] - x[i - 1], [v0, w0] = kap(S[i - 1], x[i - 1]), [vm, wm] = h > 0 ? kap(esfuerzosEn(e, F, c, (x[i] + x[i - 1]) / 2), (x[i] + x[i - 1]) / 2) : [0, 0], [v1, w1] = kap(S[i], x[i]);
    v.push(v[i - 1] + tv * h + h * h * (v0 + 2 * vm) / 6); w.push(w[i - 1] + tw * h + h * h * (w0 + 2 * wm) / 6); tv += h * (v0 + 4 * vm + v1) / 6; tw += h * (w0 + 4 * wm + w1) / 6;
  }
  const L = e.L, d = x.map((s, i) => { const t = s / L; return [ue[0][0] + (ue[1][0] - ue[0][0]) * t, v[i] + ue[0][1] + (ue[1][1] - ue[0][1] - v[v.length - 1]) * t, w[i] + ue[0][2] + (ue[1][2] - ue[0][2] - w[w.length - 1]) * t]; });
  return { x, S, d };
}
/* Flecha de una barra completa: máxima separación de la deformada respecto a la recta que une sus extremos desplazados */
function flechaPieza(R, pz, caso) {
  const E = R.P.dePz.get(pz), pts = []; for (const e of E) { const g = diagramaTramo(R, e, caso); g.x.forEach((x, i) => pts.push({ s: e.o + x, d: [0, 1, 2].map(k => e.R[0][k] * g.d[i][0] + e.R[1][k] * g.d[i][1] + e.R[2][k] * g.d[i][2]) })); }
  const s0 = pts[0].s, L = pts[pts.length - 1].s - s0, a = pts[0].d, b = pts[pts.length - 1].d, ex = E[0].R[0]; let f = 0;
  for (const p of pts) { const r = V.sub(p.d, V.add(a, V.mul(V.sub(b, a), (p.s - s0) / L))), perp = V.sub(r, V.mul(ex, V.dot(r, ex))); f = Math.max(f, V.len(perp)); }
  return { f, L };
}
