/* Cálculo lineal de pórticos espaciales por el método de rigidez.
   Barras de Euler-Bernoulli con axil, flexión en sus dos planos y torsión, sin deformación por cortante salvo en los muros de hormigón.
   Los nudos enganchados a un muro (pantallas.js) siguen al de su eje como un cuerpo rígido: se eliminan del sistema, sin penalización.
   Articulaciones por condensación estática; apoyos en cualquier orientación por penalización; tirantes solo a tracción.
   Unidades: kN, m, rad. Esfuerzos de cada tramo en sus ejes locales; N positivo a tracción.
   Convenio: esfuerzos sobre la cara de normal +x de la sección. Con él, EIz·v'' = Mz y EIy·w'' = −My. */
'use strict';

/* Propiedades mecánicas en unidades del cálculo */
const NU = { acero: 0.3, hormigon: 0.2, aluminio: 0.3 };
function torsionJ(s) { // mm⁴, aproximadas: perfiles abiertos como suma de rectángulos, cerrados por Bredt
  const rect = (a, b) => { const t = Math.min(a, b), h = Math.max(a, b); return t ** 3 * h * (1 / 3 - 0.21 * t / h * (1 - t ** 4 / (12 * h ** 4))); };
  if (s.tipo === 'circ' || s.tipo === 'RED') return Math.PI * s.d ** 4 / 32;
  if (s.tipo === 'rect' || s.tipo === 'pant' || s.tipo === 'PLE') return s.tipo === 'PLE' ? rect(s.h, s.t) : rect(s.b, s.h);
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
  const Kc = new Float64Array(144); for (const i of a) for (const j of a) { let v = K[i * 12 + j]; for (let r = 0; r < n; r++) v -= K[i * 12 + b[r]] * X[r][j]; Kc[i * 12 + j] = Math.abs(v) < 1e-10 * Math.sqrt(K[i * 13] * K[j * 13]) ? 0 : v; /* lo que queda del redondeo no es rigidez */ }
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
  factorizar(diag0, nombre, giro = null) { /* giro(j, v, dj): rigidez con que se sujeta el movimiento v (v[j] = 1), que cuesta la energía dj, o 0 si no hay que sujetarlo */
    const { a, p, ptr, n } = this, d = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      const cj = ptr[j] - p[j];
      for (let i = p[j]; i < j; i++) { const ci = ptr[i] - p[i], m = Math.max(p[i], p[j]); let s = a[cj + i]; for (let r = m; r < i; r++) s -= a[ci + r] * a[cj + r]; a[cj + i] = s; }
      let dj = a[cj + j]; for (let r = p[j]; r < j; r++) { const g = a[cj + r]; a[cj + r] = g / d[r]; dj -= a[cj + r] * g; }
      const nula = !(dj > 1e-10 * diag0[j]); if (nula || (giro && dj < 1e-1 * diag0[j])) { /* también las casi nulas: en una planta fuera de escuadra por milésimas, el redondeo tapa un giro libre */
        const v = new Float64Array(n); v[j] = 1; if (giro) for (let t = j; t >= 0; t--) if (v[t]) { const ct = ptr[t] - p[t]; for (let r = p[t]; r < t; r++) v[r] -= a[ct + r] * v[t]; }
        const k = giro ? giro(j, v, nula ? 0 : dj) : 0; if (k > 0) dj = k; else if (nula) throw new ErrorMecanismo(nombre(j));
      }
      d[j] = dj; a[cj + j] = dj;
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
  const { esc, sop, mix } = esclavosPantalla(m), nn = m.nudos.length, idx = new Map(m.nudos.map((n, k) => [n.id, k])), man = id => idx.get(esc.has(id) ? esc.get(id).mae : id), orden = ordenNudos(nn, m.barras.map(b => [man(b.i), man(b.j)])), pos = new Int32Array(nn);
  orden.forEach((k, i) => { pos[k] = i; }); const dof = (id, c) => 6 * pos[idx.get(id)] + c;
  const piezas = m.piezas(), dePz = new Map(), cart = cartelasCalculo(m); const E = []; let nd = 6 * nn;
  // nudos a los que todas las barras llegan con rótula: nada puede tomar allí un momento, así que las rótulas están en el propio nudo, sin brazo hasta la cara. Se guardan las barras que le pasan torsión: [dirección, rigidez]
  const todas = new Map(); for (const b of m.barras) for (const [id, r] of [[b.i, b.ri], [b.j, b.rj]]) todas.set(id, (todas.get(id) ?? true) && (esTirante(b.sec) || !!r));
  const manda = new Set([...esc.values()].map(q => q.mae)), art = new Map(m.nudos.filter(n => todas.get(n.id) && !esc.has(n.id) && !manda.has(n.id) && !n.ap.slice(3).some(Boolean)).map(n => [n.id, []]));
  // tampoco hay brazo hasta la cara de un pilar que llega con rótula a ese nudo, aunque por él pase otra viga
  const pilArt = new Map(); for (const b of m.barras) if (encuentros(m).pilares.has(b.id)) for (const [id, r] of [[b.i, b.ri], [b.j, b.rj]]) pilArt.set(id, (pilArt.get(id) ?? true) && !!r);
  for (const z of piezas) {
    const tir = esTirante(z.sec), c = mecanica(z.sec); let o = 0; dePz.set(z.pz, []);
    for (const b of z.bs) {
      const A0 = m.pos(b.i), B = m.pos(b.j), L0 = V.len(V.sub(B, A0)); if (L0 < TOL) throw new Error(`La barra ${m.nombreBarra(b.id)} tiene un tramo de longitud nula.`);
      // la barra trabaja entre las caras de los nudos: brazos rígidos br en sus extremos. L, o y A son los del tramo flexible
      const br = brazos(m, b).map((v, l) => { const id = l ? b.j : b.i; return art.has(id) || ((l ? b.rj : b.ri) && pilArt.get(id)) ? 0 : v; }), L = L0 - br[0] - br[1], ej = ejesLocales(A0, B, b.giro), A = V.add(A0, V.mul(ej.x, br[0])), R = [ej.x, ej.y, ej.z], lib = tir ? [] : [...(b.ri ? [4, 5] : []), ...(b.rj ? [10, 11] : [])], va = perfilVariable(cart.get(z.pz), o + br[0], L, c, z.sec), Kf = va ? rigidezVariable(L, va) : rigidezLocal(L, c, tir), cd = condensar(Kf, lib); // va: con cartela, sección variable
      const e = { k: E.length, b, z, o: o + br[0], L, o0: o, L0, br, R, c, va, tir, cd, A, ej, dofs: [...[0, 1, 2, 3, 4, 5].map(q => dof(b.i, q)), ...[0, 1, 2, 3, 4, 5].map(q => dof(b.j, q))], cargas: new Map() };
      e.Kg = _aGlobal(br[0] || br[1] ? conBrazos(cd.K, br) : cd.K, R); e.Km = null; /* solo en las barras enganchadas a un muro */ e.dm = e.dofs; const q = [esc.get(b.i), esc.get(b.j)]; if (q[0] || q[1]) { e.Km = conLista(e.Kg, q.flatMap((v, l) => v ? _tiraPan(v.r, 6 * l) : [])); e.dm = [b.i, b.j].flatMap((id, l) => [0, 1, 2, 3, 4, 5].map(c => dof(q[l] ? q[l].mae : id, c))); } E.push(e); /* Km y dm: la rigidez, referida a los nudos que mandan */ dePz.get(z.pz).push(e); o += L0; if (!tir) for (const id of [b.i, b.j]) if (art.has(id)) art.get(id).push([ej.x, Kf[39]]);
      // extremos deslizantes: lo que se mueve cada uno respecto a su nudo, en cada dirección libre, es una incógnita más. d: su efecto en los extremos del tramo flexible; k: su rigidez con los nudos
      e.des = []; for (const lado of [0, 1]) for (const v of dirsDeslizante(m, b, lado)) { const d = new Float64Array(12); _loc(R, v).forEach((x, a) => { d[6 * lado + a] = x; }); e.des.push({ lado, v, d, dof: nd++, k: aNudos(e, _porVec(cd.K, d)) }); }
    }
  }
  return { m, nn, idx, pos, dof, E, dePz, nd, esc, sop, mix, art, libres: new Map(), ejes: [] };
}
const _porVec = (K, d) => { const o = new Float64Array(12); for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) o[i] += K[i * 12 + j] * d[j]; return o; }, _pto = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
/* Fuerzas en los extremos del tramo flexible (ejes locales), llevadas a los nudos de la barra, en globales */
function aNudos(e, f) { const p = alNudoBr(f, e.br), o = new Float64Array(12); for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) o[3 * i + k] = e.R[0][k] * p[3 * i] + e.R[1][k] * p[3 * i + 1] + e.R[2][k] * p[3 * i + 2]; return o; }
/* Brazos rígidos a lo largo del eje. H lleva el movimiento de los nudos a los extremos del tramo flexible: v' = v + θz·a, w' = w − θy·a al
   inicio y al revés al final. conBrazos: Hᵀ·K·H; alTramo: H·u; alNudoBr: Hᵀ·f (fuerzas del extremo del tramo, en el nudo) */
const _brz = br => [[1, 5, br[0]], [2, 4, -br[0]], [7, 11, -br[1]], [8, 10, br[1]]];
const conBrazos = (K, br) => conLista(K, _brz(br));
function conLista(K, h) { const G = Float64Array.from(K); for (const [i, j, a] of h) for (let r = 0; r < 12; r++) G[r * 12 + j] += a * G[r * 12 + i]; for (const [i, j, a] of h) for (let c = 0; c < 12; c++) G[j * 12 + c] += a * G[i * 12 + c]; return G; }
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
  const rigido = (e, s, Q) => { const fin = s > e.o + e.L / 2 /* un brazo puede pasar de medio tramo */; alNudo(fin ? e.b.j : e.b.i, [...Q, ...V.cross(V.mul(e.R[0], s - e.o0 - (fin ? e.L0 : 0)), Q)]); }; // carga sobre un brazo: al nudo, con su momento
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
  for (const e of E) { const c = e.cargas.get(h); c.p0 = e.cd.vec((e.va ? equivVariable(e.L, e.va, c.segs, c.puntos) : equivalentes(e.L, c.segs, c.puntos, e.tir)).map(v => -v)); const pn = alNudoBr(c.p0, e.br); for (let i = 0; i < 4; i++) { const g = [0, 1, 2].map(k => V.dot([e.R[0][k], e.R[1][k], e.R[2][k]], [pn[3 * i], pn[3 * i + 1], pn[3 * i + 2]])); g.forEach((v, k) => { F[e.dofs[3 * i + k]] -= v; }); } for (const q of e.des) F[q.dof] -= _pto(q.d, c.p0); }
  return { F, nodal };
}

/* Giros de un nudo al que todo llega con rótula: las barras solo lo retienen en su dirección, por torsión. Las demás direcciones, en las que no le llega ningún momento, se sujetan y se devuelven */
function sujetarGiros(K, d, T) {
  const perp = t => { const a = V.norm(V.cross(t, Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); return [a, V.cross(t, a)]; }, t = T.length && T[0][0], n = T.length && T.map(q => V.cross(t, q[0])).reduce((a, b) => V.len(b) > V.len(a) ? b : a), k = T.reduce((s, q) => s + q[1], 0) || 1;
  const L = !T.length ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : V.len(n) < TOL ? perp(t) : T.every(q => Math.abs(V.dot(V.norm(n), q[0])) < TOL) ? [V.norm(n)] : [];
  for (const v of L) for (let a = 0; a < 3; a++) for (let b = a; b < 3; b++) { const x = k * v[a] * v[b]; if (x) K.sumar(d(a), d(b), x); } return L;
}
/* Una viga entre dos nudos así puede girar sobre su eje, y también un pilar continuo con la base en rótula si todas sus vigas son articuladas. Si en ese movimiento no se desplaza nada, no es un
   mecanismo de la estructura: se sujeta, se guarda en P.ejes y, al resolver, se comprueba que ninguna carga lo mueve. v: el movimiento sin rigidez que aparece al factorizar la columna j. Devuelve el muelle, o 0 si es un mecanismo */
function giroEnEje(P, j, v, dj) {
  if (j >= 6 * P.nn) return 0; v = Float64Array.from(v); for (const q of P.ejes) { const w = q.v; if (!q.nz) { q.nz = []; w.forEach((x, i) => { if (x) q.nz.push(i); }); q.ww = _pto(w, w); } let c = 0; for (const i of q.nz) c += v[i] * w[i]; if (c) { c /= q.ww; for (const i of q.nz) v[i] -= c * w[i]; } } /* sin la parte de los giros ya sujetos, que taparía un desplazamiento */
  const q = soloGira(P, v, 1); if (!q || dj / q.g ** 2 > 1e-4 /* kN·m/rad: nada real es tan blando */) return 0; P.ejes.push({ v }); return 1e3 * (q.g / v[j]) ** 2;
}
/* ¿v es solo un giro? Al girar un pilar se mueven las caras donde se articulan las vigas: se admite el brazo (n veces). Devuelve el giro mayor y los nudos que giran */
function soloGira(P, v, n) {
  let g = 0, t = 0; for (let i = 0; i < v.length; i++) { if (i >= 6 * P.nn || i % 6 < 3) t = Math.max(t, Math.abs(v[i])); else g = Math.max(g, Math.abs(v[i])); }
  const ids = P.m.nudos.filter(q => [3, 4, 5].some(c => Math.abs(v[P.dof(q.id, c)]) > 0.01 * g)), gira = new Set(ids.map(q => q.id)), br = P.E.reduce((s, e) => Math.max(s, e.b.ri && gira.has(e.b.i) ? e.br[0] : 0, e.b.rj && gira.has(e.b.j) ? e.br[1] : 0), 0); /* brazo de las barras articuladas en los nudos que giran */ return t < (0.002 + n * br) * g && ids.some(q => !q.ap.some(Boolean)) ? { g, ids: ids.map(q => q.id) } : null;
}
/* Separa los giros encontrados para que cada uno tenga su muelle donde más gira y no mueva los muelles de los demás: así el muelle mide justo el momento que lo mueve */
function separarGiros(P) {
  const V = P.ejes.map(q => q.v), hecho = new Map(), mayor = v => { let m = 0, d = -1; for (let i = 3; i < 6 * P.nn; i += i % 6 === 5 ? 4 : 1) if (Math.abs(v[i]) > m) { m = Math.abs(v[i]); d = i; } return [m, d]; }, X = V.map(mayor); for (let s = 0; s < V.length; s++) {
    let m = 0, a = -1, d = -1; X.forEach((x, k) => { if (!hecho.has(k) && x[0] > m) { [m, d] = x; a = k; } }); if (a < 0) break;
    const p = V[a][d], w = V[a] = V[a].map(x => x / p); hecho.set(a, d); V.forEach((v, k) => { const c = v[d]; if (k !== a && c) { for (let i = 0; i < v.length; i++) v[i] -= c * w[i]; if (!hecho.has(k)) X[k] = mayor(v); } });
  }
  P.ejes = [...hecho].map(([k, d]) => { const v = V[k], q = soloGira(P, v, 2); return { v, d, k: 1e3, ids: q && q.ids, giro: q && (id => [3, 4, 5].map(c => v[P.dof(id, c)] / q.g)), f: q && 1e3 / q.g }; }); return P.ejes;
}

/* Ensambla y factoriza con un conjunto de tirantes activos */
function factorizar(P, activo, vuelta = 0) {
  const { E, nd, m, idx, pos, dof } = P, prim = Int32Array.from({ length: nd }, (_, j) => j);
  for (const e of E) { const mn = Math.min(...e.dm); for (const d of e.dm) prim[d] = Math.min(prim[d], 6 * Math.floor(mn / 6)); for (const q of e.des) prim[q.dof] = 6 * Math.floor(mn / 6); }
  for (let j = 0; j < nd; j++) prim[j] = Math.min(prim[j], 6 * Math.floor(j / 6));
  const K = new Perfil(prim);
  for (const e of E) { if (e.tir && !activo.has(e.k)) continue; const Km = e.Km || e.Kg; for (let i = 0; i < 12; i++) for (let j = i; j < 12; j++) { const v = Km[i * 12 + j]; if (v && !(e.dm[i] === e.dm[j] && i !== j)) K.sumar(e.dm[i], e.dm[j], v); else if (v) K.sumar(e.dm[i], e.dm[j], 2 * v); }
    e.des.forEach((q, n) => { const k = Float64Array.from(q.k); [e.b.i, e.b.j].forEach((id, l) => { const s = P.esc.get(id); if (s) for (const [i, j, a] of _tiraPan(s.r, 6 * l)) k[j] += a * k[i]; }); k.forEach((v, i) => { if (v) K.sumar(e.dm[i], q.dof, v); }); for (let r = 0; r <= n; r++) K.sumar(e.des[r].dof, q.dof, _pto(e.des[r].d, _porVec(e.cd.K, q.d))); });
  } // si los dos extremos siguen al mismo nudo, cada término cruzado cuenta dos veces
  let mx = 0; for (let j = 0; j < nd; j++) mx = Math.max(mx, K.diag(j)); if (!mx) throw new Error('La estructura no tiene barras.'); const big = mx * 1e8, nudo = j => m.nudos[[...idx.values()].find(k => pos[k] === Math.floor(j / 6))];
  // apoyos en sus ejes, y giros que ninguna barra retiene (nudos solo con barras articuladas o tirantes)
  for (const n of m.nudos) {
    const t = ejesApoyo(n.ej), d = c => dof(n.id, c), ap = n.ap, q = P.esc.get(n.id);
    for (let k = 0; k < 6; k++) if (ap[k]) { const v = t['xyz'[k % 3]], o = k < 3 ? 0 : 3; if (q) { const g = k < 3 ? [...v, ...V.cross(q.r, v)] : [0, 0, 0, ...v]; for (let a = 0; a < 6; a++) for (let b = a; b < 6; b++) if (g[a] * g[b]) K.sumar(dof(q.mae, a), dof(q.mae, b), big * g[a] * g[b]); continue; } for (let a = 0; a < 3; a++) for (let b = a; b < 3; b++) K.sumar(d(o + a), d(o + b), big * v[a] * v[b]); }
    if (P.art.has(n.id)) { P.libres.set(n.id, sujetarGiros(K, c => d(3 + c), P.art.get(n.id))); continue; }
    const suelto = !!q || !m.barras.some(b => b.i === n.id || b.j === n.id); for (let c = 0; c < 6; c++) if (K.diag(d(c)) < mx * 1e-12 && (c >= 3 || suelto)) K.sumar(d(c), d(c), big);
  }
  const antes = P.ejes.length; for (const q of P.ejes) K.sumar(q.d, q.d, q.k);
  const d0 = Float64Array.from({ length: nd }, (_, j) => K.diag(j)); for (const e of E) for (const q of e.des) d0[q.dof] = Math.max(d0[q.dof], e.c.EA / e.L); /* con una rótula en la otra punta, la rigidez propia de un corrimiento de través ya es cero: hay que compararla con la de la barra */
  const eje = ['desplazarse en X', 'desplazarse en Y', 'desplazarse en Z', 'girar alrededor de X', 'girar alrededor de Y', 'girar alrededor de Z'];
  const suelta = j => { const e = E.find(e => e.des.some(q => q.dof === j)), q = e.des.find(q => q.dof === j); return `La estructura es inestable: la barra ${m.nombreBarra(e.b.id)} puede desplazarse por su extremo deslizante de N${q.lado ? e.b.j : e.b.i} sin que nada lo impida. Sujétala por el otro extremo, que no puede deslizar en esa dirección, o haz que este sea una rótula.`; };
  const mecanismo = j => j >= 6 * P.nn ? suelta(j) : `La estructura es inestable: el nudo N${nudo(j).id} puede ${eje[j % 6]} sin que nada lo impida. Revisa los apoyos, las articulaciones y los arriostramientos.`; K.factorizar(d0, mecanismo, vuelta > 3 ? null : (j, v, dj) => giroEnEje(P, j, v, dj));
  if (P.ejes.length > antes) { const q = separarGiros(P).find(q => !q.ids); if (q) { let j = 0; q.v.forEach((x, i) => { if ((i >= 6 * P.nn || i % 6 < 3) && Math.abs(x) > Math.abs(q.v[j])) j = i; }); throw new ErrorMecanismo(mecanismo(j)); } return factorizar(P, activo, vuelta + 1); } /* otra vez, con cada giro libre sujeto en su sitio */
  if (!P.esc.size) return K;
  // las fuerzas de un nudo enganchado van al que manda, con su momento; después, su movimiento sale del de aquel
  const S = [...P.esc].map(([id, { mae, r }]) => ({ s: dof(id, 0), n: dof(mae, 0), r }));
  return { resolver: b => { const c = Float64Array.from(b); for (const { s, n, r } of S) { const f = [c[s], c[s + 1], c[s + 2]], mo = V.cross(r, f); for (let k = 0; k < 3; k++) { c[n + k] += f[k]; c[n + 3 + k] += c[s + 3 + k] + mo[k]; c[s + k] = c[s + 3 + k] = 0; } } const u = K.resolver(c); for (const { s, n, r } of S) { const g = V.cross([u[n + 3], u[n + 4], u[n + 5]], r); for (let k = 0; k < 3; k++) { u[s + k] = u[n + k] + g[k]; u[s + 3 + k] = u[n + 3 + k]; } } return u; } };
}

/* Resuelve hipótesis y combinaciones. casos: [{clave, nombre, tipo, t: [[hip, coef]]}] */
function calcularEstructura(m, casos) {
  const t0 = performance.now(), P = prepararCalculo(m), hips = [...new Set(casos.flatMap(c => c.t.map(x => x[0])))], cg = new Map(hips.map(h => [h, cargarHipotesis(P, h)])), avisos = [];
  const conBarra = new Set(m.barras.flatMap(b => [b.i, b.j])), aire = m.nudos.filter(n => !conBarra.has(n.id) && !P.esc.has(n.id) && hips.some(h => (cg.get(h).nodal.get(n.id) || []).some(v => Math.abs(v) > 1e-9))); if (aire.length) throw new Error(`Hay cargas en el aire: a ${aire.map(n => 'N' + n.id).join(', ')} no llega ninguna barra ni ningún muro. Bórralas o llévalas a la estructura.`);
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
  const ana = validarAna(m.ana), pil0 = tramosPilar(m), pil = new Set([...pil0, ...postesSobreViga(m, pil0)]), EP = P.E.filter(e => pil.has(e.b.id) && !e.tir), zs = EP.flatMap(e => [m.pos(e.b.i)[2], m.pos(e.b.j)[2]]), altura = zs.length ? Math.max(...zs) - Math.min(...zs) : 0;
  const compr = F => EP.map(e => Math.max(0, F[e.k][0])); // compresión al principio del tramo
  const kgPor = (Nc, x) => { const y = new Float64Array(P.nd); EP.forEach((e, i) => { const k = Nc[i] / e.L0; if (!k) return; const d = [0, 1, 2].map(c => x[e.dofs[6 + c]] - x[e.dofs[c]]); for (const q of e.des) for (let c = 0; c < 3; c++) d[c] += (q.lado ? 1 : -1) * q.v[c] * x[q.dof]; const t = V.mul(e.R[0], V.dot(d, e.R[0])), p = V.sub(d, t); for (let c = 0; c < 3; c++) { y[e.dofs[c]] -= k * p[c]; y[e.dofs[6 + c]] += k * p[c]; } for (const q of e.des) y[q.dof] += (q.lado ? 1 : -1) * k * V.dot(p, q.v); }); return y; };
  const horm = new Set(m.barras.filter(b => b.sec.mat === 'hormigon').flatMap(b => [b.i, b.j]));
  /* Red de seguridad: las reacciones tienen que cerrar con las cargas, en fuerza y en momento. Si no, la estructura es un mecanismo que la factorización no ha visto */
  const equilibrio = (c, reac, u, F) => {
    const carga = (id, l) => l.map(k => c.t.reduce((s, [h, x]) => s + x * cg.get(h).F[P.dof(id, k)], 0));
    for (const [id, L] of P.libres) { const M = carga(id, [3, 4, 5]); if (L.some(v => Math.abs(V.dot(v, M)) > 0.01 + 0.002 * V.len(M))) throw new Error(`La estructura es inestable: nada puede tomar el momento aplicado en N${id}, porque todas las barras llegan a él con rótula. Quita una de ellas o ese momento.`); }
    /* par con que una barra de acero articulada en la cara de otra la hace girar sobre su eje (media alma por su cortante): lo toma la unión, no es un momento sin dueño */
    const par = []; if (P.ejes.length) for (const e of P.E) for (const l of [0, 1]) { const id = l ? e.b.j : e.b.i; if (!e.br[l] || !(l ? e.b.rj : e.b.ri) || horm.has(id)) continue; const f = [0, 1, 2].map(k => -[0, 1, 2].reduce((s, a) => s + e.R[a][k] * F[e.k][6 * l + a], 0)); par.push([id, V.cross(V.mul(e.R[0], l ? -e.br[1] : e.br[0]), f)]); } const pares = q => par.reduce((B, [id, M]) => B + V.dot(q.giro(id), M), 0); let deUnion = 0;
    for (const q of P.ejes) { let T = 0; for (const id of q.ids) T += Math.hypot(...carga(id, [0, 1, 2])); const B = pares(q); deUnion += Math.abs(B); if (!(Math.abs(q.f * u[q.d] - B) < 0.001 + 0.002 * T)) throw new Error(`La estructura es inestable: la barra que va por ${q.ids.map(i => 'N' + i).slice(0, 4).join(', ')} puede girar sobre su eje, porque en sus extremos todo llega con rótula. Quita una de ellas o el momento que la hace girar.`); }
    const S = [0, 0, 0, 0, 0, 0], mas = (p, f) => { const M = V.cross(p, f); for (let k = 0; k < 3; k++) { S[k] += f[k]; S[3 + k] += f[3 + k] + M[k]; } return Math.hypot(f[0], f[1], f[2]); }; let T = 0, D = 1;
    for (const n of m.nudos) { const p = V.sub(m.pos(n.id), m.pos(m.nudos[0].id)), f = [0, 0, 0, 0, 0, 0]; for (const [h, x] of c.t) { const F = cg.get(h).F; for (let k = 0; k < 6; k++) f[k] += x * F[P.dof(n.id, k)]; } T += mas(p, f) + Math.hypot(f[3], f[4], f[5]); D = Math.max(D, V.len(p)); if (reac.has(n.id)) mas(p, reac.get(n.id)); }
    if (T > 1e-6 && (Math.hypot(S[0], S[1], S[2]) > 0.01 * T || Math.hypot(S[3], S[4], S[5]) > 0.01 * T * D + deUnion || !S.every(Number.isFinite) || u.some(v => !(Math.abs(v) < 100 * D)))) throw new Error('La estructura es inestable: las reacciones no cierran con las cargas. Revisa los apoyos, las rótulas y los extremos deslizantes.');
  };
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
      const lleva = (id, f) => { const q = P.sop.get(id); if (!q) return; const r = reac.get(q.id); f.forEach((x, k) => { r[k] += x; }); if (q.r) V.cross(q.r, f).forEach((x, k) => { r[3 + k] += x; }); }; // lo que llega a un nudo enganchado va al apoyo de su muro
      P.E.forEach((e, q) => { const fn = alNudoBr(F[q], e.br); for (const [lado, id] of [[0, e.b.i], [1, e.b.j]]) { if (!P.sop.has(id)) continue; const r = [0, 0, 0, 0, 0, 0]; for (let a = 0; a < 2; a++) { const v = [0, 1, 2].map(k => fn[6 * lado + 3 * a + k]); for (let k = 0; k < 3; k++) r[3 * a + k] += V.dot([e.R[0][k], e.R[1][k], e.R[2][k]], v); } lleva(id, r); } });
      if (Nc) { const g = kgPor(Nc, u); for (const id of P.sop.keys()) lleva(id, [0, 1, 2].map(k => -g[P.dof(id, k)]).concat(0, 0, 0)); } // la fuerza de cuerda N·Δ/L también llega al apoyo
      for (const [h, f] of c.t) for (const [id, v] of cg.get(h).nodal) lleva(id, v.map(x => -f * x));
      for (const [id, v] of nod) lleva(id, v.map(x => -x));
      for (const g of P.mix) { const S = [0, 0, 0, 0, 0, 0]; for (const a of g.A) { const f = reac.get(a.id), mo = V.cross(a.r, f); for (let k = 0; k < 3; k++) { S[k] += f[k]; S[3 + k] += f[3 + k] + mo[k]; } } for (const { id, f } of repartoApoyos(g, S)) reac.set(id, f); }
      return reac;
    };
    const F0 = fuerzas(c, u, act), reac0 = reacciones(F0, u, new Map()); equilibrio(c, reac0, u, F0);
    if (c.tipo !== 'ELU' || !EP.length) { if (aviso) avisos.push(`${c.nombre}: ${aviso}`); R.push({ ...c, u, F: F0, reac: reac0, activos: act, aviso }); continue; }
    // imperfección inicial (EN 1993-1-1 5.3.2): φ = φ0·αh·αm, hacia donde empujan las cargas horizontales; sin ellas, en X y en Y por separado
    const N0 = compr(F0), base = EP.filter((e, i) => [e.b.i, e.b.j].some(id => m.nudo(id).ap[2])).map(e => N0[EP.indexOf(e)]), media = base.reduce((a, b) => a + b, 0) / (base.length || 1), nm = Math.max(1, base.filter(v => v >= 0.5 * media && v > 0).length);
    const ah = Math.min(1, Math.max(2 / 3, 2 / Math.sqrt(Math.max(altura, 1e-3)))), am = Math.sqrt(0.5 * (1 + 1 / nm)), phi = ana.imp ? ah * am / 200 : 0;
    let H = [0, 0], Vt = 0; for (const r of reac0.values()) { H[0] -= r[0]; H[1] -= r[1]; Vt += Math.abs(r[2]); } const hh = Math.hypot(...H), dirs = !phi ? [null] : hh > 0.005 * Vt ? [[H[0] / hh, H[1] / hh, 0]] : [[1, 0, 0], [0, 1, 0]];
    const bc = new Float64Array(P.nd); for (const [h, f] of c.t) { const F = cg.get(h).F; for (let i = 0; i < P.nd; i++) bc[i] += f * F[i]; }
    for (const d of dirs) {
      const b = Float64Array.from(bc), nod = new Map(); let ui = u;
      if (d) { EP.forEach((e, i) => { const [arr, ab] = m.pos(e.b.j)[2] >= m.pos(e.b.i)[2] ? [e.b.j, e.b.i] : [e.b.i, e.b.j], f = phi * N0[i]; for (const [id, s] of [[arr, 1], [ab, -1]]) { for (let k = 0; k < 2; k++) b[P.dof(id, k)] += s * f * d[k]; const v = nod.get(id) || [0, 0, 0, 0, 0, 0]; v[0] += s * f * d[0]; v[1] += s * f * d[1]; nod.set(id, v); for (const q of e.des) if ((q.lado ? e.b.j : e.b.i) === id) b[q.dof] += s * f * V.dot(d, q.v); } }); ui = resolverB(b, act); }
      // αcr con los axiles de este caso, por iteración de potencias sobre K⁻¹·Kg; si es menor que 10, análisis P-Δ
      let F = d ? fuerzas(c, ui, act) : F0, Nc = compr(F), acr = Infinity, seg = false, av = aviso;
      { let x = Float64Array.from(ui), lam = 0; const nx = v => Math.sqrt(v.reduce((s, q) => s + q * q, 0)); x = new Float64Array(P.nd); for (const n of m.nudos) for (let k = 0; k < 2; k++) x[P.dof(n.id, k)] = n.z - Math.min(...zs) + 1; // arranca de un desplome proporcional a la altura
      for (let k = 0; k < 60; k++) { const y = resolverB(kgPor(Nc, x), act), l = nx(y) / (nx(x) || 1); if (Math.abs(l - lam) < 1e-4 * Math.abs(l) && k > 5) { lam = l; break; } lam = l; const s = nx(y) || 1; x = y.map(v => v / s); } const y = resolverB(kgPor(Nc, x), act); lam = y.reduce((s, v, i) => s + v * x[i], 0); if (lam > 1e-12) acr = 1 / lam; }
      if (ana.seg && acr < 10) {
        if (acr <= 1.05) av = (av ? av + ' ' : '') + `La estructura es inestable con estas cargas (αcr = ${acr.toFixed(2).replace('.', ',')}): se muestran los resultados en primer orden.`;
        else { let w = ui; for (let k = 0; k < 200; k++) { const kg = kgPor(Nc, w), n = resolverB(b.map((v, i) => v + kg[i]), act); let dif = 0, nn = 0; for (let i = 0; i < P.nd; i++) { dif = Math.max(dif, Math.abs(n[i] - w[i])); nn = Math.max(nn, Math.abs(n[i])); } w = n; if (dif <= 1e-9 * nn) break; } ui = w; F = fuerzas(c, ui, act); seg = true; }
      }
      const nombre = d && dirs.length > 1 ? `${c.nombre} · imperfección en ${d[0] ? 'X' : 'Y'}` : c.nombre, clave = d && dirs.length > 1 ? `${c.clave}${d[0] ? 'x' : 'y'}` : c.clave;
      if (av) avisos.push(`${nombre}: ${av}`); R.push({ ...c, clave, nombre, u: ui, F, reac: reacciones(F, ui, nod, seg ? Nc : null), activos: act, aviso: av, acr, segundo: seg, phi: d ? phi : 0, dirImp: d, N0, Nc: seg ? Nc : null });
    }
  }
  /* Desplazamientos que provoca un giro unidad impuesto entre el nudo y el extremo de un tramo, en su giro local d (4 o 10: en el plano fuerte) */
  const zg = new Map(), giro = (e, d, act) => {
    const k = e.k * 12 + d; if (!zg.has(k)) { const b = new Float64Array(P.nd), f = alNudoBr(Float64Array.from({ length: 12 }, (_, i) => e.cd.K[i * 12 + d]), e.br); for (let i = 0; i < 4; i++) for (let g = 0; g < 3; g++) b[e.dofs[3 * i + g]] += V.dot([e.R[0][g], e.R[1][g], e.R[2][g]], [f[3 * i], f[3 * i + 1], f[3 * i + 2]]); for (const q of e.des) b[q.dof] += _pto(q.d, Float64Array.from({ length: 12 }, (_, i) => e.cd.K[i * 12 + d])); zg.set(k, K.resolver(b)); }
    return corregir(Float64Array.from(zg.get(k)), act);
  };
  /* Lo que un pilar añade a la fuerza sobre su nudo por estar desplomado y, en segundo orden, desplazado: no está en sus esfuerzos. En kN y ejes globales */
  const iEP = new Map(EP.map((e, i) => [e.k, i])), cuerda = (c, e, lado) => {
    const i = iEP.get(e.k), o = [0, 0, 0]; if (i === undefined || !c.N0) return o; const s = lado ? 1 : -1;
    if (c.Nc) { const k = c.Nc[i] / e.L0, d = [0, 1, 2].map(a => c.u[e.dofs[6 + a]] - c.u[e.dofs[a]]); for (const q of e.des) for (let a = 0; a < 3; a++) d[a] += (q.lado ? 1 : -1) * q.v[a] * c.u[q.dof]; const t = V.dot(d, e.R[0]); for (let a = 0; a < 3; a++) o[a] += s * k * (d[a] - t * e.R[0][a]); }
    if (c.dirImp) { const arr = m.pos(e.b.j)[2] >= m.pos(e.b.i)[2] ? 1 : 0, f = (arr === lado ? 1 : -1) * c.phi * c.N0[i]; for (let a = 0; a < 3; a++) o[a] += f * c.dirImp[a]; } return o;
  };
  /* Un movimiento de medio metro no es una deformación: la estructura está suelta o le falta casi toda la sección. No se para el cálculo, porque también pasa al tantear con un perfil pequeño */
  { const D = Math.max(1, ...m.nudos.map(n => V.len(V.sub(m.pos(n.id), m.pos(m.nudos[0].id))))); let w = null; for (const c of R) for (const n of m.nudos) for (let k = 0; k < 3; k++) { const t = Math.abs(c.u[P.dof(n.id, k)]); if (!w || t > w.t) w = { t, n: n.id, k, c: c.nombre }; }
    if (w && w.t > Math.min(0.5, D / 20)) avisos.unshift(`La estructura está casi suelta: N${w.n} se desplazaría ${_fx(w.t, 2)} m en ${'XYZ'[w.k]} (${w.c}). Revisa los arriostramientos, las rótulas y los perfiles antes de usar estos resultados.`); }
  return { P, giro, cuerda, casos: R, avisos, ana, ms: Math.round(performance.now() - t0), factorizaciones: 1 };
}
/* Opciones del análisis: imp, imperfecciones iniciales en ELU; seg, segundo orden (P-Δ) cuando αcr < 10 */
const ANA_DEF = () => ({ imp: 1, seg: 1 });
const validarAna = a => ({ imp: a && a.imp === 0 ? 0 : 1, seg: a && a.seg === 0 ? 0 : 1 });

/* ---------- Resultados a lo largo de una barra ---------- */
/* Movimientos de los extremos del tramo flexible, en ejes locales */
function movTramo(e, u) { const ul = new Float64Array(12); for (let i = 0; i < 4; i++) { const g = [0, 1, 2].map(q => u[e.dofs[3 * i + q]]); for (let a = 0; a < 3; a++) ul[3 * i + a] = V.dot(e.R[a], g); } const o = alTramo(ul, e.br); for (const q of e.des) for (let i = 0; i < 12; i++) o[i] += q.d[i] * u[q.dof]; return o; }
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
  const v = [0], w = [0], kap = (s, x) => { if (e.tir) return [0, 0]; if (e.va) { const d = _defSec(e.va.en(x), s); return [d[5], -d[4]]; } const { EIy: a, EIz: b, EIyz: q = 0 } = e.c, D = a * b - q * q; return [(a * s[5] + q * s[4]) / D, (-q * s[5] - b * s[4]) / D]; }; let tv = 0, tw = 0; const cor = e.va && e.va.cortante, gam = s => { const d = _defSec(e.va.en(0), s); return [d[1], d[2]]; };
  for (let i = 1; i < x.length; i++) {
    const h = x[i] - x[i - 1], [v0, w0] = kap(S[i - 1], x[i - 1]), [vm, wm] = h > 0 ? kap(esfuerzosEn(e, F, c, (x[i] + x[i - 1]) / 2), (x[i] + x[i - 1]) / 2) : [0, 0], [v1, w1] = kap(S[i], x[i]);
    const g = cor && h > 0 ? [S[i - 1], esfuerzosEn(e, F, c, (x[i] + x[i - 1]) / 2), S[i]].map(gam) : null, q = k => g ? h * (g[0][k] + 4 * g[1][k] + g[2][k]) / 6 : 0; // lo que añade el cortante
    v.push(v[i - 1] + tv * h + h * h * (v0 + 2 * vm) / 6 + q(0)); w.push(w[i - 1] + tw * h + h * h * (w0 + 2 * wm) / 6 + q(1)); tv += h * (v0 + 4 * vm + v1) / 6; tw += h * (w0 + 4 * wm + w1) / 6;
  }
  const L = e.L, d = x.map((s, i) => { const t = s / L; return [ue[0][0] + (ue[1][0] - ue[0][0]) * t, v[i] + ue[0][1] + (ue[1][1] - ue[0][1] - v[v.length - 1]) * t, w[i] + ue[0][2] + (ue[1][2] - ue[0][2] - w[w.length - 1]) * t]; });
  return { x, S, d };
}
