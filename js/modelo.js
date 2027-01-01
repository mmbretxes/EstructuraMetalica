/* Modelo de la estructura: nudos (m), barras, deshacer, comprobaciones y archivo */
'use strict';

const TOL = 0.001; // 1 mm
const APOYOS = {
  libre:     { nombre: 'Sin apoyo',             gdl: [0, 0, 0, 0, 0, 0] },
  empotrado: { nombre: 'Empotrado',           gdl: [1, 1, 1, 1, 1, 1] },
  articulado:{ nombre: 'Rótula',              gdl: [1, 1, 1, 0, 0, 0] },
  deslizX:   { nombre: 'Deslizante en X', gdl: [0, 1, 1, 0, 0, 0] },
  deslizY:   { nombre: 'Deslizante en Y', gdl: [1, 0, 1, 0, 0, 0] },
  deslizXY:  { nombre: 'Deslizante en X e Y', gdl: [0, 0, 1, 0, 0, 0] },
};
const tipoApoyo = ap => Object.keys(APOYOS).find(k => APOYOS[k].gdl.every((g, i) => !!g === !!ap[i])) || 'otro';

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => V.mul(a, 1 / (V.len(a) || 1)),
};

/* Ejes locales. x: de i a j. y: horizontal. z: hacia arriba (canto de la sección).
   Barras verticales: y local = Y global. «giro» rota la sección alrededor de x. */
function ejesLocales(a, b, giro = 0) {
  const x = V.norm(V.sub(b, a));
  let y = Math.hypot(x[0], x[1]) < 1e-4 ? [0, 1, 0] : V.norm(V.cross([0, 0, 1], x));
  let z = V.cross(x, y);
  if (giro) {
    const c = Math.cos(giro * Math.PI / 180), s = Math.sin(giro * Math.PI / 180);
    [y, z] = [V.add(V.mul(y, c), V.mul(z, s)), V.add(V.mul(z, c), V.mul(y, -s))];
  }
  return { x, y, z };
}

/* Giro que deja el eje z local de la barra ab según el vector z */
function giroPara(a, b, z) { const e = ejesLocales(a, b); return Math.round(Math.atan2(-V.dot(z, e.y), V.dot(z, e.z)) * 18e5 / Math.PI) / 1e4 + 0; }
/* Gira el vector d un ángulo en grados alrededor del eje unitario e */
function rotar(d, e, g) { const c = Math.cos(g * Math.PI / 180), s = Math.sin(g * Math.PI / 180); return V.add(V.add(V.mul(d, c), V.mul(V.cross(e, d), s)), V.mul(e, V.dot(e, d) * (1 - c))); }
/* Coacciones de un apoyo tras girarlo con f; null si dejan de seguir los ejes globales */
function girarApoyo(ap, f) {
  const R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(f), out = [];
  for (const o of [0, 3]) for (let j = 0; j < 3; j++) {
    for (let k = 0; k < 3; k++) if (k !== j && Math.abs(R.reduce((t, r, i) => t + ap[o + i] * r[j] * r[k], 0)) > 1e-6) return null;
    out.push(Math.round(R.reduce((t, r, i) => t + ap[o + i] * r[j] * r[j], 0)));
  }
  return out;
}
const TRANSF = {
  desplazar: v => k => ({ punto: p => V.add(p, V.mul(v, k)), dir: null }),
  girar: (o, e, g) => k => { const f = d => rotar(d, e, g * k); return { punto: p => V.add(o, f(V.sub(p, o))), dir: f }; },
};

/* Distancia mínima entre segmentos p0p1 y q0q1, con sus parámetros */
function distSegmentos(p0, p1, q0, q1) {
  const u = V.sub(p1, p0), v = V.sub(q1, q0), w = V.sub(p0, q0);
  const a = V.dot(u, u), b = V.dot(u, v), c = V.dot(v, v), d = V.dot(u, w), e = V.dot(v, w), D = a * c - b * b;
  if (D < 1e-9 * a * c) return null; // paralelos
  const s = (b * e - c * d) / D, t = (a * e - b * d) / D;
  return { s, t, d: V.len(V.sub(V.add(p0, V.mul(u, s)), V.add(q0, V.mul(v, t)))) };
}

/* Datos de una zapata y de su placa tras n cuartos de vuelta. n null: no queda paralela a los ejes de la nueva y solo se conserva lo que no depende de la dirección */
function girarZapata(z, n) {
  if (n === null) return { ...z, tipo: 'centrada', sx: 0, sy: 0, cx: 0, cy: 0, a: 0, b: 0, pa: 0, pb: 0, px: null, py: null, ox: null, oy: null, pl: { ...z.pl, nx: null, ny: null, ex: null, ey: null, cart: z.pl.cart === 'x' || z.pl.cart === 'y' ? '' : z.pl.cart } };
  let q = { ...z, pl: { ...z.pl } }; const op = v => v ? -v : v;
  for (let k = 0; k < n; k++) q = { ...q, sx: op(q.sy), sy: q.sx, cx: q.cy, cy: q.cx, a: q.b, b: q.a, pa: q.pb, pb: q.pa, px: op(q.py), py: q.px, ox: op(q.oy), oy: q.ox, pl: { ...q.pl, nx: q.pl.ny, ny: q.pl.nx, ex: q.pl.ey, ey: q.pl.ex, cart: { x: 'y', y: 'x' }[q.pl.cart] || q.pl.cart } };
  return q;
}
/* Al copiar barras con sus apoyos, lo elegido para sus zapatas va con ellas. ids: nudos cuya copia es nueva; mapa: nudo → copia; dir: giro o null; g0: giro que tenía cada zapata */
function copiarZapatas(m, ids, mapa, dir, g0, apoyos) {
  if (!apoyos) return; const { zap, com, rios } = m.cim, van = new Set(ids), x = dir ? dir([1, 0, 0]) : [1, 0, 0], pie = !dir || dir([0, 0, 1])[2] > 0.9999, th = Math.atan2(x[1], x[0]); if (!pie) return; let faltan = 0;
  for (const id of ids) { const z = zap[id], d = mapa.get(id); if (!z || zap[d]) continue; const c = (g0.get(id) + th - giroZapata(m, d)) / (Math.PI / 2), n = Math.round(c), q = girarZapata({ ...z, cx: mapa.get(z.cx) || 0, cy: mapa.get(z.cy) || 0 }, Math.abs(c - n) < 1e-4 ? (n % 4 + 4) % 4 : null); zap[d] = q; if (Math.abs(c - n) >= 1e-4 && (z.tipo !== 'centrada' || z.a || z.b || z.pa || z.pb || z.px !== null || z.py !== null || z.pl.nx !== null || z.pl.ex !== null || z.pl.ey !== null)) faltan++; }
  for (const l of [com, rios]) for (const [k, o] of Object.entries(l)) {
    const s = k.split('-').map(Number); if (!s.every(i => van.has(i))) continue; const c = s.map(i => mapa.get(i)).sort((a, b) => a - b).join('-'); if (l[c] !== undefined) continue; l[c] = l === com ? { ...o } : o; if (l !== com || !dir || !o.v) continue;
    const g = giroZapata(m, s[0]), t = (g + th - giroZapata(m, mapa.get(s[0]))) / (Math.PI / 2), n = Math.round(t); if (Math.abs(t - n) > 1e-4 || !s.every(i => Math.abs(giroZapata(m, i) - g) < 1e-6)) { l[c].v = null; faltan++; } else for (let i = (n % 4 + 4) % 4; i > 0; i--) { const v = l[c].v; l[c].v = [v[3], v[2], v[0], v[1]]; }
  }
  if (faltan) m.aviso = 'Las zapatas no giran con sus pilares: en las copias, las medidas en planta de la zapata y de la placa vuelven a ser automáticas. Revísalas.';
}

class Modelo {
  constructor() { this.vaciar(); this.pasado = []; this.futuro = []; this.alCambiar = () => {}; }
  vaciar() { this.nombre = 'Estructura nueva'; this.nudos = []; this.barras = []; this.sn = 1; this.sb = 1; this.sp = 1; this.sc = 1; this.hip = HIP_INICIALES(); this.planos = []; this.cargas = []; this.coef = { ...COEF_CTE }; this.viento = null; this.nieve = null; this.cim = CIM_DEF(); this.nud = NUD_DEF(); this.ace = ACE_DEF(); this.ana = ANA_DEF(); this.uni = UNI_DEF(); this.vistas = []; }

  /* --- estado --- */
  datos() { return { formato: 'estructura3d', version: 1, nombre: this.nombre, nudos: this.nudos, barras: this.barras, hip: this.hip, planos: this.planos, cargas: this.cargas, coef: this.coef, viento: this.viento, nieve: this.nieve, cim: this.cim, nud: this.nud, ace: this.ace, ana: this.ana, uni: this.uni, vistas: this.vistas, sn: this.sn, sb: this.sb }; }
  texto() { return JSON.stringify(this.datos()); }
  cargar(txt) {
    const d = typeof txt === 'string' ? JSON.parse(txt) : txt;
    if (!d || d.formato !== 'estructura3d' || !Array.isArray(d.nudos) || !Array.isArray(d.barras)) throw new Error('El archivo no es una estructura de este programa');
    const ent = v => { if (!Number.isInteger(v) || v < 1) throw new Error('Numeración no válida en el archivo'); return v; };
    const fin = v => { if (!Number.isFinite(v)) throw new Error('Coordenada o ángulo no válido en el archivo'); return v; };
    const ids = new Set(), idb = new Set();
    const nudos = d.nudos.map(n => {
      if (ids.has(ent(n.id))) throw new Error(`Nudo N${n.id} repetido en el archivo`); ids.add(n.id);
      return { id: n.id, x: fin(n.x), y: fin(n.y), z: fin(n.z), ap: Array.from({ length: 6 }, (_, i) => n.ap && n.ap[i] ? 1 : 0), ej: validarEje(n.ej), ...(validarUnion(n.un) ? { un: n.un } : {}), ...(validarUnionNudo(n.uni) ? { uni: validarUnionNudo(n.uni) } : {}), ...(validarCelNudo(n.cel) ? { cel: validarCelNudo(n.cel) } : {}), ...(validarVig(n.vig) ? { vig: validarVig(n.vig) } : {}), ...(n.emp ? { emp: /^p[1-9]\d*$/.test(n.emp) ? n.emp : 1 } : {}), ...(n.au ? { au: 1 } : {}) };
    });
    const barras = d.barras.map(b => {
      if (idb.has(ent(b.id))) throw new Error(`Barra B${b.id} repetida en el archivo`); idb.add(b.id);
      if (!ids.has(b.i) || !ids.has(b.j)) throw new Error(`La barra B${b.id} apunta a un nudo inexistente`);
      return { id: b.id, i: b.i, j: b.j, giro: fin(b.giro || 0), ri: tipoExtremo(b.ri), rj: tipoExtremo(b.rj), pz: Number.isInteger(b.pz) && b.pz > 0 ? b.pz : 0, sec: validarSeccion(JSON.parse(JSON.stringify(b.sec))), ...(ENRASES[b.enr] ? { enr: b.enr } : {}), ...(validarBarraAce(b.ac) ? { ac: validarBarraAce(b.ac) } : {}), ...(validarCartela(b.cai) ? { cai: validarCartela(b.cai) } : {}), ...(validarCartela(b.caj) ? { caj: validarCartela(b.caj) } : {}), ...(validarVig(b.vgi) ? { vgi: validarVig(b.vgi) } : {}), ...(validarVig(b.vgj) ? { vgj: validarVig(b.vgj) } : {}), ...(validarExtremo(b.exi) ? { exi: validarExtremo(b.exi) } : {}), ...(validarExtremo(b.exj) ? { exj: validarExtremo(b.exj) } : {}), ...(validarAnc(b.ani) ? { ani: validarAnc(b.ani) } : {}), ...(validarAnc(b.anj) ? { anj: validarAnc(b.anj) } : {}) };
    });
    const q = this.validarCargas(d);
    this._memo = new Map(); this.nombre = String(d.nombre || 'Sin nombre'); this.nudos = nudos; this.barras = barras;
    this.sn = Math.max(0, ...ids) + 1; this.sb = Math.max(0, ...idb) + 1;
    this.sp = Math.max(0, ...barras.map(b => b.pz)) + 1; barras.forEach(b => { if (!b.pz) b.pz = this.sp++; });
    Object.assign(this, q); this.cim = validarCim(d.cim); this.nud = validarNud(d.nud); this.ace = validarAce(d.ace); this.ana = validarAna(d.ana); this.uni = validarUni(d.uni); this.vistas = validarVistas(d.vistas, ids); this.limpiarCim(); this.sc = Math.max(0, ...q.cargas.map(c => c.id)) + 1; this._memo = null; revisarHormigon(this); this.revisarPiezas(); revisarPantallas(this); this._memo = new Map(); this.revisarApoyos(); this.revisarCargas(); this.revisarVistas(); this.aviso = '';
  }
  /* Toda modificación pasa por aquí para poder deshacerla */
  cambiar(fn) {
    const antes = this.texto();
    let r; this._memo = null; this.aviso = '';
    try { r = fn(); this.limpiarCim(); revisarHormigon(this); this.revisarPiezas(); revisarPantallas(this); this.revisarApoyos(); this.revisarCargas(); this.revisarVistas(); this._memo = new Map(); this._noImposible(antes); } catch (e) { this.cargar(antes); throw e; }
    if (this.texto() !== antes) { this.pasado.push(antes); if (this.pasado.length > 100) this.pasado.shift(); this.futuro = []; }
    this.alCambiar();
    return r;
  }
  /* Un cambio no puede dejar hormigón apoyado en metal. Lo que ya estuviera así, en una obra abierta de un archivo, se queda: sale en las comprobaciones */
  _noImposible(antes) {
    const l = imposibles(this); if (!l.length) return; const a = new Modelo(); a.cargar(antes); const ya = new Set(imposibles(a).map(q => q.k)), q = l.find(q => !ya.has(q.k)); if (q) throw new Error(q.texto);
  }
  deshacer() { if (this.pasado.length) { this.futuro.push(this.texto()); this.cargar(this.pasado.pop()); this.alCambiar(); } }
  rehacer() { if (this.futuro.length) { this.pasado.push(this.texto()); this.cargar(this.futuro.pop()); this.alCambiar(); } }

  /* Una vista por tres nudos se quita si falta alguno o han quedado en línea */
  revisarVistas() {
    const l = this.vistas.filter(v => v.n.every(i => this.nudo(i)) && this.planoDe(v.n)), q = this.vistas.length - l.length; if (!q) return;
    this.vistas = l; if (!this.aviso) this.aviso = q === 1 ? 'Se ha quitado una vista guardada: ya no están los tres nudos que definían su plano.' : `Se han quitado ${q} vistas guardadas: ya no están los nudos que definían sus planos.`;
  }

  /* --- consulta --- */
  nudo(id) { return this.nudos.find(n => n.id === id); }
  barra(id) { return this.barras.find(b => b.id === id); }
  pos(id) { const n = this.nudo(id); return [n.x, n.y, n.z]; }
  largo(b) { return V.len(V.sub(this.pos(b.j), this.pos(b.i))); }
  nudoEn(p) { return this.nudos.find(n => Math.hypot(n.x - p[0], n.y - p[1], n.z - p[2]) < TOL); }

  /* --- piezas: los tramos con el mismo «pz» son una sola barra, recta y sin articulaciones intermedias --- */
  _pieza(l) {
    if (l.length > 1) {
      const desde = new Map(l.map(b => [b.i, b])), fin = new Set(l.map(b => b.j)), o = []; let b = l.find(q => !fin.has(q.i));
      while (b && o.length < l.length) { o.push(b); b = desde.get(b.j); }
      if (o.length === l.length) l = o;
    }
    const a = l[0], z = l[l.length - 1];
    return { id: Math.min(...l.map(b => b.id)), pz: a.pz, bs: l, i: a.i, j: z.j, ri: a.ri, rj: z.rj, giro: a.giro, sec: a.sec, enr: a.enr, ac: a.ac };
  }
  piezas() { const g = new Map(); for (const b of this.barras) { const l = g.get(b.pz); if (l) l.push(b); else g.set(b.pz, [b]); } return [...g.values()].map(l => this._pieza(l)); }
  pieza(id) { const b = this.barra(id); return b && this._pieza(this.barras.filter(q => q.pz === b.pz)); }
  nombreBarra(id) { return 'B' + this.pieza(id).id; }
  /* Nudos interiores de alguna barra y sin apoyo */
  intermedios() {
    const ini = new Set(this.barras.map(b => b.i + '/' + b.pz)), ap = new Set(this.nudos.filter(n => n.ap.some(Boolean)).map(n => n.id));
    return new Set(this.barras.filter(b => !ap.has(b.j) && ini.has(b.j + '/' + b.pz)).map(b => b.j));
  }
  /* Separa los grupos que han dejado de ser una barra recta y continua */
  revisarPiezas() {
    for (const b of this.barras) if (esTirante(b.sec)) { b.ri = b.rj = 1; delete b.exi; delete b.exj; }
    const g = new Map(); for (const b of this.barras) { if (!g.has(b.pz)) g.set(b.pz, []); g.get(b.pz).push(b); }
    for (const l of g.values()) {
      if (l.length < 2) continue;
      const pz0 = l[0].pz, orden = this._pieza(l).bs;
      const P = new Map(l.map(b => [b.id, [this.pos(b.i), this.pos(b.j)]])), dir = b => V.norm(V.sub(P.get(b.id)[1], P.get(b.id)[0]));
      const sig = new Map(), conAnt = new Set();
      for (const b of l) {
        const q = l.find(q => q !== b && q.i === b.j && !conAnt.has(q.id) && !b.rj && !q.ri && q.giro === b.giro && V.len(V.sub(dir(b), dir(q))) < 1e-3 && JSON.stringify(q.sec) === JSON.stringify(b.sec));
        if (q) { sig.set(b.id, q); conAnt.add(q.id); }
      }
      l.filter(b => !conAnt.has(b.id)).forEach((b, k) => { if (!k) return; const pz = this.sp++; for (let q = b; q; q = sig.get(q.id)) { q.pz = pz; if (q !== b) this._empPz(q.i, pz0, pz); } });
      if (l.some(b => b.pz !== pz0)) this._partes(pz0, orden);
    }
  }
  /* La barra a cambia de número, a b: el empalme que tenga en el nudo n sigue siendo suyo */
  _empPz(n, a, b) { const N = this.nudo(n); if (N.emp === 'p' + a) N.emp = 'p' + b; }
  /* Traslada las cargas de la barra pz a las partes en que han quedado sus tramos, dados en orden */
  _partes(pz, orden) {
    const T = orden.reduce((s, b) => s + this.largo(b), 0) || 1, p = []; let x = 0;
    for (const b of orden) { const s1 = x + this.largo(b) / T, u = p[p.length - 1]; if (u && u.pz === b.pz) u.s1 = s1; else p.push({ pz: b.pz, s0: x, s1 }); x = s1; }
    p[p.length - 1].s1 = 1; this._cortarCargas(pz, p);
  }
  invertir(b) {
    const x = V.sub(this.pos(b.j), this.pos(b.i)), vert = Math.hypot(x[0], x[1]) < 1e-4 * V.len(x);
    [b.i, b.j, b.ri, b.rj] = [b.j, b.i, b.rj, b.ri]; this.cartelasBarra(b, b.caj, b.cai); const { ani, anj } = b; delete b.ani; delete b.anj; if (anj) b.ani = anj; if (ani) b.anj = ani; const { vgi, vgj } = b; delete b.vgi; delete b.vgj; if (vgj) b.vgi = vgj; if (vgi) b.vgj = vgi; const { exi, exj } = b; delete b.exi; delete b.exj; if (exj) b.exi = exj; if (exi) b.exj = exi; b.giro = (vert ? 180 - b.giro : -b.giro) + 0; // el eje z local no cambia
  }
  /* Fija las cartelas de los dos extremos de un tramo; sin valor, no lleva */
  cartelasBarra(b, i, j) { for (const [k, c] of [['cai', i], ['caj', j]]) if (c) b[k] = c; else delete b[k]; }
  /* Une las barras de «ids» alineadas, con nudo común, misma sección y orientación y sin articulación entre ellas */
  unirAlineadas(ids) {
    const S = new Set(ids), en = new Map(); let n = 0;
    for (const b of this.barras) if (S.has(b.id)) for (const k of [b.i, b.j]) { if (!en.has(k)) en.set(k, []); en.get(k).push(b); }
    for (const [c, l] of en) for (const p of l) for (const q of l) {
      if (p.pz === q.pz || JSON.stringify(p.sec) !== JSON.stringify(q.sec)) continue;
      const o = this.pos(c), v = b => V.norm(V.sub(this.pos(b.i === c ? b.j : b.i), o)); if (V.len(V.add(v(p), v(q))) > 1e-3) continue;
      if ((p.i === c ? p.ri : p.rj) || (q.i === c ? q.ri : q.rj)) continue;
      const z = b => ejesLocales(this.pos(b.i), this.pos(b.j), b.giro).z; if (V.dot(z(p), z(q)) < 1 - 1e-5) continue;
      const antes = [p, q].map(b => { const z = this.pieza(b.id); return { pz: z.pz, A: this.pos(z.i), B: this.pos(z.j) }; });
      const Q = this.barras.filter(b => b.pz === q.pz); if ((p.j === c) !== (q.i === c)) Q.forEach(b => this.invertir(b));
      const pq = q.pz; Q.forEach(b => { for (const k of [b.i, b.j]) this._empPz(k, pq, p.pz); b.pz = p.pz; b.giro = p.giro; }); if (empalmaA(this.nudo(c), p.pz)) delete this.nudo(c).emp; n++; /* queda entera también ahí */ this._unirCargas(antes, p.pz);
    }
    if (!n) throw new Error('No hay nada que unir: las barras deben estar alineadas, compartir nudo, tener la misma sección y giro, y no estar articuladas entre sí.');
    return n;
  }
  separar(ids) {
    const S = new Set(ids); for (const p of this.piezas()) if (p.bs.length > 1 && p.bs.some(b => S.has(b.id))) { p.bs.forEach((b, k) => { if (k) b.pz = this.sp++; }); this._partes(p.pz, p.bs); }
  }

  /* --- edición (llamar dentro de cambiar) --- */
  crearNudo(p, ap, ej) {
    const e = this.nudoEn(p); if (e) return e;
    const [x, y, z] = p.map(v => Math.round(v * 1e6) / 1e6 + 0);
    const n = { id: this.sn++, x, y, z, ap: ap ? [...ap] : [0, 0, 0, 0, 0, 0], ej: ej ? JSON.parse(JSON.stringify(ej)) : null };
    this.nudos.push(n); return n;
  }
  crearBarra(i, j, sec, extra = {}) {
    if (i === j) return null;
    const e = this.barras.find(b => (b.i === i && b.j === j) || (b.i === j && b.j === i)); if (e) return e;
    const b = { id: this.sb++, i, j, giro: 0, ri: 0, rj: 0, pz: 0, ...extra, sec: JSON.parse(JSON.stringify(sec)) }; if (!b.pz) b.pz = this.sp++;
    this.barras.push(b); return b;
  }
  /* Un nudo intermedio de una barra se borra sin romperla. Con las barras se van los nudos que solo servían para ellas; no los de un empalme */
  /* Lo elegido para las zapatas de los nudos que ya no están se olvida: si no, lo heredaría otro nudo con el mismo número */
  limpiarCim() {
    const hay = new Set(this.nudos.map(n => n.id)), { zap, com, rios } = this.cim;
    for (const k of Object.keys(zap)) if (!hay.has(+k)) delete zap[k]; else for (const c of ['cx', 'cy']) if (zap[k][c] && !hay.has(zap[k][c])) zap[k][c] = 0;
    for (const l of [com, rios]) for (const k of Object.keys(l)) if (!k.split('-').every(i => hay.has(+i))) delete l[k];
  }
  borrar(nudos, barras) {
    const conBarra = new Set(this.barras.flatMap(b => [b.i, b.j])), cogidos = () => { const W = pantallas(this), c = new Set(this.cargas.map(c => c.n)); return this.nudos.filter(n => c.has(n.id) && !conBarra.has(n.id) && W.some(w => dentroPantalla(w, this.pos(n.id)))).map(n => n.id); }, muro = this.barras.some(b => esPantalla(b.sec) && (barras.has(b.id) || nudos.has(b.i) || nudos.has(b.j))), dentro = muro ? cogidos() : []; // cargas puestas en un punto de un muro donde no hay barras
    const con = this.nudos.filter(n => n.emp), emp = this.conMemo(() => new Map(con.map(n => [n.id, barrasEmpalme(this, n)]))), antes = this.barras; this.barras = antes.filter(b => !barras.has(b.id));
    nudos.forEach(n => this.quitarIntermedio(n));
    const quedan = this.barras.filter(b => !nudos.has(b.i) && !nudos.has(b.j)), fuera = [...antes.filter(b => barras.has(b.id)), ...this.barras.filter(b => nudos.has(b.i) || nudos.has(b.j))];
    this.barras = quedan; const sobran = new Set(nudos);
    for (const n of new Set(fuera.flatMap(b => [b.i, b.j]))) {
      if (sobran.has(n)) continue; const l = this.barras.filter(b => b.i === n || b.j === n);
      const N = this.nudo(n), par = emp.get(n); if (N.emp && !(par && l.filter(b => par.some(q => q.pz === b.pz)).length > 1)) { delete N.emp; if (par && !l.some(b => Math.abs(this.pos(b.i)[2] - this.pos(b.j)[2]) > 0.8 * this.largo(b))) delete N.uni; } // falta una de las dos barras que se empalmaban
      if (!l.length && this.cargas.some(c => c.n === n) && pantallas(this).some(w => dentroPantalla(w, this.pos(n)))) continue; /* su carga sigue en el muro */
      if (!l.length || (l.length === 2 && !this.nudo(n).ap.some(Boolean) && !this.nudo(n).emp && this.quitarIntermedio(n))) sobran.add(n);
    }
    this.nudos = this.nudos.filter(n => !sobran.has(n.id)); if (dentro.length) { const q = new Set(cogidos()), fuera = new Set(dentro.filter(n => !q.has(n))); this.nudos = this.nudos.filter(n => !fuera.has(n.id)); } // se van con su muro
  }
  /* Hace varias consultas seguidas sin repetir cálculos. Dentro no se cambia nada */
  conMemo(f) { const a = this._memo; this._memo = new Map(); try { return f(); } finally { this._memo = a; } }
  /* Funde los dos tramos de cada barra que pasa por el nudo; devuelve si había alguno */
  quitarIntermedio(n) {
    let hay = false;
    for (const p of this.barras.filter(b => b.j === n)) {
      const q = this.barras.find(b => b.i === n && b.pz === p.pz); if (!q) continue;
      p.j = q.j; p.rj = q.rj; this.cartelasBarra(p, p.cai, q.caj); delete p.vgj; if (q.vgj) p.vgj = q.vgj; delete p.exj; if (q.exj) p.exj = q.exj; const v = Math.max(p.id, q.id); p.id = Math.min(p.id, q.id); for (const k of this.nudos) if (k.un === 'b' + v) k.un = 'b' + p.id; this.barras = this.barras.filter(b => b !== q); hay = true;
    }
    return hay;
  }
  /* Parte una barra por un nudo intermedio; conserva sección, giro y articulaciones extremas */
  partir(b, idNudo) {
    if (idNudo === b.i || idNudo === b.j) return;
    const { j, rj, caj, vgj, exj } = b; b.j = idNudo; b.rj = 0; delete b.vgj; delete b.exj; this.cartelasBarra(b, b.cai, null);
    const r = this.crearBarra(idNudo, j, b.sec, { giro: b.giro, rj, pz: b.pz, ...(b.enr ? { enr: b.enr } : {}), ...(b.ac ? { ac: b.ac } : {}), ...(caj ? { caj } : {}), ...(vgj ? { vgj } : {}), ...(exj ? { exj } : {}) }), J = this.nudo(j); if (J.un === 'b' + b.id) J.un = 'b' + r.id; return r;
  }
  dividir(b, n) {
    const a = this.pos(b.i), d = V.sub(this.pos(b.j), a); let act = b;
    for (let k = 1; k < n; k++) act = this.partir(act, this.crearNudo(V.add(a, V.mul(d, k / n))).id) || act;
  }
  /* Coloca nudos que dividen la barra completa en n partes iguales */
  dividirPieza(id, n) { const p = this.pieza(id); if (esTirante(p.sec)) throw new Error(`B${p.id} es un tirante: solo puede unirse por sus extremos, así que no se divide.`); const a = this.pos(p.i), d = V.sub(this.pos(p.j), a); for (let k = 1; k < n; k++) this.conectar(V.add(a, V.mul(d, k / n))); }
  fusionar(a, b) { // b desaparece en a
    const A = this.nudo(a), B = this.nudo(b); if (!A.ap.some(Boolean)) { A.ap = [...B.ap]; A.ej = B.ej; } else if (JSON.stringify(A.ej) === JSON.stringify(B.ej)) A.ap = A.ap.map((v, i) => v || B.ap[i] ? 1 : 0); if (B.emp) A.emp = B.emp; if (B.uni && !A.uni) A.uni = B.uni; if (this.cim.zap[b] && !this.cim.zap[a]) this.cim.zap[a] = this.cim.zap[b];
    const { zap, com, rios } = this.cim; for (const [k, z] of Object.entries(zap)) for (const c of ['cx', 'cy']) if (z[c] === b) z[c] = +k === a ? 0 : a; /* lo elegido para las zapatas que nombra a b pasa a a */
    for (const l of [com, rios]) for (const [k, o] of Object.entries(l)) { const s = k.split('-').map(Number); if (!s.includes(b)) continue; delete l[k]; const q = [...new Set(s.map(i => i === b ? a : i))].sort((x, y) => x - y); if (q.length > 1 && l[q.join('-')] === undefined) l[q.join('-')] = o; }
    for (const q of this.barras) { if (q.i === b) q.i = a; if (q.j === b) q.j = a; }
    this.nudos = this.nudos.filter(n => n.id !== b); this.cargas.forEach(c => { if (c.n === b) c.n = a; });
    this.planos.forEach(p => { p.cont = p.cont.map(i => i === b ? a : i).filter((i, k, l) => l.indexOf(i) === k); }); this.planos = this.planos.filter(p => p.cont.length > 2); this.vistas.forEach(v => { v.n = v.n.map(i => i === b ? a : i); });
    const vistas = new Set();
    this.barras = this.barras.filter(q => { const k = [q.i, q.j].sort((x, y) => x - y).join(); if (q.i === q.j || vistas.has(k)) return false; vistas.add(k); return true; });
  }
  copiar(nudos, barras, v, veces, unir, sec) { return this.copiarT(nudos, barras, TRANSF.desplazar(v), veces, { unir, sec, apoyos: true }); }
  /* Copia con una transformación: tr(k) da la de la copia k. Conecta con lo existente y no duplica barras.
     Devuelve los id creados */
  copiarT(nudos, barras, tr, veces, { unir, sec, apoyos }) {
    const bs = this.barras.filter(b => barras.has(b.id)).map(b => ({ ...b })), ids = new Set(nudos); bs.forEach(b => { ids.add(b.i); ids.add(b.j); });
    const base = [...ids].map(id => ({ ...this.nudo(id), p: this.pos(id) })), pz = new Map(), R = { ids: [] };
    for (const b of bs) if (!pz.has(b.pz)) { const p = this.pieza(b.id), a = this.pos(p.i), c = this.pos(p.j); pz.set(b.pz, { a, c, z: ejesLocales(a, c, p.giro).z }); }
    // lo fijado en una unión va con ella: si se copia la barra que recibe y alguna de las que llegan o, en un empalme, las dos vigas. La marca de empalme, con su viga; y la barra que se ha elegido que pase por un nudo, también. Las uniones que ya había en el sitio de la copia no cambian
    const hay = new Set(); if (base.some(n => n.emp || n.uni || n.un)) this.conMemo(() => {
      const U = new Map(nudosUnion(this).lista.map(J => [J.id, J])), EN = encuentros(this).nudos; for (const id of U.keys()) hay.add(id);
      for (const n of base) { const l = bs.filter(b => b.i === n.id || b.j === n.id), pasa = (EN.get(n.id) || {}).pasa || [], J = U.get(n.id), par = barrasEmpalme(this, n), va = J && J.emp ? J.vigas.every(v => barras.has(v.b.id)) : l.length > 1 && (!pasa.length || (l.some(b => pasa.includes(b.id)) && l.some(b => !pasa.includes(b.id)))); n.copiaU = va; n.par = par && par[0].pz === par[1].pz && par.every(b => barras.has(b.id)) ? par.map(b => [this.pos(b.i), this.pos(b.j)]) : null; n.parPz = par && par[0].pz; }
    });
    const plh = new Map(); if (bs.some(b => (b.exi && b.exi.pl) || (b.exj && b.exj.pl))) this.conMemo(() => { for (const r of anclajesHormigon(this, null).lista) for (const x of r.J.L) plh.set(x.b.id + '/' + x.lado, r.J); }); // los datos de una placa van en los ejes de su cara, que cambian al girar
    let prev = new Map(base.map(n => [n.id, n.id])); const giroZ = new Map(base.filter(n => apoyos && this.cim.zap[n.id]).map(n => [n.id, giroZapata(this, n.id)]));
    for (let k = 1; k <= veces; k++) {
      const T = tr(k), mapa = new Map(), nueva = new Map([...pz.keys()].map(z => [z, this.sp++]));
      for (const n of base) {
        const q = apoyos && n.ap.some(Boolean) ? transformarApoyo(n.ap, n.ej, T.dir) : { ap: null, ej: null };
        const emp = n.par && !n.par.every(e => { const [a, c] = e.map(T.punto); return this.ocupado(V.mul(V.add(a, c), 0.5), V.sub(c, a)); }); // si la viga ya estaba, sigue como estaba
        n.nuevo = !this.nudoEn(T.punto(n.p)); const d = this.conectar(T.punto(n.p), q.ap, q.ej); mapa.set(n.id, d.id); if (emp && !d.emp) d.emp = 'p' + nueva.get(n.parPz); if (n.uni && n.copiaU && !d.uni && !hay.has(d.id)) d.uni = { ...n.uni }; if (n.au && n.nuevo) d.au = 1;
      }
      for (const b of bs) {
        const g = pz.get(b.pz), giro = T.dir ? giroPara(T.punto(g.a), T.punto(g.c), T.dir(g.z)) : b.giro;
        R.ids.push(...this.tender(mapa.get(b.i), mapa.get(b.j), b.sec, { giro, ri: b.ri, rj: b.rj, pz: nueva.get(b.pz), ...(b.enr ? { enr: b.enr } : {}), ...(b.ac ? { ac: b.ac } : {}), ...(b.cai ? { cai: { ...b.cai } } : {}), ...(b.caj ? { caj: { ...b.caj } } : {}), ...(b.vgi ? { vgi: { ...b.vgi } } : {}), ...(b.vgj ? { vgj: { ...b.vgj } } : {}), ...(b.exi ? { exi: girarExtremo(b.exi, T.dir, plh.get(b.id + '/0')) } : {}), ...(b.exj ? { exj: girarExtremo(b.exj, T.dir, plh.get(b.id + '/1')) } : {}), ...(b.ani ? { ani: sinBarra(b.ani) } : {}), ...(b.anj ? { anj: sinBarra(b.anj) } : {}) }));
      }
      for (const n of base) if (n.copiaU) {
        const d = this.nudo(mapa.get(n.id)); hay.add(d.id); if (!n.un || !n.nuevo) continue; if (n.un[0] !== 'b') { d.un = n.un; continue; }
        const o = bs.find(b => 'b' + b.id === n.un), t = o && this.barras.find(b => b.pz === nueva.get(o.pz) && (b.i === d.id || b.j === d.id)); if (t) d.un = 'b' + t.id;
      }
      copiarZapatas(this, base.filter(n => n.nuevo).map(n => n.id), mapa, T.dir, giroZ, apoyos);
      if (unir) for (const [o, d] of mapa) R.ids.push(...this.tender(prev.get(o), d, sec, { pz: this.sp++ }));
      prev = mapa;
    }
    return R;
  }
  /* Barra entre dos nudos que conecta con los nudos que encuentra y omite lo ya ocupado por otra barra */
  tender(i, j, sec, extra) {
    if (i === j) return [];
    const a = this.pos(i), u = V.sub(this.pos(j), a), L = V.len(u), l = [[0, i], [L, j]];
    if (!esTirante(sec)) for (const n of this.nudos) { const r = V.sub([n.x, n.y, n.z], a), t = V.dot(r, u) / L; if (t > TOL && t < L - TOL && V.len(V.sub(r, V.mul(u, t / L))) < TOL) l.push([t, n.id]); }
    l.sort((p, q) => p[0] - q[0]); const ids = [];
    for (let k = 1; k < l.length; k++) {
      if (this.ocupado(V.add(a, V.mul(u, (l[k - 1][0] + l[k][0]) / 2 / L)), u)) continue;
      const { cai, caj, vgi, vgj, exi, exj, ...x } = extra, pri = k === 1, ult = k === l.length - 1; ids.push(this.crearBarra(l[k - 1][1], l[k][1], sec, { ...x, ri: pri ? extra.ri || 0 : 0, rj: ult ? extra.rj || 0 : 0, ...(cai && pri ? { cai } : {}), ...(caj && ult ? { caj } : {}), ...(vgi && pri ? { vgi } : {}), ...(vgj && ult ? { vgj } : {}), ...(exi && pri ? { exi } : {}), ...(exj && ult ? { exj } : {}) }).id);
    }
    return ids;
  }
  asignar(ids, sec) {
    const pz = new Set(ids.map(i => this.barra(i).pz));
    if (esTirante(sec)) for (const z of pz) {
      if (this.cargas.some(c => c.pz === z)) throw new Error(`La barra ${this.nombreBarra(this.barras.find(b => b.pz === z).id)} tiene cargas aplicadas, y un tirante no puede recibirlas. Bórralas antes.`);
      const p = this._pieza(this.barras.filter(b => b.pz === z)), medio = p.bs.slice(1).map(b => b.i);
      if (medio.some(n => this.nudo(n).ap.some(Boolean) || this.barras.filter(b => b.i === n || b.j === n).length > 2)) throw new Error(`La barra B${p.id} tiene apoyos u otras barras en puntos intermedios. Un tirante solo puede unirse por sus extremos.`);
      medio.forEach(n => this.quitarIntermedio(n)); this.nudos = this.nudos.filter(n => !medio.includes(n.id));
    }
    this.barras.forEach(b => { if (pz.has(b.pz)) b.sec = JSON.parse(JSON.stringify(sec)); });
  }
  /* Envolvente convexa de los nudos en el plano dado, en orden antihorario vista desde su normal */
  envolvente(ids, pl) {
    const e = Math.abs(pl.n[2]) < 0.9 ? V.norm(V.cross([0, 0, 1], pl.n)) : V.norm(V.cross([0, 1, 0], pl.n)), f = V.cross(pl.n, e);
    const P = ids.map(i => { const r = V.sub(this.pos(i), pl.p); return { i, x: V.dot(r, e), y: V.dot(r, f) }; }).sort((a, b) => a.x - b.x || a.y - b.y);
    const media = l => { const o = []; for (const p of l) { while (o.length > 1) { const a = o[o.length - 2], b = o[o.length - 1]; if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > TOL * Math.hypot(p.x - a.x, p.y - a.y)) break; o.pop(); } o.push(p); } o.pop(); return o; };
    return [...media(P), ...media([...P].reverse())].map(p => p.i);
  }
  /* Esquinas del cuadrilátero que forman los nudos: {esquinas}, {} si aún faltan o {error} */
  esquinas(ids) {
    if (ids.length < 3) return {}; const pl = this.planoDe(ids); if (!pl) return {};
    if (ids.some(i => Math.abs(V.dot(V.sub(this.pos(i), pl.p), pl.n)) >= 2 * TOL)) return { error: 'Lo elegido no está en un mismo plano. Empieza de nuevo.' };
    const H = this.envolvente(ids, pl);
    if (H.length > 4) return { error: 'Lo elegido tiene más de cuatro esquinas. Empieza de nuevo.' };
    return H.length === 4 ? { esquinas: H } : ids.length > 3 ? { error: 'Con lo elegido no se forma un recuadro de cuatro esquinas. Empieza de nuevo.' } : {};
  }
  crearCruz(q, sec) { return [...this.tender(q[0], q[2], sec, {}), ...this.tender(q[1], q[3], sec, {})]; }
  /* ¿pasa por p alguna barra con la dirección d? */
  ocupado(p, d) {
    const l = V.len(d);
    return this.barras.some(b => { const a = this.pos(b.i), w = V.sub(this.pos(b.j), a), m = V.len(w); if (m < TOL) return false; const t = V.dot(V.sub(p, a), w) / (m * m); return t > 0 && t < 1 && V.len(V.sub(p, V.add(a, V.mul(w, t)))) < 2 * TOL && V.len(V.cross(w, d)) < 1e-3 * l * m; });
  }
  /* Plano que pasa por los nudos dados: {p, n}, o null si están alineados */
  planoDe(ids) {
    const P = ids.map(i => this.pos(i)); if (P.length < 3) return null;
    const lejos = (f) => P.reduce((m, q) => f(q) > f(m) ? q : m), b = lejos(q => V.len(V.sub(q, P[0]))), u = V.sub(b, P[0]); if (V.len(u) < TOL) return null;
    const c = lejos(q => V.len(V.cross(u, V.sub(q, P[0])))), n = V.cross(u, V.sub(c, P[0])); if (V.len(n) / V.len(u) < 2 * TOL) return null;
    return { p: P[0], n: V.norm(n) };
  }
  enPlano({ p, n }) {
    const nudos = new Set(this.nudos.filter(q => Math.abs(V.dot(V.sub([q.x, q.y, q.z], p), n)) < 2 * TOL).map(q => q.id));
    return { nudos, barras: new Set(this.barras.filter(b => nudos.has(b.i) && nudos.has(b.j)).map(b => b.id)) };
  }
  mover(nudos, barras, v) {
    const ids = new Set(nudos); this.barras.forEach(b => { if (barras.has(b.id)) { ids.add(b.i); ids.add(b.j); } });
    for (const w of pantallas(this)) if (w.z.bs.every(b => ids.has(b.i) && ids.has(b.j))) for (const n of this.nudos) if (dentroPantalla(w, [n.x, n.y, n.z])) ids.add(n.id); // con el muro va lo que tiene enganchado
    for (const n of this.nudos) if (ids.has(n.id)) { n.x += v[0]; n.y += v[1]; n.z += v[2]; }
  }
  /* Entramado espacial: luces en X, en Y y alturas */
  entramado(o, lx, ly, hz, secPilar, secViga, apoyo) {
    const ac = l => l.reduce((r, v) => [...r, r[r.length - 1] + v], [0]);
    const X = ac(lx), Y = ac(ly), Z = ac(hz);
    const N = Z.map((z, k) => Y.map(y => X.map(x => this.crearNudo([o[0] + x, o[1] + y, o[2] + z], k === 0 ? APOYOS[apoyo].gdl : null).id)));
    for (let k = 1; k < Z.length; k++) for (let j = 0; j < Y.length; j++) for (let i = 0; i < X.length; i++) {
      this.crearBarra(N[k - 1][j][i], N[k][j][i], secPilar);
      if (i) this.crearBarra(N[k][j][i - 1], N[k][j][i], secViga);
      if (j) this.crearBarra(N[k][j - 1][i], N[k][j][i], secViga);
    }
  }

  /* Crea el nudo y, si cae sobre barras existentes, las parte para conectarlas */
  conectar(p, ap, ej) {
    const n = this.crearNudo(p, ap, ej), q = [n.x, n.y, n.z];
    for (const b of [...this.barras]) {
      if (esTirante(b.sec)) continue; // un tirante solo se une por sus extremos
      const a = this.pos(b.i), u = V.sub(this.pos(b.j), a), L = V.len(u); if (L < TOL) continue; const t = V.dot(V.sub(q, a), u) / L;
      if (t > TOL && t < L - TOL && V.len(V.sub(q, V.add(a, V.mul(u, t / L)))) < TOL) this.partir(b, n.id);
    }
    return n;
  }

  /* --- reparto de barras --- */
  /* Recta de la barra principal, prolongada por las barras de «ids» alineadas y contiguas a ella */
  lineaPrincipal(ids, main, inv) {
    const b = this.barra(main), a = this.pos(b.i), u = V.norm(V.sub(this.pos(b.j), a)), dentro = new Set([main]); let lo = 0, hi = this.largo(b);
    if (hi < TOL) throw new Error(`La barra B${main} tiene longitud nula.`);
    for (let sigue = true; sigue;) {
      sigue = false;
      for (const id of ids) {
        if (dentro.has(id)) continue; const q = this.barra(id), e = [q.i, q.j].map(n => V.sub(this.pos(n), a)), s = e.map(r => V.dot(r, u));
        if (e.some((r, k) => V.len(V.sub(r, V.mul(u, s[k]))) > TOL) || Math.max(...s) < lo - TOL || Math.min(...s) > hi + TOL) continue;
        lo = Math.min(lo, ...s); hi = Math.max(hi, ...s); dentro.add(id); sigue = true;
      }
    }
    const extremos = [lo, hi].map(s => V.add(a, V.mul(u, s)));
    return { o: extremos[inv ? 1 : 0], u: inv ? V.mul(u, -1) : u, L: hi - lo, dentro, extremos };
  }
  /* Calcula las barras perpendiculares a la principal, en el plano de las seleccionadas, sin modificar el modelo.
     Cada una va de extremo a extremo de las barras que cruza y se apoya también en las intermedias. */
  reparto(ids, main, inv, ini, paso) {
    if (new Set(ids.map(i => this.barra(i).pz)).size < 3) throw new Error('Selecciona al menos tres barras.');
    const { o, u, L, dentro } = this.lineaPrincipal(ids, main, inv), otras = ids.filter(i => !dentro.has(i)).map(i => this.barra(i));
    let v = null, m = TOL;
    for (const b of otras) for (const n of [b.i, b.j]) { const r = V.sub(this.pos(n), o), w = V.sub(r, V.mul(u, V.dot(r, u))); if (V.len(w) > m) { m = V.len(w); v = w; } }
    if (!v) throw new Error('Las barras están alineadas: no definen un plano.');
    v = V.norm(v); const n = V.cross(u, v), fuera = otras.filter(b => [b.i, b.j].some(k => Math.abs(V.dot(V.sub(this.pos(k), o), n)) > 2 * TOL));
    if (fuera.length) throw new Error(`Las barras no están en un mismo plano. Revisa ${[...new Set(fuera.map(b => this.nombreBarra(b.id)))].join(', ')}.`);
    if (ini > L + TOL) throw new Error(`El inicio queda fuera de la barra principal, que mide ${L.toFixed(2).replace('.', ',')} m.`);
    if ((L - ini) / paso > 500) throw new Error('Salen más de 500 barras. Aumenta el intereje.');
    const seg = otras.map(b => [b.i, b.j].map(k => { const r = V.sub(this.pos(k), o); return [V.dot(r, u), V.dot(r, v)]; }));
    // barras del modelo paralelas a las repartidas, para no duplicarlas
    const par = this.barras.map(b => [this.pos(b.i), this.pos(b.j)]).filter(([a, c]) => { const d = V.sub(c, a), l = V.len(d); return l > TOL && V.len(V.cross(d, v)) < 1e-3 * l; });
    const ocupado = p => par.some(([a, c]) => { const d = V.sub(c, a), t = V.dot(V.sub(p, a), d) / V.dot(d, d); return t > 0 && t < 1 && V.len(V.sub(p, V.add(a, V.mul(d, t)))) < 2 * TOL; });
    const R = { o, u, v, n, L, sitios: [], sinApoyo: 0, existentes: 0, sobrante: L };
    for (let k = 0; ini + k * paso <= L + TOL; k++) {
      const s = Math.min(L, ini + k * paso), t = [0]; R.sobrante = L - s;
      for (const [a, b] of seg) {
        const ds = b[0] - a[0]; if (Math.abs(ds) < TOL || s < Math.min(a[0], b[0]) - TOL || s > Math.max(a[0], b[0]) + TOL) continue;
        t.push(a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (s - a[0]) / ds)));
      }
      t.sort((a, b) => a - b); const ts = t.filter((x, i) => !i || x - t[i - 1] > 2 * TOL);
      if (ts.length < 2) { R.sinApoyo++; continue; }
      const pts = ts.map(x => V.add(o, V.add(V.mul(u, s), V.mul(v, x)))), libre = pts.slice(1).map((p, i) => !ocupado(V.mul(V.add(p, pts[i]), 0.5)));
      if (!libre.some(Boolean)) { R.existentes++; continue; }
      R.sitios.push({ pts, libre, largo: ts[ts.length - 1] - ts[0] });
    }
    return R;
  }
  /* perp: orienta el canto de la sección según la normal al plano. Devuelve los id creados */
  crearReparto(r, sec, art, perp) {
    const ids = []; if (esTirante(sec)) throw new Error('La sección del panel es un tirante. Elige un perfil para las barras del reparto.');
    for (const { pts, libre } of r.sitios) {
      const e = ejesLocales(pts[0], pts[pts.length - 1]), g = V.dot(r.n, e.z) < -1e-9 ? V.mul(r.n, -1) : r.n;
      const giro = perp ? Math.round(Math.atan2(-V.dot(g, e.y), V.dot(g, e.z)) * 18e5 / Math.PI) / 1e4 + 0 : 0;
      const nd = pts.map((p, i) => libre[i] || libre[i - 1] ? this.conectar(p).id : 0);
      const pz = this.sp++;
      libre.forEach((q, i) => { if (q) ids.push(this.crearBarra(nd[i], nd[i + 1], sec, { giro, pz, ri: art && i === 0 ? 1 : 0, rj: art && i === libre.length - 1 ? 1 : 0 }).id); });
    }
    return ids;
  }

  /* --- comprobaciones geométricas --- */
  comprobar() {
    const R = [], P = new Map(this.nudos.map(n => [n.id, [n.x, n.y, n.z]]));
    const av = (nivel, texto, nudos = [], barras = [], arreglo = null, boton = '') => R.push({ nivel, texto, nudos, barras, arreglo, boton });
    const nom = new Map(this.piezas().flatMap(p => p.bs.map(b => [b.id, 'B' + p.id])));
    if (!this.nudos.length) return R;
    if (!this.nudos.some(n => n.ap.some(Boolean))) av('error', 'La estructura no tiene ningún apoyo.');
    for (let a = 0; a < this.nudos.length; a++) for (let b = a + 1; b < this.nudos.length; b++) {
      const p = this.nudos[a], q = this.nudos[b];
      if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < TOL) av('error', `Los nudos N${p.id} y N${q.id} coinciden.`, [p.id, q.id], [], () => this.fusionar(p.id, q.id), 'Fusionar');
    }
    const usados = new Set(this.barras.flatMap(b => [b.i, b.j])), cogidos = new Set(this.cargas.map(c => c.n)), W = pantallas(this), sueltos = this.nudos.filter(n => !usados.has(n.id) && !(cogidos.has(n.id) && W.some(w => dentroPantalla(w, P.get(n.id))))).map(n => n.id);
    if (sueltos.length) av('aviso', `${sueltos.length === 1 ? 'Nudo sin barras' : 'Nudos sin barras'}: ${sueltos.map(i => 'N' + i).join(', ')}.`, sueltos, [], () => this.borrar(new Set(sueltos), new Set()), 'Borrar');
    const caja = this.barras.map(b => { const a = P.get(b.i), c = P.get(b.j); return [0, 1, 2].flatMap(k => [Math.min(a[k], c[k]) - TOL, Math.max(a[k], c[k]) + TOL]); });
    const pares = new Map();
    this.barras.forEach((b, ib) => {
      const a = P.get(b.i), c = P.get(b.j), u = V.sub(c, a), L2 = V.dot(u, u), B = caja[ib];
      const k = [b.i, b.j].sort((x, y) => x - y).join();
      if (pares.has(k)) av('error', `Las barras ${nom.get(pares.get(k))} y ${nom.get(b.id)} unen los mismos nudos.`, [], [pares.get(k), b.id], () => this.borrar(new Set(), new Set([b.id])), `Borrar ${nom.get(b.id)}`);
      else pares.set(k, b.id);
      if (L2 < TOL * TOL) { av('error', `La barra ${nom.get(b.id)} tiene longitud nula.`, [], [b.id]); return; }
      for (const n of this.nudos) {
        if (n.id === b.i || n.id === b.j) continue; const p = P.get(n.id);
        if (p[0] < B[0] || p[0] > B[1] || p[1] < B[2] || p[1] > B[3] || p[2] < B[4] || p[2] > B[5]) continue;
        const t = V.dot(V.sub(p, a), u) / L2, L = Math.sqrt(L2);
        if (t * L > TOL && (1 - t) * L > TOL && V.len(V.sub(p, V.add(a, V.mul(u, t)))) < TOL)
          if (esTirante(b.sec)) av('aviso', `El tirante ${nom.get(b.id)} pasa por el nudo N${n.id} sin unirse a él.`, [n.id], [b.id], () => { const q = this.partir(b, n.id); if (q) q.pz = this.sp++; }, 'Partirlo en dos tirantes');
          else av('aviso', `El nudo N${n.id} está sobre la barra ${nom.get(b.id)} sin conectar con ella.`, [n.id], [b.id], () => this.partir(b, n.id), 'Conectar');
      }
      for (let ic = ib + 1; ic < this.barras.length; ic++) {
        const C = caja[ic]; if (B[0] > C[1] || C[0] > B[1] || B[2] > C[3] || C[2] > B[3] || B[4] > C[5] || C[4] > B[5]) continue;
        const q = this.barras[ic]; if (esTirante(b.sec) || esTirante(q.sec)) continue; // los tirantes se cruzan sin unirse
        if ([q.i, q.j].includes(b.i) || [q.i, q.j].includes(b.j)) continue;
        const q0 = P.get(q.i), q1 = P.get(q.j), r = distSegmentos(a, c, q0, q1); if (!r || r.d > TOL) continue;
        const L = Math.sqrt(L2), M = V.len(V.sub(q1, q0));
        if (r.s * L > TOL && (1 - r.s) * L > TOL && r.t * M > TOL && (1 - r.t) * M > TOL)
          av('aviso', `Las barras ${nom.get(b.id)} y ${nom.get(q.id)} se cruzan sin nudo común.`, [], [b.id, q.id],
            () => { const n = this.crearNudo(V.add(a, V.mul(u, r.s))); this.partir(b, n.id); this.partir(q, n.id); }, 'Crear nudo');
      }
    });
    // partes independientes
    const padre = new Map(this.nudos.map(n => [n.id, n.id])), raiz = i => { while (padre.get(i) !== i) i = padre.get(i); return i; };
    this.barras.forEach(b => padre.set(raiz(b.i), raiz(b.j))); for (const g of enganches(this).lista) g.ids.forEach(i => padre.set(raiz(i), raiz(g.mae)));
    for (const q of imposibles(this)) av('error', q.texto, q.nudos, q.barras); avisosPantallas(this).forEach(q => R.push(q)); avisosHormigon(this).forEach(q => R.push(q));
    const grupos = new Map(); for (const n of this.nudos) if (usados.has(n.id)) { const r = raiz(n.id); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(n); }
    if (grupos.size > 1) {
      av('aviso', `Hay ${grupos.size} partes de la estructura sin conexión entre sí.`);
      if (this.nudos.some(n => n.ap.some(Boolean))) for (const g of grupos.values()) if (!g.some(n => n.ap.some(Boolean))) {
        const s = new Set(g.map(n => n.id));
        av('error', `La parte que contiene N${g[0].id} no tiene apoyos.`, [...s], this.barras.filter(b => s.has(b.i)).map(b => b.id));
      }
    }
    return R;
  }
}
