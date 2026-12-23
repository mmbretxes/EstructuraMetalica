/* Cargas: hipótesis, planos de carga con reparto por área tributaria, cargas en barras y nudos, y combinaciones (CTE DB-SE).
   Unidades: kN, m. Los vectores resueltos están en ejes globales.
   m.hip    [{id, nombre, tipo, pp}]         pp = incluye el peso propio de las barras
   m.planos [{id, nombre, cont}]             cont = esquinas (id de nudo) en orden; la normal, por la regla de la mano derecha, mira hacia fuera
   m.cargas [{id, hip, t, ...}]
     t:'sup'   plano, q (kN/m²), dir, ref ('real' | 'planta')
     t:'lin'   pz, q1, q2 (kN/m), a, b (fracción de la barra completa), dir
     t:'pun'   pz, P (kN), s (fracción), dir
     t:'nudo'  n, F [Fx, Fy, Fz, Mx, My, Mz]
   dir: {t:'X+'|'X-'|'Y+'|'Y-'|'Z+'|'Z-'|'n'|'ly'|'lz'} o {t:'ang', a: rumbo, e: elevación} */
'use strict';

/* CTE DB-SE, tabla 4.2: ψ0, ψ1, ψ2 */
const TIPOS_HIP = {
  perm:   { nombre: 'Permanente', fam: 'G' },
  usoA:   { nombre: 'Uso A: residencial', fam: 'uso', psi: [0.7, 0.5, 0.3] },
  usoB:   { nombre: 'Uso B: administrativo', fam: 'uso', psi: [0.7, 0.5, 0.3] },
  usoC:   { nombre: 'Uso C: acceso al público', fam: 'uso', psi: [0.7, 0.7, 0.6] },
  usoD:   { nombre: 'Uso D: comercial', fam: 'uso', psi: [0.7, 0.7, 0.6] },
  usoE:   { nombre: 'Uso E: tráfico y aparcamiento', fam: 'uso', psi: [0.7, 0.7, 0.6] },
  usoG:   { nombre: 'Uso G: cubierta solo para conservación', fam: 'mant', psi: [0, 0, 0] },
  nieve:  { nombre: 'Nieve, altitud hasta 1.000 m', fam: 'nieve', psi: [0.5, 0.2, 0] },
  nieveA: { nombre: 'Nieve, altitud mayor de 1.000 m', fam: 'nieve', psi: [0.7, 0.5, 0.2] },
  viento: { nombre: 'Viento', fam: 'viento', psi: [0.6, 0.5, 0] },
};
/* CTE DB-SE, tabla 4.1, resistencia: permanente desfavorable y favorable, variable desfavorable */
const COEF_CTE = { gd: 1.35, gf: 0.8, q: 1.5 };
const HIP_INICIALES = () => [{ id: 1, nombre: 'Peso propio', tipo: 'perm', pp: 1 }, { id: 2, nombre: 'Cargas muertas', tipo: 'perm', pp: 0 }, { id: 3, nombre: 'Uso', tipo: 'usoA', pp: 0 }, { id: 4, nombre: 'Nieve', tipo: 'nieve', pp: 0 }, { id: 5, nombre: 'Viento', tipo: 'viento', pp: 0 }];
const GRAVEDAD = 9.81e-3; // kg → kN
const DIRS = { 'X+': [1, 0, 0], 'X-': [-1, 0, 0], 'Y+': [0, 1, 0], 'Y-': [0, -1, 0], 'Z+': [0, 0, 1], 'Z-': [0, 0, -1] };
function vectorDir(d, normal, ejes) {
  if (d.t === 'v') return d.v; // vector ya calculado (vista de combinaciones)
  if (DIRS[d.t]) return DIRS[d.t]; if (d.t === 'n') return V.mul(normal, -1); if (d.t === 'ly') return ejes.y; if (d.t === 'lz') return ejes.z;
  const a = d.a * _rad, e = d.e * _rad; return [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)];
}

/* ---------- Geometría plana ---------- */
const _p2 = {
  area: P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2,
  dentro(P, x, y) { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) d = !d; return d; },
  dist(a, b, x, y) { const ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy))); return Math.hypot(a[0] + ux * t - x, a[1] + uy * t - y); },
  borde(P, x, y) { return P.some((p, i) => _p2.dist(p, P[(i + 1) % P.length], x, y) < 2 * TOL); },
  /* distancia hasta salir del polígono desde (x, y) en la dirección d */
  salida(P, x, y, dx, dy) {
    let m = Infinity;
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], D = dx * ey - dy * ex; if (Math.abs(D) < 1e-12) return;
      const t = ((a[0] - x) * ey - (a[1] - y) * ex) / D, s = ((a[0] - x) * dy - (a[1] - y) * dx) / D; if (t > 1e-5 && s > -1e-9 && s < 1 + 1e-9) m = Math.min(m, t);
    });
    return m;
  },
};

const _repartos = new Map();
Object.assign(Modelo.prototype, {
  /* ---------- Contorno de un plano de cargas ---------- */
  /* A partir de barras y nudos elegidos. Si las barras cierran un polígono, su contorno exterior; si no, la envolvente de sus extremos */
  contornoDe(barras, nudos) {
    const bs = this.barras.filter(b => barras.has(b.id)), ids = new Set(nudos); bs.forEach(b => { ids.add(b.i); ids.add(b.j); }); const l = [...ids];
    if (l.length < 3) throw new Error('Selecciona las barras que cierran el plano, o al menos tres nudos.');
    const pl = this.planoDe(l); if (!pl) throw new Error('Lo seleccionado está alineado: no define un plano.');
    if (l.some(i => Math.abs(V.dot(V.sub(this.pos(i), pl.p), pl.n)) >= 2 * TOL)) throw new Error('Lo seleccionado no está en un mismo plano.');
    const media = P => P.reduce((s, p) => V.add(s, V.mul(p, 1 / P.length)), [0, 0, 0]), cen = media(this.nudos.map(q => [q.x, q.y, q.z])), med = media(l.map(i => this.pos(i)));
    if (Math.abs(pl.n[2]) > 1e-3 ? pl.n[2] < 0 : V.dot(pl.n, V.sub(med, cen)) < 0) pl.n = V.mul(pl.n, -1); // hacia arriba o hacia fuera
    const { e, f } = this._base2(pl), xy = new Map(l.map(i => { const r = V.sub(this.pos(i), pl.p); return [i, [V.dot(r, e), V.dot(r, f)]]; }));
    let cont = this._caraExterior(bs, xy);
    if (cont) { const P = cont.map(k => xy.get(k)); if (l.some(i => { const p = xy.get(i); return !_p2.dentro(P, ...p) && !_p2.borde(P, ...p); })) cont = null; }
    const cerrado = !!cont; if (!cont) cont = this.envolvente(l, pl);
    cont = cont.filter((i, k) => {
      const a = xy.get(cont[(k + cont.length - 1) % cont.length]), b = xy.get(i), c = xy.get(cont[(k + 1) % cont.length]);
      return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > TOL * Math.hypot(c[0] - a[0], c[1] - a[1]);
    });
    const libres = cont.map((i, k) => [i, cont[(k + 1) % cont.length]]).filter(([i, j]) => { const a = this.pos(i), d = V.sub(this.pos(j), a); return [0.13, 0.37, 0.61, 0.87].some(t => !this.ocupado(V.add(a, V.mul(d, t)), d)); });
    return { cont, cerrado, libres };
  },
  _base2(pl) { const e = Math.abs(pl.n[2]) < 0.9 ? V.norm(V.cross([0, 0, 1], pl.n)) : V.norm(V.cross([0, 1, 0], pl.n)); return { e, f: V.cross(pl.n, e) }; },
  /* Contorno exterior de un conjunto de barras; null si hay extremos sueltos o no cierran un único polígono */
  _caraExterior(bs, xy) {
    const ad = new Map(); for (const b of bs) for (const [a, c] of [[b.i, b.j], [b.j, b.i]]) { if (!ad.has(a)) ad.set(a, []); ad.get(a).push(c); }
    if (!ad.size || [...ad.values()].some(v => v.length < 2)) return null;
    const ini = [...ad.keys()].reduce((m, i) => { const p = xy.get(i), q = xy.get(m); return p[0] < q[0] - 1e-9 || (Math.abs(p[0] - q[0]) <= 1e-9 && p[1] < q[1]) ? i : m; });
    const ang = (a, b) => Math.atan2(xy.get(b)[1] - xy.get(a)[1], xy.get(b)[0] - xy.get(a)[0]), C = []; let v = ini, atras = Math.PI, prev = null;
    for (let k = 0; k <= bs.length; k++) {
      C.push(v); let w = null, m = 9;
      for (const c of ad.get(v)) { if (c === prev) continue; let d = (ang(v, c) - atras) % (2 * Math.PI); if (d < 0) d += 2 * Math.PI; if (d <= 1e-9) d += 2 * Math.PI; if (d < m) { m = d; w = c; } }
      if (w === null) return null; if (w === ini) return C.length > 2 ? C : null; if (C.includes(w)) return null; prev = v; atras = ang(w, v); v = w;
    }
    return null;
  },
  /* Coordenadas del plano de cargas: polígono 2D, normal y área */
  geometriaPlano(p) {
    const P = p.cont.map(i => this.pos(i)), n0 = P.reduce((s, a, i) => V.add(s, V.cross(V.sub(a, P[0]), V.sub(P[(i + 1) % P.length], P[0]))), [0, 0, 0]);
    if (V.len(n0) < 1e-6) throw new Error(`El plano «${p.nombre}» no tiene superficie.`);
    const pl = { p: P[0], n: V.norm(n0) }; if (P.some(q => Math.abs(V.dot(V.sub(q, pl.p), pl.n)) > 3 * TOL)) throw new Error(`Las esquinas del plano «${p.nombre}» ya no están en un mismo plano.`);
    const { e, f } = this._base2(pl), a2 = q => { const r = V.sub(q, pl.p); return [V.dot(r, e), V.dot(r, f)]; }, pol = P.map(a2); return { ...pl, e, f, a2, pol, P, area: _p2.area(pol) };
  },

  /* ---------- Reparto por área tributaria ----------
     Cada punto del plano carga sobre la barra más próxima. Devuelve, para cada barra, el ancho tributario w(s) en metros,
     y las áreas que corresponden a un punto (esquinas entrantes, extremos en voladizo). Los tirantes no reciben carga. */
  repartoPlano(p) {
    const clave = 'r' + p.id; if (this._memo && this._memo.has(clave)) return this._memo.get(clave);
    const G = this.geometriaPlano(p), { pol } = G, seg = [], piezas = this.piezas();
    // el reparto solo depende de la geometría: se reutiliza mientras no cambie
    const huella = G.P.join('|') + '#' + piezas.map(z => [z.pz, z.i, z.j, esTirante(z.sec) ? 1 : 0, this.pos(z.i), this.pos(z.j), z.bs.map(b => this.largo(b))].join()).join(';'), previo = _repartos.get(huella);
    if (previo) { const Z = new Map(piezas.map(z => [z.pz, z])), al = l => l.map(q => ({ ...q, z: Z.get(q.z.pz) })), R = { ...previo, G, barras: al(previo.barras), puntos: al(previo.puntos) }; if (this._memo) this._memo.set(clave, R); return R; }
    for (const z of piezas) {
      if (esTirante(z.sec)) continue;
      const A = this.pos(z.i), B = this.pos(z.j), L = V.len(V.sub(B, A)); if (L < TOL || [A, B].some(q => Math.abs(V.dot(V.sub(q, G.p), G.n)) > 3 * TOL)) continue;
      const a = G.a2(A), b = G.a2(B), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], c = [0, L], en = t => [a[0] + d[0] * t, a[1] + d[1] * t];
      pol.forEach((q, i) => {
        const r = pol[(i + 1) % pol.length], ex = r[0] - q[0], ey = r[1] - q[1], D = d[0] * ey - d[1] * ex, l = Math.hypot(ex, ey);
        if (Math.abs(D) > 1e-9 * l) { const t = ((q[0] - a[0]) * ey - (q[1] - a[1]) * ex) / D, s = ((q[0] - a[0]) * d[1] - (q[1] - a[1]) * d[0]) / D; if (s > -1e-6 && s < 1 + 1e-6) c.push(t); }
        else c.push((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]);
      });
      const cs = c.filter(t => t >= 0 && t <= L).sort((x, y) => x - y); let u = null;
      for (let k = 1; k < cs.length; k++) {
        if (cs[k] - cs[k - 1] < TOL) continue;
        const [x, y] = en((cs[k] + cs[k - 1]) / 2); if (!_p2.dentro(pol, x, y) && !_p2.borde(pol, x, y)) { u = null; continue; }
        if (u && cs[k - 1] - u.s1 < TOL) { u.s1 = cs[k]; u.b = en(cs[k]); } else seg.push(u = { z, L, d, en, s0: cs[k - 1], s1: cs[k], a: en(cs[k - 1]), b: en(cs[k]) });
      }
    }
    if (!seg.length) throw new Error(`En el plano «${p.nombre}» no hay barras que puedan recibir la carga.`);
    // mayor distancia t en la que (x, y) + t·d sigue teniendo a su origen como punto más próximo de las barras
    const alcance = (x, y, dx, dy, otros) => {
      const ok = t => otros.every(s => _p2.dist(s.a, s.b, x + dx * t, y + dy * t) >= t * (1 - 1e-7) - 1e-9); let hi = _p2.salida(pol, x, y, dx, dy);
      if (!Number.isFinite(hi) || !ok(Math.min(hi, 1e-3))) return 0; if (ok(hi)) return hi;
      let lo = 0; for (let k = 0; k < 34; k++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } return lo;
    };
    const barras = [], puntos = []; let tot = 0;
    for (const s of seg) {
      const cortes = [s.s0, s.s1]; let x0 = 0; for (const b of s.z.bs) { x0 += this.largo(b); if (x0 > s.s0 + TOL && x0 < s.s1 - TOL) cortes.push(x0); } cortes.sort((a, b) => a - b);
      const st = [s.s0], N = Math.max(4, Math.min(24, Math.ceil(96 / cortes.length))), otros = seg.filter(q => q !== s), eps = (s.s1 - s.s0) * 1e-6;
      for (let k = 1; k < cortes.length; k++) for (let j = 1; j <= N; j++) st.push(cortes[k - 1] + (cortes[k] - cortes[k - 1]) * j / N);
      const w = st.map(q => {
        const [x, y] = s.en(Math.max(s.s0 + eps, Math.min(s.s1 - eps, q))); let r = 0;
        for (const g of [1, -1]) { const dx = -s.d[1] * g, dy = s.d[0] * g; if (_p2.dentro(pol, x + dx * 1e-4, y + dy * 1e-4)) r += alcance(x, y, dx, dy, otros); } return r;
      });
      for (let k = 1; k < st.length; k++) tot += (w[k] + w[k - 1]) / 2 * (st[k] - st[k - 1]);
      if (w.some(x => x > 1e-6)) barras.push({ z: s.z, L: s.L, st, w });
    }
    const vistos = [];
    for (const s of seg) for (const [q, pos] of [[s.a, s.s0], [s.b, s.s1]]) {
      if (vistos.some(v => Math.hypot(v[0] - q[0], v[1] - q[1]) < 2 * TOL)) continue; vistos.push(q); const N = 360; let A = 0;
      for (let k = 0; k < N; k++) { const g = (k + 0.5) * 2 * Math.PI / N, dx = Math.cos(g), dy = Math.sin(g); if (!_p2.dentro(pol, q[0] + dx * 1e-4, q[1] + dy * 1e-4)) continue; const r = alcance(q[0], q[1], dx, dy, seg); A += r * r * Math.PI / N; }
      if (A > 1e-4 * G.area) { puntos.push({ z: s.z, s: pos, L: s.L, A }); tot += A; }
    }
    const k = G.area / tot; barras.forEach(b => { b.w = b.w.map(x => x * k); }); puntos.forEach(q => { q.A *= k; }); // corrige el error de integración: el total es exacto
    const R = { G, barras, puntos, ajuste: k }; _repartos.set(huella, R); if (_repartos.size > 40) _repartos.delete(_repartos.keys().next().value); if (this._memo) this._memo.set(clave, R); return R;
  },

  /* ---------- Cargas resueltas de una hipótesis, en ejes globales ----------
     lin: {z, L, s0, s1, q1, q2}; pun: {z, L, s, P}; nud: {n, F}. «de» indica la carga de origen */
  resolverCarga(c) {
    const R = { lin: [], pun: [], nud: [] };
    if (c.t === 'nudo') { R.nud.push({ n: c.n, F: c.F, de: c.id }); return R; }
    if (c.t === 'sup') {
      const p = this.planos.find(q => q.id === c.plano), r = this.repartoPlano(p), v = V.mul(vectorDir(c.dir, r.G.n), c.q * (c.ref === 'planta' ? Math.abs(r.G.n[2]) : 1));
      for (const b of r.barras) for (let k = 1; k < b.st.length; k++) if (b.w[k] + b.w[k - 1] > 1e-9) R.lin.push({ z: b.z, L: b.L, s0: b.st[k - 1], s1: b.st[k], q1: V.mul(v, b.w[k - 1]), q2: V.mul(v, b.w[k]), de: c.id });
      for (const q of r.puntos) R.pun.push({ z: q.z, L: q.L, s: q.s, P: V.mul(v, q.A), de: c.id }); return R;
    }
    const z = this.piezas().find(q => q.pz === c.pz), L = this.largo(z), v = vectorDir(c.dir, null, ejesLocales(this.pos(z.i), this.pos(z.j), z.giro));
    if (c.t === 'lin') R.lin.push({ z, L, s0: c.a * L, s1: c.b * L, q1: V.mul(v, c.q1), q2: V.mul(v, c.q2), de: c.id }); else R.pun.push({ z, L, s: c.s * L, P: V.mul(v, c.P), de: c.id });
    return R;
  },
  /* Las cargas de un plano no válido se omiten aquí; comprobarCargas avisa de ellas como error */
  resolverHip(id) {
    const h = this.hip.find(q => q.id === id), R = { lin: [], pun: [], nud: [] };
    if (h.pp) for (const z of this.piezas()) { const L = this.largo(z), q = [0, 0, -propiedades(z.sec).peso * GRAVEDAD]; R.lin.push({ z, L, s0: 0, s1: L, q1: q, q2: q, de: 0 }); }
    for (const c of this.cargas) if (c.hip === id) { let r; try { r = this.resolverCarga(c); } catch { continue; } for (const k in R) R[k].push(...r[k]); }
    return R;
  },
  resultante(R) {
    let F = [0, 0, 0]; for (const l of R.lin) F = V.add(F, V.mul(V.add(l.q1, l.q2), (l.s1 - l.s0) / 2)); for (const p of R.pun) F = V.add(F, p.P); for (const n of R.nud) F = V.add(F, n.F.slice(0, 3)); return F;
  },

  /* ---------- Conservación de las cargas al cambiar las barras ---------- */
  _idCarga() { return this.sc++; },
  /* La barra pz pasa a ser varias: partes = [{pz, s0, s1}] en fracción de la original */
  _cortarCargas(pz, partes) {
    const o = [];
    for (const c of this.cargas) {
      if (c.pz !== pz) { o.push(c); continue; } let usado = false;
      partes.forEach((p, k) => {
        const L = p.s1 - p.s0, f = s => (s - p.s0) / L, mete = x => { o.push({ ...c, ...x, pz: p.pz, id: usado ? this._idCarga() : c.id }); usado = true; };
        if (c.t === 'pun') { if (c.s >= p.s0 - 1e-9 && (c.s < p.s1 - 1e-9 || k === partes.length - 1)) mete({ s: Math.max(0, Math.min(1, f(c.s))) }); return; }
        const a = Math.max(c.a, p.s0), b = Math.min(c.b, p.s1); if (b - a < 1e-9) return; const q = s => c.q1 + (c.q2 - c.q1) * (s - c.a) / (c.b - c.a); mete({ a: f(a), b: f(b), q1: q(a), q2: q(b) });
      });
    }
    this.cargas = o;
  },
  /* Las barras antes = [{pz, A, B}] quedan dentro de la barra pz */
  _unirCargas(antes, pz) {
    const z = this.piezas().find(q => q.pz === pz), A = this.pos(z.i), d = V.sub(this.pos(z.j), A), L2 = V.dot(d, d);
    for (const c of this.cargas) {
      const p = antes.find(q => q.pz === c.pz); if (!p) continue;
      const f = s => Math.max(0, Math.min(1, V.dot(V.sub(V.add(p.A, V.mul(V.sub(p.B, p.A), s)), A), d) / L2)), inv = V.dot(V.sub(p.B, p.A), d) < 0, sg = inv && c.dir.t === 'ly' ? -1 : 1; c.pz = pz;
      if (c.t === 'pun') { c.s = f(c.s); c.P *= sg; continue; }
      const a = f(c.a), b = f(c.b); [c.a, c.b, c.q1, c.q2] = inv ? [b, a, c.q2 * sg, c.q1 * sg] : [a, b, c.q1, c.q2];
    }
  },
  /* Retira los planos y cargas cuyo soporte ya no existe */
  revisarCargas() {
    const N = new Set(this.nudos.map(n => n.id)), Z = new Set(this.barras.map(b => b.pz)), fuera = this.planos.filter(p => p.cont.some(i => !N.has(i)));
    if (fuera.length) { this.aviso = `Se ha quitado también ${fuera.length === 1 ? `el plano de carga «${fuera[0].nombre}»` : `${fuera.length} planos de carga`}, porque ha perdido alguna esquina. Con Deshacer lo recuperas.`; this.planos = this.planos.filter(p => !fuera.includes(p)); }
    const P = new Set(this.planos.map(p => p.id)), H = new Set(this.hip.map(h => h.id));
    this.cargas = this.cargas.filter(c => H.has(c.hip) && (c.t === 'sup' ? P.has(c.plano) : c.t === 'nudo' ? N.has(c.n) : Z.has(c.pz)));
  },
  validarCargas(d) {
    const num = v => { if (!Number.isFinite(v)) throw new Error('Valor de carga no válido en el archivo'); return v; }, ent = v => { if (!Number.isInteger(v) || v < 1) throw new Error('Numeración de cargas no válida en el archivo'); return v; };
    const dir = e => { if (e && (DIRS[e.t] || ['n', 'ly', 'lz'].includes(e.t))) return { t: e.t }; if (e && e.t === 'ang') return { t: 'ang', a: num(e.a), e: num(e.e) }; throw new Error('Dirección de carga no válida en el archivo'); };
    const hip = Array.isArray(d.hip) && d.hip.length ? d.hip.map(h => { if (!TIPOS_HIP[h.tipo]) throw new Error('Tipo de hipótesis desconocido en el archivo'); return { id: ent(h.id), nombre: String(h.nombre), tipo: h.tipo, pp: h.pp ? 1 : 0 }; }) : HIP_INICIALES();
    const planos = (d.planos || []).map(p => { if (!Array.isArray(p.cont) || p.cont.length < 3) throw new Error('Plano de carga no válido en el archivo'); return { id: ent(p.id), nombre: String(p.nombre), cont: p.cont.map(ent) }; });
    const cargas = (d.cargas || []).map(c => {
      const b = { id: ent(c.id), hip: ent(c.hip), t: c.t }, nota = c.nota ? { nota: String(c.nota).slice(0, 200) } : {};
      if (c.t === 'sup') return { ...b, plano: ent(c.plano), q: num(c.q), dir: dir(c.dir), ref: c.ref === 'planta' ? 'planta' : 'real', ...nota };
      if (c.t === 'lin') return { ...b, pz: ent(c.pz), q1: num(c.q1), q2: num(c.q2), a: num(c.a), b: num(c.b), dir: dir(c.dir) };
      if (c.t === 'pun') return { ...b, pz: ent(c.pz), P: num(c.P), s: num(c.s), dir: dir(c.dir) };
      if (c.t === 'nudo' && Array.isArray(c.F) && c.F.length === 6) return { ...b, n: ent(c.n), F: c.F.map(num) };
      throw new Error('Carga no válida en el archivo');
    });
    const coef = { ...COEF_CTE }; for (const q in coef) if (d.coef && Number.isFinite(d.coef[q]) && d.coef[q] >= 0) coef[q] = d.coef[q];
    return { hip, planos, cargas, coef, viento: validarViento(d.viento), nieve: validarNieve(d.nieve) };
  },
  comprobarCargas() {
    const R = [], malos = new Set();
    for (const p of this.planos) try { this.repartoPlano(p); } catch (e) { malos.add(p.id); R.push({ nivel: 'error', texto: e.message + ' Sus cargas no se aplican.', nudos: [...p.cont], barras: [], arreglo: null, boton: '' }); }
    for (const c of this.cargas) if (c.t === 'sup' && c.ref === 'planta' && !malos.has(c.plano)) {
      const p = this.planos.find(q => q.id === c.plano);
      if (Math.abs(this.geometriaPlano(p).n[2]) < 1e-3) R.push({ nivel: 'aviso', texto: `La carga C${c.id} se mide en proyección horizontal, pero el plano «${p.nombre}» es vertical: vale cero.`, nudos: [...p.cont], barras: [], arreglo: () => { this.cargas.find(q => q.id === c.id).ref = 'real'; }, boton: 'Medirla en superficie real' });
    }
    return R;
  },
});

/* ---------- Combinaciones, CTE DB-SE 4.2.2 y 4.3.2 ----------
   Solo entran las hipótesis con cargas. Los vientos se excluyen entre sí, igual que las nieves; la categoría G no acompaña a otras variables */
function hipotesisActivas(m) { const u = new Set(m.cargas.map(c => c.hip)); return m.hip.filter(h => u.has(h.id) || (h.pp && m.barras.length)); }
function combinaciones(m, max = 4000) {
  const act = hipotesisActivas(m), fam = h => TIPOS_HIP[h.tipo].fam, G = act.filter(h => fam(h) === 'G'), Q = act.filter(h => fam(h) !== 'G'), psi = (h, k) => TIPOS_HIP[h.tipo].psi[k], { gd, gf, q } = m.coef;
  const lleno = () => { throw new Error('Hay demasiadas hipótesis variables y las combinaciones superan el límite. Agrupa algunas.'); };
  const compat = (a, b) => fam(a) !== 'mant' && fam(b) !== 'mant' && !(fam(a) === fam(b) && (fam(a) === 'viento' || fam(a) === 'nieve')); let S = [[]];
  for (const h of Q) { S = [...S, ...S.filter(s => s.every(x => compat(x, h))).map(s => [...s, h])]; if (S.length > max) lleno(); }
  const R = [], claves = new Set(), g = c => G.map(h => [h.id, c]);
  const mete = (tipo, t) => { t = t.filter(x => Math.abs(x[1]) > 1e-9); if (!t.length) return; const k = tipo + t.map(x => x.join(':')).sort().join(); if (claves.has(k)) return; claves.add(k); R.push({ tipo, t }); if (R.length > max) lleno(); };
  for (const s of S) for (const c of new Set([gd, gf])) { if (!s.length) mete('ELU', g(c)); for (const p of s) mete('ELU', [...g(c), ...s.map(h => [h.id, h === p ? q : q * psi(h, 0)])]); }
  for (const s of S) { if (!s.length) mete('ELS característica', g(1)); for (const p of s) mete('ELS característica', [...g(1), ...s.map(h => [h.id, h === p ? 1 : psi(h, 0)])]); }
  for (const s of S) { if (!s.length) mete('ELS frecuente', g(1)); for (const p of s) mete('ELS frecuente', [...g(1), ...s.map(h => [h.id, h === p ? psi(h, 1) : psi(h, 2)])]); }
  for (const s of S) mete('ELS casi permanente', [...g(1), ...s.map(h => [h.id, psi(h, 2)])]);
  return R;
}
