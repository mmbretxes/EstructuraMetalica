/* Orientación de los apoyos. Cada nudo guarda «ap» (movimientos impedidos en los ejes del apoyo) y «ej», su orientación:
   null = horizontal, con los ejes globales
   {t:'ang', i, a, g}           plano inclinado i grados respecto a la horizontal, hacia el rumbo a (0 = X, 90 = Y)
   {t:'barra'|'para', b, d, g, v}  plano perpendicular o paralelo a una barra
   {t:'bis', b, d, g, v}        perpendicular a la bisectriz de dos barras
   {t:'todas', d, g, v}         perpendicular a la bisectriz de todas las barras del nudo
   b: barras de referencia; d: sus direcciones desde el nudo; g: giro en su plano; v: sentido invertido.
   Ejes del apoyo: z perpendicular a su plano, hacia la estructura; y horizontal; x según la pendiente */
'use strict';
const _rad = Math.PI / 180, _red = (v, n = 1e6) => Math.round(v * n) / n + 0;

function normalApoyo(e) {
  if (!e) return [0, 0, 1];
  if (e.t === 'ang') { const s = Math.sin(e.i * _rad); return [s * Math.cos(e.a * _rad), s * Math.sin(e.a * _rad), Math.cos(e.i * _rad)]; }
  const n = e.t === 'para' ? ejesLocales([0, 0, 0], e.d[0]).z : V.norm(e.d.reduce(V.add)); return e.v ? V.mul(n, -1) : n;
}
function _base(n, g) {
  const y0 = Math.hypot(n[0], n[1]) < 1e-6 ? [0, 1, 0] : V.norm(V.cross([0, 0, 1], n)), x0 = V.cross(y0, n), c = Math.cos(g * _rad), s = Math.sin(g * _rad), x = V.add(V.mul(x0, c), V.mul(y0, s));
  return { x, y: V.cross(n, x), z: n };
}
const ejesApoyo = e => e ? _base(normalApoyo(e), e.g) : { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
/* Orientación por ángulos que reproduce los ejes dados */
function ejeDesde(x, z) {
  const i = Math.acos(Math.max(-1, Math.min(1, z[2]))) / _rad, a = Math.hypot(z[0], z[1]) < 1e-6 ? 0 : (Math.atan2(z[1], z[0]) / _rad + 360) % 360, b = _base(z, 0);
  return { t: 'ang', i: _red(i), a: _red(a), g: _red(Math.atan2(V.dot(x, b.y), V.dot(x, b.x)) / _rad) };
}
const comoAngulo = e => { const t = ejesApoyo(e); return ejeDesde(t.x, t.z); };

function validarEje(e) {
  if (!e) return null; const f = v => { if (!Number.isFinite(v)) throw new Error('Orientación de apoyo no válida en el archivo'); return v; };
  if (e.t === 'ang') return { t: 'ang', i: f(e.i), a: f(e.a), g: f(e.g || 0) };
  const n = { barra: 1, para: 1, bis: 2, todas: 1 }[e.t]; if (!n || !Array.isArray(e.d) || e.d.length !== n || e.d.some(d => !Array.isArray(d) || d.length !== 3)) throw new Error('Orientación de apoyo no válida en el archivo');
  return { t: e.t, b: Array.from({ length: e.t === 'todas' ? 0 : n }, (_, k) => Number.isInteger(e.b && e.b[k]) ? e.b[k] : 0), d: e.d.map(d => d.map(f)), g: f(e.g || 0), v: e.v ? 1 : 0 };
}

/* Apoyo copiado: f gira las direcciones (null si solo se desplaza). Conserva la referencia a las barras si sigue siendo válida */
function transformarApoyo(ap, e, f) {
  const suelta = e && e.b && e.b.length ? { ...e, b: e.b.map(() => 0) } : e && comoAngulo(e);
  if (!f) return { ap: [...ap], ej: suelta };
  const t = ejesApoyo(e), x = f(t.x), z = f(t.z);
  if (!e) { const q = girarApoyo(ap, f); if (q) return { ap: q, ej: null }; }
  else if (suelta.b) { const q = { ...suelta, d: e.d.map(f) }, r = ejesApoyo(q); if (V.dot(r.x, x) > 1 - 1e-9 && V.dot(r.z, z) > 1 - 1e-9) return { ap: [...ap], ej: q }; }
  return { ap: [...ap], ej: ejeDesde(x, z) };
}

Object.assign(Modelo.prototype, {
  /* Barras que llegan al nudo, con su dirección hacia fuera y el nudo opuesto de la barra completa */
  barrasEn(id) {
    const o = this.pos(id); return this.barras.filter(b => b.i === id || b.j === id).map(b => { const k = b.i === id ? b.j : b.i, p = this.pieza(b.id); return { b: b.id, d: V.norm(V.sub(this.pos(k), o)), nombre: 'B' + p.id, hacia: b.i === id ? p.j : p.i }; });
  },
  /* Orientación referida a barras del nudo; null si no define ninguna dirección */
  ejeReferido(id, t, bs = []) {
    const l = this.barrasEn(id), d = t === 'todas' ? [l.map(q => q.d).reduce(V.add, [0, 0, 0])] : bs.map(b => (l.find(q => q.b === b) || {}).d);
    if (d.some(q => !q) || V.len(d.reduce(V.add, [0, 0, 0])) < 1e-3) return null;
    return { t, b: t === 'todas' ? [] : [...bs], d: t === 'todas' ? [V.norm(d[0])] : d, g: 0, v: 0 };
  },
  /* Actualiza los apoyos referidos a barras; si la referencia desaparece, conserva la orientación por sus ángulos */
  revisarApoyos() {
    for (const n of this.nudos) {
      if (!n.ej) continue; if (!n.ap.some(Boolean)) { n.ej = null; continue; } if (n.ej.t === 'ang') continue;
      const e = n.ej, l = this.barras.filter(b => b.i === n.id || b.j === n.id).map(b => ({ b: b.id, d: V.norm(V.sub(this.pos(b.i === n.id ? b.j : b.i), this.pos(n.id))) }));
      const bs = e.b.map((b, k) => { const q = l.find(q => q.b === b) || l.find(q => V.dot(q.d, e.d[k]) > 1 - 1e-6); return q ? q.b : 0; });
      const q = bs.includes(0) ? null : this.ejeReferido(n.id, e.t, bs); n.ej = q ? { ...q, g: e.g, v: e.v } : comoAngulo(e);
    }
  },
});

/* Nombres para la interfaz */
/* Direcciones en las que un apoyo deja moverse al nudo: vacío si no desliza */
function libresApoyo(n) { const t = ejesApoyo(n.ej); return n.ap.some(Boolean) ? [t.x, t.y, t.z].filter((v, i) => !n.ap[i]) : []; }
function nombreApoyo(n) {
  const k = tipoApoyo(n.ap); if (k === 'otro') return 'Personalizado'; return nombreTipo(k, n.ej);
}
function nombreTipo(k, e) {
  if (!e || !k.startsWith('desliz')) return APOYOS[k].nombre;
  if (k === 'deslizXY') return 'Deslizante en todo su plano'; return e.g ? `Deslizante según su eje ${k === 'deslizX' ? 'x' : 'y'}` : k === 'deslizX' ? 'Deslizante según la pendiente' : 'Deslizante en horizontal';
}
const CARAS = [['suelo', 'Suelo'], ['ang:180:0', 'Techo'], ['ang:90:0', 'Pared, mirando a +X'], ['ang:90:180', 'Pared, mirando a −X'], ['ang:90:90', 'Pared, mirando a +Y'], ['ang:90:270', 'Pared, mirando a −Y']];
function claveEje(e) { if (!e) return 'suelo'; if (e.t !== 'ang') return [e.t, ...e.b].join(':'); const k = `ang:${fmtNum(e.i)}:${fmtNum(e.a)}`; return CARAS.some(c => c[0] === k) ? k : 'ang'; }
const fmtNum = v => String(_red(v, 1e4));
/* Opciones de orientación de un nudo: caras fijas, barras y bisectrices */
function opcionesEje(m, id) {
  const l = m.barrasEn(id), de = q => `${q.nombre} (hacia N${q.hacia})`, o = l.map(q => ['barra:' + q.b, `Perpendicular a ${de(q)}`]);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (V.len(V.add(l[i].d, l[j].d)) > 1e-3) o.push([`bis:${l[i].b}:${l[j].b}`, l[i].nombre === l[j].nombre ? `Bisectriz de ${l[i].nombre}` : `Bisectriz de ${l[i].nombre} y ${l[j].nombre}`]);
  if (l.length > 2 && m.ejeReferido(id, 'todas')) o.push(['todas', 'Bisectriz de todas las barras']);
  return [...o, ...l.map(q => ['para:' + q.b, `Paralelo a ${de(q)}`])];
}
/* Orientación que corresponde a una clave para el nudo n */
function ejeDeClave(m, n, k) {
  const [t, ...r] = k.split(':'); if (t === 'suelo') return null; if (t === 'ang') return r.length ? { t, i: +r[0], a: +r[1], g: 0 } : comoAngulo(n.ej);
  const e = m.ejeReferido(n.id, t, r.map(Number)); if (!e) throw new Error(`En N${n.id} las barras no definen una bisectriz.`); return e;
}
