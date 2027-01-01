/* Muros (pantallas) de hormigón: pilares que quedan metidos en ellos y cambios de largo moviendo un extremo.
   Un muro y un pilar no pueden ocupar el mismo sitio: el pilar arranca de la coronación, o el muro termina en la cara del pilar */
'use strict';
const HOLG_MURO = 0.005; // m que tienen que meterse uno en otro para contar como choque; menos es que se tocan

/* Planta de la sección de un pilar en el punto p, como la de un muro: {c, u, v, hl, he} */
function plantaPilar(m, z, p) {
  const e = ejesLocales(m.pos(z.i), m.pos(z.j), z.giro), q = propiedades(z.sec), plano = v => V.norm([v[0], v[1], 0]);
  return { c: V.add(p, V.add(V.mul(e.y, (q.y0 + q.y1) / 2000), V.mul(e.z, (q.z0 + q.z1) / 2000))), u: plano(e.z), v: plano(e.y), hl: (q.z1 - q.z0) / 2000, he: (q.y1 - q.y0) / 2000 };
}
/* Pilares metidos en un muro: [{z: pilar, w: muro, z0, z1: tramo común de altura}]. Al que solo se apoya en la coronación o arranca de ella no le pasa nada */
function pilaresEnMuro(m) {
  const k = 'enMuro'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const R = [], W = pantallas(m), deCercha = W.length ? encuentros(m).cercha : null;
  if (W.length) for (const z of m.piezas()) {
    if (esPantalla(z.sec) || esTirante(z.sec) || deCercha.has(z.pz)) continue; /* el montante de una cercha va cogido a la cara del muro */ const a = m.pos(z.i), b = m.pos(z.j), d = V.sub(b, a), L = V.len(d); if (L < TOL || Math.abs(d[2]) < 0.7 * L) continue;
    for (const w of W) {
      const z0 = Math.max(w.z0, Math.min(a[2], b[2])), z1 = Math.min(w.z1, Math.max(a[2], b[2])); if (z1 - z0 < 0.02) continue;
      let q0 = null, q1 = null; for (let i = 0; i <= 8; i++) { const h = z0 + (z1 - z0) * (0.02 + 0.96 * i / 8), p = V.add(a, V.mul(d, (h - a[2]) / d[2])); if (tocanPlanta(plantaPilar(m, z, p), w, -HOLG_MURO)) { if (q0 === null) q0 = h; q1 = h; } }
      if (q0 !== null) R.push({ z, w, z0, z1 });
    }
  }
  if (m._memo) m._memo.set(k, R); return R;
}
/* Lo que ocupa un pilar a lo largo de un muro, medido desde el centro de este: [desde, hasta] en m. Si es metálico y su pie está a la altura del muro, cuenta también su placa */
function huellaPilar(m, w, z, lado = 0) {
  const a = m.pos(z.i), b = m.pos(z.j), abajo = a[2] < b[2] ? z.i : z.j, h = Math.max(w.z0, Math.min(a[2], b[2])), en = h2 => V.add(a, V.mul(V.sub(b, a), (h2 - a[2]) / (b[2] - a[2])));
  const l = [h, Math.min(w.z1, Math.max(a[2], b[2]))].map(q => plantaPilar(m, z, en(q))), n = m.nudo(abajo);
  if (z.sec.mat !== 'hormigon' && enCotaPan(w, n.z) && n.z < w.z1 - TOL && n.ap[2]) {
    const q = l[0], X = [Math.abs(q.u[0]) * q.hl + Math.abs(q.v[0]) * q.he, Math.abs(q.u[1]) * q.hl + Math.abs(q.v[1]) * q.he], c = V.sub(q.c, [n.x, n.y, q.c[2]]), base = { x0: c[0] - X[0], x1: c[0] + X[0], y0: c[1] - X[1], y1: c[1] + X[1] };
    const p = conPlaca(base, zapataDe(m, abajo), lado || ladoPlaca(2 * Math.max(...X))); l.push({ c: [n.x + p.px, n.y + p.py, n.z], u: [1, 0, 0], v: [0, 1, 0], hl: p.c1 / 2, he: p.c2 / 2, placa: true });
  }
  const T = l.filter(q => Math.abs(V.dot(V.sub(q.c, w.c), w.v)) <= w.he + q.hl * Math.abs(V.dot(q.u, w.v)) + q.he * Math.abs(V.dot(q.v, w.v))).map(q => { const t = V.dot(V.sub(q.c, w.c), w.u), r = q.hl * Math.abs(V.dot(q.u, w.u)) + q.he * Math.abs(V.dot(q.v, w.u)); return [t - r, t + r]; });
  return T.length ? [Math.min(...T.map(t => t[0])), Math.max(...T.map(t => t[1]))] : null;
}
/* Recorte del muro que lo saca del pilar: {s: extremo, t: donde termina, quita}; null si el pilar queda hacia el medio y habría que quitar media pantalla o más */
function recorteMuro(m, w, z) {
  const h = huellaPilar(m, w, z); if (!h) return null; const L = 2 * w.hl, o = [{ s: 1, t: h[0], quita: w.hl - h[0] }, { s: -1, t: h[1], quita: h[1] + w.hl }].sort((a, b) => a.quita - b.quita)[0];
  return o.quita < L / 2 - 1e-9 && L - o.quita >= PAN_LIM.largo[0] ? o : null;
}

/* ---------- Mover un extremo ---------- */
/* Los extremos se llaman A y B: A es el de menor X, o el de menor Y si el muro va en esa dirección. A cada letra le toca un signo sobre el eje u del muro */
const ladoExtremo = (w, letra) => ((Math.abs(w.u[0]) > 1e-6 ? w.u[0] : w.u[1]) > 0 ? 1 : -1) * (letra === 'B' ? 1 : -1);
const extremoMuro = (w, s, h = w.z0) => { const p = V.add(w.c, V.mul(w.u, s * w.hl)); return [p[0], p[1], h]; };
/* Largo que queda si el extremo s se lleva a la distancia t del centro, en milímetros enteros */
const largoHasta = (w, s, t) => Math.round((w.hl + s * t) * 1000) / 1000;
/* Deja el muro (barra completa z) con un largo nuevo en m. s: 1 o −1, el extremo que se mueve, con el otro quieto; 0, los dos por igual. Devuelve {fuera: nudos que ya no están en el muro} */
function largoMuro(m, id, s, largo) {
  const z = m.pieza(id), w = pantallas(m).find(q => q.z.pz === z.pz), [mn, mx] = PAN_LIM.largo; if (!w) throw new Error('Esa barra no es un muro.');
  largo = Math.round(largo * 1000) / 1000; if (!(largo >= mn - 1e-9 && largo <= mx + 1e-9)) throw new Error(`El largo del muro tiene que estar entre ${_fx(mn, 1)} y ${_fx(mx, 0)} m.`);
  const d = largo - 2 * w.hl, v = V.mul(w.u, s * d / 2), usados = new Set([...m.barras.flatMap(b => [b.i, b.j]), ...m.cargas.map(c => c.n)]), copia = [], dentro = m.nudos.filter(n => usados.has(n.id) && !w.eje.has(n.id) && dentroPantalla(w, m.pos(n.id))).map(n => n.id); if (Math.abs(d) < 1e-9) return { fuera: [] };
  if (s) { const c = V.add(w.c, v), otra = m.barras.find(b => b.pz !== z.pz && [b.i, b.j].every(i => { const p = m.pos(i); return Math.hypot(p[0] - c[0], p[1] - c[1]) < TOL; }) && Math.min(w.z1, Math.max(m.pos(b.i)[2], m.pos(b.j)[2])) - Math.max(w.z0, Math.min(m.pos(b.i)[2], m.pos(b.j)[2])) > TOL); if (otra) throw new Error(`Con ese largo, el eje del muro coincide con ${esPantalla(otra.sec) ? 'el del muro' : 'la barra'} ${m.nombreBarra(otra.id)}. Dale otro largo, o mueve o borra antes esa barra.`); }
  for (const b of z.bs) b.sec = { ...b.sec, h: Math.round(largo * 1000) };
  if (s) for (const i of w.eje) { // el eje va al centro nuevo; lo que otras barras tuvieran cogido a esos nudos se queda donde estaba
    const n = m.nudo(i), p = m.pos(i), otras = m.barras.filter(b => b.pz !== z.pz && (b.i === i || b.j === i)), carga = m.cargas.some(c => c.n === i); n.x = Math.round((n.x + v[0]) * 1e6) / 1e6; n.y = Math.round((n.y + v[1]) * 1e6) / 1e6;
    if (!otras.length && !carga) continue; const q = m.crearNudo(p); if (q === n) continue; if (otras.length) copia.push([q, i]); for (const k of ['un', 'uni', 'cel', 'vig', 'emp']) if (n[k] !== undefined) { q[k] = n[k]; delete n[k]; } for (const b of otras) { if (b.i === i) b.i = q.id; if (b.j === i) b.j = q.id; } m.cargas.forEach(c => { if (c.n === i) c.n = q.id; }); dentro.push(q.id);
    const cede = l => l.map(k => k === i ? q.id : k); m.planos.forEach(k => { k.cont = cede(k.cont); }); m.vistas.forEach(k => { k.n = cede(k.n); });
  }
  if (s) for (const i of w.eje) { // si el eje cae sobre un nudo o una barra que ya había, se une a ellos
    const n = m.nudo(i), p = m.pos(i), q = m.nudos.find(k => k !== n && V.len(V.sub(m.pos(k.id), p)) < TOL);
    if (q) { for (const k of ['un', 'cel', 'vig']) if (q[k] !== undefined && n[k] === undefined) n[k] = q[k]; m.fusionar(i, q.id); }
    else { const b = m.barras.find(b => { if (b.pz === z.pz || b.i === i || b.j === i || esTirante(b.sec)) return false; const a = m.pos(b.i), r = V.sub(m.pos(b.j), a), L = V.len(r), t = V.dot(V.sub(p, a), r) / L; return t > TOL && t < L - TOL && V.len(V.sub(p, V.add(a, V.mul(r, t / L)))) < TOL; }); if (b) m.partir(b, i); }
  }
  // la zapata con medidas fijadas crece o mengua con el muro, para que conserve sus vuelos
  const q = m.cim.zap[w.pie]; if (q && q.a && q.b) { const k = giroPantalla(w).eje === 'x' ? 'a' : 'b'; q[k] = Math.round(Math.max(largo, q[k] + d) * 1e4) / 1e4; }
  m._memo = null; const w2 = pantallas(m).find(k => k.z.pz === z.pz); for (const [q, i] of copia) if (i === w.pie && !dentroPantalla(w2, m.pos(q.id))) { const n = m.nudo(i); q.ap = [...n.ap]; q.ej = n.ej ? JSON.parse(JSON.stringify(n.ej)) : null; } // lo que arrancaba ahí sigue apoyado
  return { fuera: dentro.filter(i => m.nudo(i) && !dentroPantalla(w2, m.pos(i))) };
}
const recortarMuro = (m, id, r) => { const w = pantallas(m).find(q => q.z.pz === m.pieza(id).pz); return largoMuro(m, id, r.s, largoHasta(w, r.s, r.t)); };
/* El pilar se queda solo con lo que sobresale por encima del muro, y nace en su coronación */
function nacerEnCoronacion(m, id, muro) {
  const z = m.pieza(id), w = pantallas(m).find(q => q.z.pz === m.pieza(muro).pz), a = m.pos(z.i), d = V.sub(m.pos(z.j), a), n = m.conectar(V.add(a, V.mul(d, (w.z1 - a[2]) / d[2]))), l = m.pieza(z.bs[0].id).bs, bajo = new Set(l.filter(b => (m.pos(b.i)[2] + m.pos(b.j)[2]) / 2 < w.z1).map(b => b.id)), pies = [...new Set(l.filter(b => bajo.has(b.id)).flatMap(b => [b.i, b.j]))].filter(i => i !== n.id && !w.eje.has(i));
  for (const i of pies) if (m.nudo(i).ap.some(Boolean) && dentroPantalla(w, m.pos(i))) m.nudo(i).ap = [0, 0, 0, 0, 0, 0]; // ese apoyo era el del pilar: ahora lo es el del muro
  m.borrar(new Set(), bajo);
}

/* ---------- Avisos ---------- */
/* Un error por cada pilar metido en un muro, con lo que se puede hacer: {…, k: clave del fallo, otros: [[texto del botón, función]]} */
function avisosPilarMuro(m) {
  return pilaresEnMuro(m).map(({ z, w }) => {
    const id = z.bs[0].id, mu = w.z.bs[0].id, nz = m.nombreBarra(id), nw = m.nombreBarra(mu), cotas = [m.pos(z.i)[2], m.pos(z.j)[2]], alto = Math.max(...cotas), r = recorteMuro(m, w, z), bot = [];
    if (r) bot.push([`Recortar el muro ${_fx(r.quita * 100, 0)} cm`, () => recortarMuro(m, mu, r)]);
    if (alto > w.z1 + 0.1 && dentroPantalla(w, (a => { const d = V.sub(m.pos(z.j), a); return V.add(a, V.mul(d, (w.z1 - a[2]) / d[2])); })(m.pos(z.i)))) bot.push(['Que nazca en la coronación', () => nacerEnCoronacion(m, id, mu)]);
    else if (alto <= w.z1 + TOL && [z.i, z.j].every(i => dentroPantalla(w, m.pos(i)))) bot.push(['Quitar el pilar', () => m.borrar(new Set(), new Set(z.bs.map(b => b.id)))]);
    return { nivel: 'error', k: `m${z.pz}/${w.z.pz}`, texto: `El pilar ${nz} está dentro del muro ${nw}: ocupan el mismo sitio. ${r ? 'El muro tiene que terminar en el pilar, o el pilar nacer encima del muro.' : 'Mueve el pilar, haz dos muros a sus lados o haz que nazca encima del muro.'}`, nudos: [], barras: [...z.bs, ...w.z.bs].map(b => b.id), arreglo: bot.length ? bot[0][1] : null, boton: bot.length ? bot[0][0] : '', otros: bot.slice(1) };
  });
}
