/* Deformada: flecha de cada barra entre sus apoyos y punto de la estructura que más se mueve */
'use strict';
/* Deformada de una barra completa en un caso: [{ s: distancia a su inicio, d: desplazamiento en ejes globales }] */
function puntosPieza(R, pz, caso, n) {
  return R.P.dePz.get(pz).flatMap(e => { const g = diagramaTramo(R, e, caso, n); return g.x.map((x, i) => ({ s: e.o + x, d: [0, 1, 2].map(k => e.R[0][k] * g.d[i][0] + e.R[1][k] * g.d[i][1] + e.R[2][k] * g.d[i][2]) })); });
}
/* Flecha de una barra: separación de su deformada respecto a la recta que une los apoyos de cada vano ya desplazados o, en un voladizo, respecto a la tangente en su apoyo (con L, el doble del vuelo).
   pts: [{ s, y, z }] en los ejes locales, con el que mira hacia abajo cambiado de signo: en una viga, lo que baja sale negativo; f, L y x: flecha, luz y posición en el vano peor, el de mayor f/L. Todo en m */
function flechaPieza(R, pz, caso, C = contextoAcero(R.P.m)) {
  const E = R.P.dePz.get(pz), P = puntosPieza(R, pz, caso), { x: ex, y: y0, z: z0 } = E[0].ej, [ey, ez] = [y0, z0].map(v => v[2] < -0.1 ? V.mul(v, -1) : v), V0 = C.vanos || (C.vanos = new Map()); if (!V0.has(pz)) V0.set(pz, tramosFlecha(C, E[0].z, E)); const vanos = V0.get(pz).map(t => ({ ...t, vol: esVoladizo(t, E, caso) })), pts = []; let w = null;
  for (const t of vanos) {
    const l = P.filter(q => q.s >= t.s0 - 1e-6 && q.s <= t.s1 + 1e-6); if (l.length < 2) continue; const a = l[0], b = l[l.length - 1], Lt = b.s - a.s, fijo = t.vol < 0 ? b : a, g = t.vol && [3, 4, 5].map(k => caso.u[R.P.dof((t.vol < 0 ? t.b : t.a).id, k)]);
    const o = { ...t, f: 0, L: t.vol ? 2 * Lt : Lt, x: a.s };
    for (const q of l) { const r = V.sub(q.d, V.add(fijo.d, t.vol ? V.cross(g, V.mul(ex, q.s - fijo.s)) : V.mul(V.sub(b.d, a.d), (q.s - a.s) / Lt))), y = V.dot(r, ey), z = V.dot(r, ez), f = Math.hypot(y, z); pts.push({ s: q.s, y, z }); if (f > o.f) { o.f = f; o.x = q.s; } }
    if (!w || o.f / o.L > w.f / w.L) w = o;
  }
  return { ...(w || { f: 0, L: 1, x: 0, vol: 0 }), pts, vanos };
}
/* Punto que más se mueve en un caso: { m, n } si es un nudo o { m, b, s } si está dentro de una barra. D: deformada de cada tramo; veN y veB: qué nudos y barras cuentan */
function puntoMaximo(R, caso, D, veN = () => true, veB = () => true) {
  const r = { m: 0, n: null }, q = { m: 0 }; for (const { id } of R.P.m.nudos) if (veN(id)) { const d = V.len([0, 1, 2].map(k => caso.u[R.P.dof(id, k)])); if (d > r.m) { r.m = d; r.n = id; } }
  R.P.E.forEach((e, i) => { if (!e.tir && veB(e.z.id)) D[i].d.forEach((v, j) => { const d = V.len(v); if (d > q.m) Object.assign(q, { m: d, b: e.z.id, s: e.o + D[i].x[j], i, j }); }); });
  return q.m > 1.001 * r.m + 1e-9 ? q : r;
}
/* Combinación de servicio que más desplaza la estructura: la que se enseña con una envolvente, que no tiene una deformada única */
function casoMasDeformado(R) {
  const S = R.casos.filter(c => c.tipo === 'ELS característica'); let w = null, m = -1;
  for (const c of S.length ? S : R.casos) { const d = puntoMaximo(R, c, R.P.E.map(e => diagramaTramo(R, e, c, 8))).m; if (d > m) { m = d; w = c; } }
  return w;
}
