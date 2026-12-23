/* Vistas según un plano definido por tres nudos: datos guardados en la obra y orientación de la cámara */
'use strict';
const VISTAS_MAX = 100;
/* [{id, n: tres nudos, inv?: 1 si se mira por el otro lado, nom?: nombre puesto por el usuario}] */
function validarVistas(l, hay) {
  const ids = new Set(), o = [];
  for (const v of Array.isArray(l) ? l : []) {
    if (o.length >= VISTAS_MAX) break;
    if (!v || !Number.isInteger(v.id) || v.id < 1 || ids.has(v.id) || !Array.isArray(v.n) || v.n.length !== 3 || new Set(v.n).size !== 3 || !v.n.every(i => hay.has(i))) continue;
    const nom = typeof v.nom === 'string' ? v.nom.trim().slice(0, 60) : ''; ids.add(v.id); o.push({ id: v.id, n: [...v.n], ...(v.inv ? { inv: 1 } : {}), ...(nom ? { nom } : {}) });
  }
  return o;
}
/* Tres nudos del conjunto que definen su plano, lo más separados posible, o null si están en línea o no caben en un mismo plano */
function tresNudos(m, ids) {
  const l = [...ids]; if (l.length < 3) return null;
  const lejos = f => l.reduce((q, i) => f(i) > f(q) + 1e-9 ? i : q), A = m.pos(l[0]), b = lejos(i => V.len(V.sub(m.pos(i), A))), u = V.sub(m.pos(b), A), c = lejos(i => V.len(V.cross(u, V.sub(m.pos(i), A)))), t = l.length === 3 ? l : [l[0], b, c];
  const pl = m.planoDe(t); return pl && l.every(i => Math.abs(V.dot(V.sub(m.pos(i), pl.p), pl.n)) < 2 * TOL) ? t : null;
}
const mismoPlano = (a, b) => V.len(V.cross(a.n, b.n)) < 1e-4 && Math.abs(V.dot(V.sub(b.p, a.p), a.n)) < 2 * TOL;
/* Eje perpendicular al plano (0, 1 o 2), o -1 si el plano no es paralelo a los ejes. Con t mayor admite una pendiente inapreciable */
const ejeDePlano = (n, t = 1e-9) => n.findIndex(v => Math.abs(v) > 1 - t);
/* Cámara de frente al plano, con el mismo criterio que Planta y los alzados: lo inclinado se mira desde arriba, y lo vertical, con X (o Y) hacia la derecha */
function miraPlano(n, inv) {
  let s; if (Math.abs(n[2]) > 1e-3) s = Math.sign(n[2]); else { const r = [-n[1], n[0]]; s = Math.sign(Math.abs(r[0]) > Math.abs(r[1]) - 1e-9 ? r[0] : r[1]) || 1; }
  const k = V.mul(n, inv ? -s : s), h = Math.hypot(k[0], k[1]), g = 180 / Math.PI;
  return h < 1e-3 ? { n: k, yaw: -90, pitch: k[2] > 0 ? 90 : -90 } : { n: k, yaw: Math.atan2(k[1], k[0]) * g, pitch: Math.atan2(k[2], h) * g };
}
/* Ejes de dibujo en un plano cualquiera: u horizontal y v hacia arriba, vistos de frente */
function ejesPlano({ p, n }) { const h = [-n[1], n[0], 0], u = V.norm(V.len(h) < 1e-3 ? V.sub([1, 0, 0], V.mul(n, n[0])) : h); return { p, n, u, v: V.cross(n, u) }; }
function nombrePlano(m, v) {
  if (v.nom) return v.nom; const pl = m.planoDe(v.n); if (!pl) return ''; const k = ejeDePlano(pl.n, 1e-7);
  return k >= 0 ? `${k === 2 ? 'Planta' : 'Alzado'} ${'XYZ'[k]} = ${_fx(Math.abs(pl.p[k]) < 5e-3 ? 0 : pl.p[k])} m` : `${Math.abs(pl.n[2]) < 1e-3 ? 'Vertical' : 'Inclinado'} ${v.n.map(i => 'N' + i).join('-')}`;
}
