/* Pantallas (muros) de hormigón: geometría y enganche de las demás barras.
   Un muro es una barra vertical de sección {mat: 'hormigon', tipo: 'pant', b: espesor, h: largo}; su alto es el de la barra. Se calcula como un pilar muy ancho, con deformación por cortante.
   Todo nudo que cae dentro de su planta y entre sus cotas está enganchado: se mueve como un cuerpo rígido con el nudo del eje que hay a su misma altura. Ese nudo lo pone el programa si no existe
   (n.au = 1) y lo quita cuando deja de hacer falta. Los muros que se tocan (en L, en T, en U o en cajón) quedan unidas entre sí en todos esos niveles, y en otros intermedios para que trabajen como una sola sección */
'use strict';
const esPantalla = s => s.mat === 'hormigon' && s.tipo === 'pant', PASO_PAN = 1; // PASO_PAN: distancia máxima en m entre las uniones de dos pantallas que se tocan

/* [{b: primer tramo, z: barra completa, c: centro en planta, u: dirección del largo, v: del espesor, hl y he: medio largo y medio espesor en m, z0, z1, eje: nudos de su eje}] */
function pantallas(m) {
  const k = 'pantallas'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const W = [];
  if (m.barras.some(b => esPantalla(b.sec))) for (const z of m.piezas()) {
    if (!esPantalla(z.sec)) continue; const a = m.pos(z.i), b = m.pos(z.j); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > TOL || Math.abs(a[2] - b[2]) < TOL) continue;
    const e = ejesLocales(a, b, z.giro); W.push({ b: z.bs[0], z, c: a, u: e.z, v: e.y, hl: z.sec.h / 2000, he: z.sec.b / 2000, z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]), pie: a[2] < b[2] ? z.i : z.j, eje: new Set(z.bs.flatMap(q => [q.i, q.j])) });
  }
  if (m._memo) m._memo.set(k, W); return W;
}
const enPlantaPan = (w, p, t = 2 * TOL) => { const d = V.sub(p, w.c); return Math.abs(V.dot(d, w.u)) <= w.hl + t && Math.abs(V.dot(d, w.v)) <= w.he + t; };
const enCotaPan = (w, z) => z >= w.z0 - TOL && z <= w.z1 + TOL;
const dentroPantalla = (w, p) => enCotaPan(w, p[2]) && enPlantaPan(w, p);
const pantallaEn = (m, p) => pantallas(m).find(w => dentroPantalla(w, p)) || null;
/* Esquinas de la planta, en orden */
const esquinasPan = (w, z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = V.add(w.c, V.add(V.mul(w.u, a * w.hl), V.mul(w.v, b * w.he))); return [p[0], p[1], z === undefined ? w.z0 : z]; });
/* ¿Se tocan en planta? Separación de sus rectángulos en las cuatro direcciones de sus lados */
function tocanPlanta(a, b, t = 2 * TOL) {
  const d = V.sub(b.c, a.c); return [a.u, a.v, b.u, b.v].every(n => { const r = w => w.hl * Math.abs(V.dot(w.u, n)) + w.he * Math.abs(V.dot(w.v, n)); return Math.abs(V.dot(d, n)) <= r(a) + r(b) + t; });
}
const tocanPan = (a, b) => Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > TOL && tocanPlanta(a, b);

/* Nudos del eje de los muros: pone los que faltan a la altura de lo que se engancha y quita los suyos que sobran. Se llama al cerrar cada cambio */
function revisarPantallas(m) {
  if (!m.nudos.some(n => n.au) && !m.barras.some(b => esPantalla(b.sec))) return;
  const W = pantallas(m), en = new Map(); for (const b of m.barras) for (const id of [b.i, b.j]) { if (!en.has(id)) en.set(id, []); en.get(id).push(b); }
  const usado = new Set([...m.planos.flatMap(p => p.cont), ...m.vistas.flatMap(v => v.n), ...m.cargas.filter(c => c.n).map(c => c.n)]), deEje = new Map(); W.forEach(w => w.eje.forEach(id => deEje.set(id, w)));
  const nada = new Set(); for (const n of [...m.nudos]) if (n.au) { const w = deEje.get(n.id), l = en.get(n.id) || []; if (l.length !== 2 || l[0].pz !== l[1].pz || n.ap.some(Boolean) || usado.has(n.id)) delete n.au; /* ya es un nudo como los demás */ else if (!w) { m.quitarIntermedio(n.id); nada.add(n.id); } }
  const cerca = (l, z) => l.some(x => Math.abs(x - z) < TOL), suma = (l, z) => { if (!cerca(l, z)) l.push(z); }; // cotas que necesita cada pantalla
  const conCarga = new Set(m.cargas.filter(c => c.n).map(c => c.n)); /* una carga cogida al muro donde no llega ninguna barra también necesita su nudo en el eje */
  for (const w of W) { w.cotas = []; for (const n of m.nudos) if (!n.au && (w.eje.has(n.id) || ((en.has(n.id) || conCarga.has(n.id)) && dentroPantalla(w, [n.x, n.y, n.z])))) suma(w.cotas, n.z); }
  const G = W.map(w => [w]); for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) if (tocanPan(W[i], W[j])) { const a = G.find(g => g.includes(W[i])), b = G.find(g => g.includes(W[j])); if (a !== b) { a.push(...b.splice(0)); } }
  for (const g of G) if (g.length > 1) { // las que se tocan comparten todas las cotas, con otras en medio
    const l = []; g.forEach(w => w.cotas.forEach(z => suma(l, z))); l.sort((a, b) => a - b); const todas = [...l]; for (let k = 1; k < l.length; k++) { const n = Math.ceil((l[k] - l[k - 1]) / PASO_PAN - 1e-6); for (let q = 1; q < n; q++) todas.push(l[k - 1] + (l[k] - l[k - 1]) * q / n); }
    for (const w of g) for (const z of todas) if (enCotaPan(w, z)) suma(w.cotas, z);
  }
  for (const w of W) {
    for (const id of w.eje) { const n = m.nudo(id); if (n.au && !cerca(w.cotas, n.z)) { m.quitarIntermedio(id); nada.add(id); } }
    for (const z of w.cotas) {
      const t = m.barras.find(b => b.pz === w.z.pz && Math.min(m.nudo(b.i).z, m.nudo(b.j).z) < z - TOL && Math.max(m.nudo(b.i).z, m.nudo(b.j).z) > z + TOL); if (!t) continue;
      const p = [w.c[0], w.c[1], z], ya = m.nudoEn(p), n = m.crearNudo(p); if (!ya) n.au = 1; m.partir(t, n.id);
    }
  }
  if (nada.size) m.nudos = m.nudos.filter(n => !nada.has(n.id));
}

/* Grupos de nudos que se mueven juntos: {de: Map(nudo → grupo), lista: [{ids, W, z, mae}]}. Un grupo por nivel y conjunto de pantallas que se tocan */
function enganches(m) {
  const k = 'enganches'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const W = pantallas(m), R = { de: new Map(), lista: [] };
  if (W.length) {
    const den = []; for (const n of m.nudos) { const p = [n.x, n.y, n.z], ws = W.filter(w => dentroPantalla(w, p)); if (ws.length) den.push({ n, ws }); } den.sort((a, b) => a.n.z - b.n.z);
    for (let i = 0; i < den.length;) {
      let j = i + 1; while (j < den.length && den[j].n.z - den[j - 1].n.z < TOL) j++; const l = den.slice(i, j), z = l[0].n.z; i = j;
      const g = W.filter(w => enCotaPan(w, z)).map(w => [w]); for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) if (g[a].some(x => g[b].some(y => tocanPlanta(x, y)))) { g[a].push(...g[b]); g.splice(b, 1); b = a; }
      for (const ws of g) { const ids = l.filter(q => q.ws.some(w => ws.includes(w))).map(q => q.n); if (!ids.length) continue; const nota = n => (n.ap.every(Boolean) ? 4 : n.ap.some(Boolean) ? 2 : 0) + (ws.some(w => w.eje.has(n.id)) ? 1 : 0), mae = ids.reduce((a, b) => nota(b) > nota(a) || (nota(b) === nota(a) && b.id < a.id) ? b : a), G = { ids: ids.map(n => n.id), W: ws, z, mae: mae.id }; R.lista.push(G); G.ids.forEach(id => R.de.set(id, G)); }
    }
  }
  if (m._memo) m._memo.set(k, R); return R;
}
/* Coacciones de un nudo para saber si sujeta a una barra: el muro la sujeta en todo */
const apoyoDe = (m, id) => enganches(m).de.has(id) ? APOYOS.empotrado.gdl : m.nudo(id).ap;
/* Para el cálculo: esc, Map(nudo → {mae, r}) de los que siguen a otro, con r de aquel a este; sop, Map(nudo → {id, r}) con el apoyo que recibe lo que llega a cada nudo; mix, grupos con varios apoyos que no son todos empotrados.
   Un nudo empotrado no sigue a nadie: ya está quieto */
function esclavosPantalla(m) {
  const esc = new Map(), sop = new Map(), mix = [], fijo = n => n.ap.every(Boolean), con = n => n.ap.some(Boolean); for (const n of m.nudos) if (con(n)) sop.set(n.id, { id: n.id, r: null });
  for (const g of enganches(m).lista) {
    if (g.ids.length < 2) continue; const N = g.ids.map(i => m.nudo(i)), F = N.filter(fijo), A = N.filter(con), suyo = (n, l) => { const p = m.pos(n.id), ws = g.W.filter(w => dentroPantalla(w, p)), q = l.filter(a => ws.some(w => w.eje.has(a.id))); return (q.length ? q : l).reduce((a, b) => V.len(V.sub(m.pos(b.id), p)) < V.len(V.sub(m.pos(a.id), p)) - 1e-9 ? b : a); };
    for (const n of N) { if (n.id !== g.mae && !fijo(n)) { const q = F.length ? suyo(n, F).id : g.mae; esc.set(n.id, { mae: q, r: V.sub(m.pos(n.id), m.pos(q)) }); } if (!con(n) && A.length) { const q = suyo(n, F.length ? F : A).id; sop.set(n.id, { id: q, r: V.sub(m.pos(n.id), m.pos(q)) }); } }
    if (F.length) for (const n of A) if (!fijo(n)) { const q = suyo(n, F).id; sop.set(n.id, { id: q, r: V.sub(m.pos(n.id), m.pos(q)) }); } // al lado de un empotramiento, los demás apoyos no reciben nada
    if (A.length > 1 && !F.length) mix.push({ O: m.pos(g.mae), A: A.map(n => ({ id: n.id, r: V.sub(m.pos(n.id), m.pos(g.mae)), ap: n.ap, t: ejesApoyo(n.ej) })) });
  }
  return { esc, sop, mix };
}
/* Lo que los movimientos del nudo que manda aportan a los dos extremos de una barra: [[grado del extremo, grado del que manda, brazo]], porque u = u₀ + θ × r */
const _tiraPan = (r, o) => [[o, o + 4, r[2]], [o, o + 5, -r[1]], [o + 1, o + 5, r[0]], [o + 1, o + 3, -r[2]], [o + 2, o + 3, r[1]], [o + 2, o + 4, -r[0]]];
/* Reparte entre varios apoyos de un mismo grupo la fuerza total S (en O), como muelles iguales en lo que cada uno impide */
function repartoApoyos({ A }, S) {
  const filas = A.flatMap((a, i) => a.ap.map((v, k) => { if (!v) return null; const d = a.t['xyz'[k % 3]]; return { i, k, d, g: k < 3 ? [...d, ...V.cross(a.r, d)] : [0, 0, 0, ...d] }; }).filter(Boolean)), K = Array.from({ length: 6 }, (_, p) => Array.from({ length: 6 }, (_, q) => filas.reduce((s, f) => s + f.g[p] * f.g[q], p === q ? 1e-7 : 0)));
  const X = _inversa(K).map(f => f.reduce((s, v, q) => s + v * S[q], 0)), R = A.map(a => ({ id: a.id, f: [0, 0, 0, 0, 0, 0] })); for (const f of filas) { const v = f.g.reduce((s, x, q) => s + x * X[q], 0), o = f.k < 3 ? 0 : 3; for (let q = 0; q < 3; q++) R[f.i].f[o + q] += v * f.d[q]; } return R;
}

/* ---------- Avisos ---------- */
function avisosPantallas(m) {
  const R = avisosPilarMuro(m), W = pantallas(m); if (!W.length) return R; const nom = b => m.nombreBarra(b.id), E = pilaresEnMuro(m), at = new Set(E.map(q => q.z.pz + '/' + q.w.z.pz)), pies = new Set(E.flatMap(q => q.z.bs.flatMap(b => [b.i, b.j])));
  for (const b of m.barras) {
    if (esTirante(b.sec) || esPantalla(b.sec)) continue; const A = m.pos(b.i), B = m.pos(b.j), d = V.sub(B, A);
    for (const w of W) { // trozo de la barra que queda por dentro
      if (dentroPantalla(w, A) || dentroPantalla(w, B)) continue; let t0 = 0, t1 = 1; const q = V.sub(A, w.c);
      for (const [p, v, h] of [[V.dot(q, w.u), V.dot(d, w.u), w.hl], [V.dot(q, w.v), V.dot(d, w.v), w.he], [A[2] - (w.z0 + w.z1) / 2, d[2], (w.z1 - w.z0) / 2]]) { if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h - 5 * TOL) t1 = -1; } else { const a = (-h - p) / v, c = (h - p) / v; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); } }
      if ((t1 - t0) * V.len(d) < 10 * TOL || at.has(b.pz + '/' + w.z.pz)) continue; at.add(b.pz + '/' + w.z.pz); const t = (t0 + t1) / 2, id = b.id;
      R.push({ nivel: 'aviso', texto: `La barra ${nom(b)} atraviesa el muro ${nom(w.b)} sin unirse a él.`, nudos: [], barras: [b.id, w.b.id], arreglo: () => m.partir(m.barra(id), m.crearNudo(V.add(A, V.mul(d, t))).id), boton: 'Unir' });
    }
  }
  for (const g of enganches(m).lista) for (const id of g.ids) if (m.nudo(id).ap.some(Boolean) && !pies.has(id) && !g.W.some(w => w.eje.has(id))) R.push({ nivel: 'aviso', texto: `El nudo N${id} está en el muro ${nom(g.W[0].b)} y tiene un apoyo propio, distinto del de ella.`, nudos: [id], barras: [], arreglo: () => { m.nudo(id).ap = [0, 0, 0, 0, 0, 0]; }, boton: 'Quitar ese apoyo' });
  for (const w of W) { const s = w.z.sec; if (s.h < 4 * s.b) R.push({ nivel: 'aviso', texto: `El muro ${nom(w.b)} mide de largo menos de cuatro veces su espesor: es más bien un pilar.`, nudos: [], barras: w.z.bs.map(b => b.id), arreglo: null, boton: '' }); }
  return R;
}

/* ---------- Creación y punto pinchado ---------- */
const PAN_LIM = { largo: [0.5, 60], esp: [0.12, 1.5], alto: [0.3, 100] };
/* Geometría de un muro nueva: p, extremo de abajo; largo, esp y alto en m; rumbo en grados (0 = X, 90 = Y); lado: la línea dibujada queda en el centro del espesor (0) o en una de sus caras (1, −1) */
function situarPantalla({ p, largo, esp, alto, rumbo, lado }) {
  for (const [k, v, t] of [['largo', largo, 'El largo'], ['esp', esp, 'El espesor'], ['alto', alto, 'El alto']]) { const [a, b] = PAN_LIM[k], u = k === 'esp' ? 100 : 1; if (!(v >= a - 1e-9 && v <= b + 1e-9)) throw new Error(`${t} del muro tiene que estar entre ${_fx(a * u, u === 1 ? 1 : 0)} y ${_fx(b * u, 0)} ${u === 1 ? 'm' : 'cm'}.`); }
  if (!Number.isFinite(rumbo)) throw new Error('Escribe el rumbo en grados: 0 sigue el eje X y 90 el eje Y.');
  const g = rumbo * Math.PI / 180, u = [Math.cos(g), Math.sin(g), 0], v = [-u[1], u[0], 0], c = V.add(p, V.add(V.mul(u, largo / 2), V.mul(v, lado * esp / 2)));
  return { c, u, v, hl: largo / 2, he: esp / 2, z0: p[2], z1: p[2] + alto, giro: Math.round((((rumbo % 180) + 180) % 180) * 1e4) / 1e4 };
}
/* Añade el muro. sec: sección de hormigón de la que toma clase y características; zapata: apoyo empotrado en el pie; zap: {a, b, h} si sus medidas son fijas, con a según el largo. Devuelve los tramos creados */
function crearPantalla(m, o, sec, zapata, zap) {
  const w = situarPantalla(o), s = validarSeccion({ mat: 'hormigon', grado: sec.grado, tipo: 'pant', b: Math.round(o.esp * 1000), h: Math.round(o.largo * 1000), hor: sec.hor || HOR_DEF() });
  if (pantallas(m).some(q => Math.min(q.z1, w.z1) - Math.max(q.z0, w.z0) > TOL && Math.hypot(q.c[0] - w.c[0], q.c[1] - w.c[1]) < TOL)) throw new Error('Ahí ya hay un muro.');
  const i = m.conectar(w.c), j = m.conectar([w.c[0], w.c[1], w.z1]), ids = m.tender(i.id, j.id, s, { giro: w.giro, pz: m.sp++ }); if (Math.abs(ids.reduce((t, k) => t + m.largo(m.barra(k)), 0) - o.alto) > 2 * TOL) throw new Error('El eje del muro coincide con otra barra vertical. Muévela o borra antes esa barra.');
  if (zapata) { i.ap = [...APOYOS.empotrado.gdl]; i.ej = null; if (zap) { const z = zapataDe(m, i.id); m.cim.zap[i.id] = validarCim({ v: 2, zap: { [i.id]: { ...z, ...zap } } }).zap[i.id]; } }
  return ids;
}
/* Punto del plano medio de un muro que señala un rayo {o, d}, ajustado al paso s: {p, t, w}; t es la distancia por el rayo. En planta, y con el plano de trabajo cortando el muro, vale la cota de ese plano */
function puntoEnPantalla(w, { o, d }, s, plano = null) {
  const q = V.sub(o, w.c), zm = (w.z0 + w.z1) / 2; let p = plano && dentroPantalla(w, plano) ? plano : null, t0 = -Infinity, t1 = Infinity;
  for (const [a, v, h] of [[V.dot(q, w.u), V.dot(d, w.u), w.hl], [V.dot(q, w.v), V.dot(d, w.v), w.he], [o[2] - zm, d[2], (w.z1 - w.z0) / 2]]) { if (Math.abs(v) < 1e-9) { if (Math.abs(a) > h) return null; } else { const x = (-h - a) / v, y = (h - a) / v; t0 = Math.max(t0, Math.min(x, y)); t1 = Math.min(t1, Math.max(x, y)); } }
  if (t1 < t0) return null; const fijo = !!p; p = p || V.add(o, V.mul(d, t0)); let x = V.dot(V.sub(p, w.c), w.u), z = p[2]; const cerca = (v, l) => l.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a);
  if (s) { const L = 2 * w.hl, r = Math.round((x + w.hl) / s) * s - w.hl; x = cerca(x, [r, 0, -w.hl, w.hl].filter(v => Math.abs(v) <= L / 2 + 1e-9)); if (!fijo) z = cerca(z, [Math.round(z / s) * s, w.z0, w.z1].filter(v => v >= w.z0 - 1e-9 && v <= w.z1 + 1e-9)); }
  x = Math.max(-w.hl, Math.min(w.hl, x)); return { p: [w.c[0] + w.u[0] * x, w.c[1] + w.u[1] * x, Math.max(w.z0, Math.min(w.z1, z))], t: t0, w };
}
