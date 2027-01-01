/* Visor 3D: WebGL para sólidos y rejilla; lienzo 2D superpuesto para nudos, ejes y textos */
'use strict';

/* Triangulación por orejas de un polígono simple antihorario → índices */
function triangular(P) {
  const id = P.map((_, i) => i), T = [];
  const ar = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guarda = P.length * P.length;
  while (id.length > 3 && guarda-- > 0) {
    let hecho = false;
    for (let k = 0; k < id.length; k++) {
      const i0 = id[(k + id.length - 1) % id.length], i1 = id[k], i2 = id[(k + 1) % id.length], a = P[i0], b = P[i1], c = P[i2];
      const S = ar(a, b, c); if (S < -1e-9) continue;
      if (S > 1e-9 && id.some(q => q !== i0 && q !== i1 && q !== i2 && ar(a, b, P[q]) > -1e-9 && ar(b, c, P[q]) > -1e-9 && ar(c, a, P[q]) > -1e-9)) continue;
      if (S > 1e-9) T.push(i0, i1, i2);
      id.splice(k, 1); hecho = true; break;
    }
    if (!hecho) break;
  }
  if (id.length === 3) T.push(...id);
  return T;
}

const _cacheMalla = new Map();
/* Vértices de un contorno en que cambia de dirección de golpe */
const _vivas = L => L.map((p, i) => { const a = L[(i + L.length - 1) % L.length], b = L[(i + 1) % L.length], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]]; return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) > 0.6; });
/* Malla de la sección en metros: contornos, tapas y aristas vivas */
function mallaSeccion(s) {
  const k = JSON.stringify(s); if (_cacheMalla.has(k)) return _cacheMalla.get(k);
  const R = geometriaSeccion(s, 4).map(({ ext, hueco }) => {
    const e = ext.map(p => [p[0] / 1000, p[1] / 1000]), q = hueco && hueco.map(p => [p[0] / 1000, p[1] / 1000]);
    const lazos = q ? [e, q.slice().reverse()] : [e]; let pts, tri;
    if (q) { pts = [...e, ...q]; const n = e.length; tri = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(i, j, n + j, i, n + j, n + i); } }
    else { pts = e; tri = triangular(ext); }
    return { lazos, pts, tri, vivas: lazos.map(_vivas) };
  });
  _cacheMalla.set(k, R); return R;
}
/* Parte de una sección que queda al quitarle lo que pasa de unas rectas ({n, d}: se quita n·p > d), y borde: las líneas que se ven donde empieza el recorte, que son el contorno de lo quitado y la línea del corte ([p, q, normal]) */
function recortarMalla(M, R) {
  const E = 1e-9, borde = [], de = (r, p) => r.n[0] * p[0] + r.n[1] * p[1] - r.d, en = (p, q, a, b) => [p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)], sig = (P, i) => P[(i + 1) % P.length]; let P = M.lazos[0];
  for (const r of R) {
    M.lazos[0].forEach((p, i) => { const q = sig(M.lazos[0], i), a = de(r, p), b = de(r, q), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = a * b < 0 ? en(p, q, a, b) : null; if (a > E || b > E) borde.push([a > E ? p : x || p, b > E ? q : x || q, [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]]); });
    P = P.flatMap((p, i) => { const q = sig(P, i), a = de(r, p), b = de(r, q); return [...(a <= E ? [p] : []), ...((a > E && b < -E) || (a < -E && b > E) ? [en(p, q, a, b)] : [])]; });
  }
  if (P.length < 3) return { M: null, borde };
  P.forEach((p, i) => { const q = sig(P, i), r = R.find(r => Math.abs(de(r, p)) < E && Math.abs(de(r, q)) < E); if (r) borde.push([p, q, r.n]); });
  return { M: { lazos: [P], pts: P, tri: triangular(P.map(p => [p[0] * 1000, p[1] * 1000])), vivas: [_vivas(P)] }, borde };
}
/* Tramos con que se dibuja una barra que pasa por o. Un extremo entallado, {p, n, q, quita: [{p, d}]}, sigue de una pieza hasta el plano que pasa por q sin lo que hay de cada p hacia d. bi, bj: líneas que se ven en cada extremo; null, las de toda la sección, y ninguna si la barra sigue */
function tramosBarra(sec, e, o, ci, cj) {
  const T = [];
  for (const M of mallaSeccion(sec)) {
    const t = { M, ci, cj, bi: null, bj: null }; T.push(t);
    for (const [c, a, b, z] of [[ci, 'ci', 'bi', 'j'], [cj, 'cj', 'bj', 'i']]) if (c && c.quita && c.quita.length) {
      const r = recortarMalla(M, c.quita.map(({ p, d }) => { const y = V.dot(d, e.y), h = V.dot(d, e.z), l = Math.hypot(y, h), w = V.sub(p, o); return { n: [y / l, h / l], d: (V.dot(w, e.y) * y + V.dot(w, e.z) * h) / l - 1e-5 }; })); // una centésima de milímetro menos, para no cortar justo por la cara de un ala
      t[b] = r.borde; if (r.M) T.push({ M: r.M, [a]: { p: c.q, n: c.n }, [b]: null, ['c' + z]: { p: c.p, n: c.n }, ['b' + z]: [] });
    }
  }
  return T;
}
/* Sólido de una barra entre dos puntos de su eje: tri(a, b, c, normal, color) y arista(a, b, normal, color). ci, cj: planos de corte {p, n}, con entalla o sin ella, {en: dónde acaba cada punto de la sección}, o null si el corte es recto; ti, tj: 'real', 'dibujo' (recorte de la vista) o '' (la barra sigue) */
function mallaBarra(tri, arista, sec, e, a, b, ci, cj, ti, tj, color) {
  const punto = (o, c, p) => { if (c && c.en) return c.en(p); const v = [o[0] + e.y[0] * p[0] + e.z[0] * p[1], o[1] + e.y[1] * p[0] + e.z[1] * p[1], o[2] + e.y[2] * p[0] + e.z[2] * p[1]], g = c ? V.dot(c.n, e.x) : 0; return Math.abs(g) < 0.15 ? v : V.add(v, V.mul(e.x, V.dot(c.n, V.sub(c.p, v)) / g)); };
  const norma = (c, s) => c && c.n && Math.abs(V.dot(c.n, e.x)) >= 0.15 ? V.mul(c.n, s * Math.sign(V.dot(c.n, e.x))) : V.mul(e.x, s), dir = n => V.add(V.mul(e.y, n[0]), V.mul(e.z, n[1]));
  for (const { M, ci: c0, cj: c1, bi, bj } of tramosBarra(sec, e, a, ci, cj)) {
    M.lazos.forEach((L, il) => L.forEach((p, i) => {
      const z = L[(i + 1) % L.length], l = Math.hypot(z[0] - p[0], z[1] - p[1]) || 1, n = dir([(z[1] - p[1]) / l, -(z[0] - p[0]) / l]), col = color([(p[0] + z[0]) / 2, (p[1] + z[1]) / 2]), osc = V.mul(col, 0.5), p0 = punto(a, c0, p), p1 = punto(b, c1, p), z0 = punto(a, c0, z), z1 = punto(b, c1, z);
      tri(p0, z0, z1, n, col); tri(p0, z1, p1, n, col); if (ti && !bi) arista(p0, z0, n, osc); if (tj && !bj) arista(p1, z1, n, osc); if (M.vivas[il][i]) arista(p0, p1, n, osc);
    }));
    for (const [o, c, t, s, B] of [[a, c0, ti, -1, bi], [b, c1, tj, 1, bj]]) if (t && !(B && !B.length)) {
      const N = norma(c, s), Q = M.pts.map(p => punto(o, c, p)), base = color([0, 0]), col = t === 'dibujo' ? base.map(v => 0.45 * v + 0.55) : base; for (let i = 0; i < M.tri.length; i += 3) tri(Q[M.tri[i]], Q[M.tri[i + 1]], Q[M.tri[i + 2]], N, col);
      if (B) for (const [p, q, n] of B) arista(punto(o, c, p), punto(o, c, q), dir(n), V.mul(color([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]), 0.5));
    }
  }
}

const PLANOS = { XY: { n: 2, u: 0, v: 1 }, XZ: { n: 1, u: 0, v: 2 }, YZ: { n: 0, u: 1, v: 2 } };
/* Plano de trabajo como punto, normal y dos direcciones: {tipo: 'libre', p, n, u, v} o {tipo: 'XY', cota} */
function ejesTrabajo(q) { if (q.tipo === 'libre') return q; const k = PLANOS[q.tipo], e = i => [0, 1, 2].map(j => j === i ? 1 : 0); return { p: V.mul(e(k.n), q.cota), n: e(k.n), u: e(k.u), v: e(k.v) }; }
const NARANJA = [0.93, 0.45, 0.08], NARANJA_CSS = '#e0660a';

class Visor {
  constructor(lienzoGL, lienzo2D, modelo) {
    this.cgl = lienzoGL; this.c2 = lienzo2D; this.m = modelo; this.ctx = lienzo2D.getContext('2d');
    this.cam = { obj: [0, 0, 0], yaw: -60, pitch: 25, dist: 20, orto: false };
    this.plano = { tipo: 'XY', cota: 0 };
    this.op = { solido: true, rejilla: true, nudos: true, barras: false, secciones: false, ejes: false };
    this.sel = { nudos: new Set(), barras: new Set() };
    this.previo = null; this.resalte = null; this.reparto = null; this.guia = null; this.trio = null; this.aisla = null; this.ventana = null; this.sucio = true; this._pend = false;
    this.gl = lienzoGL.getContext('webgl', { antialias: true });
    if (this.gl) this._iniciarGL();
    lienzoGL.addEventListener('webglcontextlost', e => e.preventDefault());
    lienzoGL.addEventListener('webglcontextrestored', () => { this._iniciarGL(); this.refrescar(); });
    new ResizeObserver(() => this.pedir()).observe(lienzo2D);
  }
  _iniciarGL() {
    const gl = this.gl, sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = this.pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, `attribute vec3 p,n,c;uniform mat4 M;uniform vec3 L;uniform float luz;varying vec3 k;
      void main(){gl_Position=M*vec4(p,1.);float d=dot(n,L);k=c*mix(1.,.62+.30*d+.08*n.z,luz);}`));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision mediump float;varying vec3 k;void main(){gl_FragColor=vec4(k,1.);}`));
    gl.linkProgram(pr); gl.useProgram(pr);
    this.at = ['p', 'n', 'c'].map(a => gl.getAttribLocation(pr, a)); this.un = ['M', 'L', 'luz'].map(u => gl.getUniformLocation(pr, u));
    this.at.forEach(a => gl.enableVertexAttribArray(a));
    this.buf = { tri: [gl.createBuffer(), 0], ari: [gl.createBuffer(), 0], rej: [gl.createBuffer(), 0] };
    gl.enable(gl.DEPTH_TEST); this.sucio = true;
  }
  refrescar() { this.sucio = true; this.pedir(); }
  pedir() { if (!this._pend) { this._pend = true; requestAnimationFrame(() => { this._pend = false; this.dibujar(); }); } }

  /* --- cámara --- */
  base() {
    const c = this.cam, y = c.yaw * Math.PI / 180, p = c.pitch * Math.PI / 180;
    const f = [-Math.cos(p) * Math.cos(y), -Math.cos(p) * Math.sin(y), -Math.sin(p)]; // hacia el modelo
    const r = [-Math.sin(y), Math.cos(y), 0], u = V.cross(r, f);
    return { f, r, u, ojo: V.sub(c.obj, V.mul(f, c.dist)) };
  }
  get tam() { return [this.c2.clientWidth || 1, this.c2.clientHeight || 1]; }
  get tanF() { return Math.tan(17.5 * Math.PI / 180); }
  /* píxeles por metro a la profundidad z */
  esc(z) { return this.tam[1] / 2 / (this.tanF * (this.cam.orto ? this.cam.dist : z)); }
  proyectar(p, B = this._B || this.base()) {
    const d = V.sub(p, B.ojo), z = V.dot(d, B.f); if (!this.cam.orto && z < this.cam.dist * 0.01) return null;
    const s = this.esc(z), [w, h] = this.tam;
    return [w / 2 + V.dot(d, B.r) * s, h / 2 - V.dot(d, B.u) * s, z];
  }
  /* segmento recortado contra el plano cercano */
  proyectarSeg(a, b) {
    let A = this.proyectar(a), C = this.proyectar(b); if (A && C) return [A, C]; if (!A && !C) return null;
    const B = this._B || this.base(), zc = this.cam.dist * 0.0101, za = V.dot(V.sub(a, B.ojo), B.f), zb = V.dot(V.sub(b, B.ojo), B.f);
    const q = V.add(a, V.mul(V.sub(b, a), (zc - za) / (zb - za)));
    if (!A) A = this.proyectar(q); else C = this.proyectar(q);
    return A && C ? [A, C] : null;
  }
  rayo(x, y) {
    const B = this.base(), [w, h] = this.tam, s = this.esc(this.cam.dist);
    const d = V.add(V.mul(B.r, (x - w / 2) / s), V.mul(B.u, (h / 2 - y) / s));
    return this.cam.orto ? { o: V.add(B.ojo, d), d: B.f } : { o: B.ojo, d: V.norm(V.add(V.mul(B.f, this.cam.dist), d)) };
  }
  enPlano(x, y) {
    const { o, d } = this.rayo(x, y), L = ejesTrabajo(this.plano), c = V.dot(d, L.n); if (Math.abs(c) < 0.03) return null;
    const t = V.dot(V.sub(L.p, o), L.n) / c; if (!this.cam.orto && t < 0) return null;
    const p = V.add(o, V.mul(d, t)); if (this.plano.tipo !== 'libre') p[PLANOS[this.plano.tipo].n] = this.plano.cota; return p.every(v => Math.abs(v) < 1e4) ? p : null;
  }
  /* Punto del plano de trabajo llevado al paso de ajuste s; en un plano libre se mide desde su primer nudo */
  ajustar(p, s) {
    if (this.plano.tipo !== 'libre') { const { u, v } = PLANOS[this.plano.tipo], q = [...p]; for (const k of [u, v]) q[k] = Math.round(q[k] / s) * s; return q; }
    const L = this.plano, r = V.sub(p, L.p), a = k => Math.round(V.dot(r, k) / s) * s; return V.add(L.p, V.add(V.mul(L.u, a(L.u)), V.mul(L.v, a(L.v))));
  }
  /* Con la vista limitada a un plano, lo que hay en él: {nudos, barras}; null si se ve todo */
  visibles() { const pl = this.aisla; if (!pl) return null; const q = this._visibles; return q && q.pl === pl && q.de === this.m._memo && q.de ? q : (this._visibles = { ...this.m.enPlano(pl), pl, de: this.m._memo }); }
  veNudo(id) { const v = this.visibles(); return !v || v.nudos.has(id); }
  veBarra(id) { const v = this.visibles(); return !v || v.barras.has(id); }
  mirar(yaw, pitch) { Object.assign(this.cam, { yaw, pitch, orto: true }); this.encuadrar(); }
  orbitar(dx, dy) { const c = this.cam; c.yaw = (c.yaw - dx * 0.4) % 360; c.pitch = Math.max(-90, Math.min(90, c.pitch + dy * 0.4)); this.pedir(); }
  desplazar(dx, dy) { const B = this.base(), s = this.esc(this.cam.dist); this.cam.obj = V.add(this.cam.obj, V.add(V.mul(B.r, -dx / s), V.mul(B.u, dy / s))); this.pedir(); }
  zoom(f, x, y) {
    const B = this.base(), [w, h] = this.tam, c = this.cam, s0 = this.esc(c.dist);
    c.dist = Math.max(0.2, Math.min(5000, c.dist * f)); const k = 1 / s0 - 1 / this.esc(c.dist);
    c.obj = V.add(c.obj, V.add(V.mul(B.r, (x - w / 2) * k), V.mul(B.u, (h / 2 - y) * k))); this.pedir();
  }
  vista(v) {
    const c = this.cam; [c.yaw, c.pitch, c.orto] = { '3D': [-60, 25, false], planta: [-90, 90, true], alzado: [-90, 0, true], perfil: [0, 0, true] }[v];
    this.encuadrar();
  }
  limites() {
    const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (const n of this.m.nudos) if (this.veNudo(n.id)) [n.x, n.y, n.z].forEach((v, k) => { a[k] = Math.min(a[k], v); b[k] = Math.max(b[k], v); });
    const g = this.guia && this.guia.marco ? this.guia.lineas : []; for (const l of g) for (const p of l) p.forEach((v, k) => { a[k] = Math.min(a[k], v); b[k] = Math.max(b[k], v); });
    return this.m.nudos.length || g.length ? [a, b] : [[-1, -1, 0], [8, 8, 4]];
  }
  encuadrar() {
    const [a, b] = this.limites(), c = this.cam, [w, h] = this.tam; c.obj = V.mul(V.add(a, b), 0.5);
    const B = this.base(); let mx = 0.5, my = 0.5, mz = 0;
    for (let i = 0; i < 8; i++) { const d = V.sub([i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]], c.obj); mx = Math.max(mx, Math.abs(V.dot(d, B.r))); my = Math.max(my, Math.abs(V.dot(d, B.u))); mz = Math.max(mz, Math.abs(V.dot(d, B.f))); }
    c.dist = Math.max(my, mx * h / w) * 1.25 / this.tanF + (c.orto ? 0 : mz); this.pedir();
  }

  /* --- geometría GL --- */
  /* Extremos de un tirante: donde lo agarran sus anclajes, o null si aún no los tiene */
  _tirante(b, v = anclajesDe(this.m)) { const p = this.op.solido && b.bs.length === 1 ? extremosTirante(v, this.m, b.bs[0]) : null; return p && V.len(V.sub(p[1], p[0])) > 0.05 && V.dot(V.sub(p[1], p[0]), V.sub(this.m.pos(b.j), this.m.pos(b.i))) > 0 ? p : null; }
  _construir() {
    const gl = this.gl, T = [], A = [], G = [], anc = this.op.solido && this.m.barras.some(b => esTirante(b.sec)) ? anclajesDe(this.m) : null, ent = this.op.solido && this.entallas ? this.entallas() : null; // ent: extremos entallados, 'barra/lado' → {p, n, q, quita}
    const tri = (a, b, c, n, col) => T.push(...a, ...n, ...col, ...b, ...n, ...col, ...c, ...n, ...col), arista = (a, b, n, col) => A.push(...a, ...n, ...col, ...b, ...n, ...col);
    // prisma de base convexa B, llevada hasta B + h
    const prisma = (B, h, col) => { const osc = V.mul(col, 0.5), N = B.length, G = V.add(V.mul(B.reduce(V.add), 1 / N), V.mul(h, 0.5)), H = B.map(p => V.add(p, h)), cara = L => { let n = V.norm(V.cross(V.sub(L[1], L[0]), V.sub(L[2], L[1]))); if (V.dot(n, V.sub(L[0], G)) < 0) n = V.mul(n, -1); for (let i = 1; i < L.length - 1; i++) for (const p of [L[0], L[i], L[i + 1]]) T.push(...p, ...n, ...col); L.forEach((p, i) => A.push(...p, ...n, ...osc, ...L[(i + 1) % L.length], ...n, ...osc)); }; cara(B); cara(H); B.forEach((p, i) => { const j = (i + 1) % N; cara([p, B[j], H[j], H[i]]); }); };
    if (this.op.solido) for (const b of this.m.piezas()) {
      if (!this.veBarra(b.id)) continue;
      const a = this.m.pos(b.i), c = this.m.pos(b.j); if (V.len(V.sub(c, a)) < TOL) continue;
      const ti = esTirante(b.sec) ? this._tirante(b, anc) : null, e = ti ? ejesLocales(ti[0], ti[1], b.giro) : ejesLocales(a, c, b.giro), col = this.sel.barras.has(b.id) ? NARANJA : (this.colorDe && this.colorDe(b)) || colorSeccion(b.sec);
      for (const tz of ti ? [{ a: ti[0], b: ti[1], ci: null, cj: null }] : trozosBarra(this.m, b)) {
        const [ci, cj] = [['ci', 'ki'], ['cj', 'kj']].map(([c, k]) => (tz[c] && ent && ent.get(tz[k])) || tz[c]); mallaBarra(tri, arista, b.sec, e, tz.a, tz.b, ci, cj, 'real', 'real', () => col);
      }
    }
    // chapas de las uniones: prismas {o, a, b, c}
    if (this.op.solido && this.extras) for (const { o, a, b, c, B, h, col: c0 } of this.extras()) {
      const col = c0 || [0.80, 0.56, 0.26], osc = V.mul(col, 0.5);
      if (B) { prisma(B, h, col); continue; }
      const sg = Math.sign(V.dot(V.cross(a, b), c)) || 1;
      for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) { const n = V.mul(V.norm(V.cross(p, q)), sg); for (const [s, k] of [[o, -1], [V.add(o, r), 1]]) { const v = [s, V.add(s, p), V.add(V.add(s, p), q), V.add(s, q)], N = V.mul(n, k); for (const i of [0, 1, 2, 0, 2, 3]) T.push(...v[i], ...N, ...col); for (let i = 0; i < 4; i++) A.push(...v[i], ...N, ...osc, ...v[(i + 1) % 4], ...N, ...osc); } }
    }
    if (this.op.rejilla) {
      const { p, u, v } = ejesTrabajo(this.plano), [a, b] = this.limites(), E = Array.from({ length: 8 }, (_, i) => V.sub([i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]], p));
      const r = k => { const l = E.map(q => V.dot(q, k)); return [Math.floor((Math.min(...l) + 1e-6) / 5) * 5 - 5, Math.ceil((Math.max(...l) - 1e-6) / 5) * 5 + 5]; };
      const [u0, u1] = r(u), [v0, v1] = r(v), paso = Math.max(1, Math.ceil(Math.max(u1 - u0, v1 - v0) / 100));
      const lin = (s, q, c) => { for (const w of [s, q]) G.push(...V.add(p, V.add(V.mul(u, w[0]), V.mul(v, w[1]))), 0, 0, 1, ...c); };
      const cl = k => k % (5 * paso) === 0 ? [0.70, 0.74, 0.78] : [0.85, 0.875, 0.90];
      for (let k = Math.ceil(u0 / paso) * paso; k <= u1; k += paso) lin([k, v0], [k, v1], cl(k));
      for (let k = Math.ceil(v0 / paso) * paso; k <= v1; k += paso) lin([u0, k], [u1, k], cl(k));
    }
    for (const [k, d] of [['tri', T], ['ari', A], ['rej', G]]) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[k][0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); this.buf[k][1] = d.length / 9; }
    this.sucio = false;
  }
  _matriz(B) {
    const [w, h] = this.tam, c = this.cam, t = this.tanF, as = w / h, R = [[...B.r, -V.dot(B.r, B.ojo)], [...B.u, -V.dot(B.u, B.ojo)], [...B.f, -V.dot(B.f, B.ojo)]];
    const [a, b] = this.limites(), D = V.len(V.sub(V.mul(V.add(a, b), 0.5), c.obj)) + V.len(V.sub(b, a)) + 60; let F;
    if (c.orto) { const s = 1 / (t * c.dist), n = c.dist - D, f = c.dist + D; F = [R[0].map(x => x * s / as), R[1].map(x => x * s), R[2].map((x, i) => (2 * x - (i === 3 ? f + n : 0)) / (f - n)), [0, 0, 0, 1]]; }
    else { const n = c.dist * 0.01, f = c.dist + D; F = [R[0].map(x => x / t / as), R[1].map(x => x / t), R[2].map((x, i) => (x * (f + n) - (i === 3 ? 2 * f * n : 0)) / (f - n)), R[2]]; }
    const M = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) M[j * 4 + i] = F[i][j]; return M;
  }
  dibujar() {
    const [w, h] = this.tam, dpr = window.devicePixelRatio || 1, W = Math.round(w * dpr), H = Math.round(h * dpr);
    for (const c of [this.cgl, this.c2]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const B = this._B = this.base(), gl = this.gl;
    if (gl && !gl.isContextLost()) {
      if (this.sucio) this._construir();
      gl.viewport(0, 0, W, H); gl.clearColor(0.965, 0.972, 0.98, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(this.un[0], false, this._matriz(B)); gl.uniform3fv(this.un[1], V.norm(V.add(V.add(V.mul(B.f, -1), V.mul(B.u, 0.6)), V.mul(B.r, 0.35))));
      const pinta = (k, modo, luz) => { const [b, n] = this.buf[k]; if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, b); this.at.forEach((a, i) => gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 36, i * 12)); gl.uniform1f(this.un[2], luz); gl.drawArrays(modo, 0, n); };
      pinta('rej', gl.LINES, 0);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); pinta('tri', gl.TRIANGLES, 1); gl.disable(gl.POLYGON_OFFSET_FILL); pinta('ari', gl.LINES, 0);
    }
    this._capa2D(dpr, w, h); this._B = null;
  }

  /* --- capa 2D --- */
  _capa2D(dpr, w, h) {
    const g = this.ctx, lin = (a, b, c, an, tr) => { const s = this.proyectarSeg(a, b); if (!s) return null; g.strokeStyle = c; g.lineWidth = an; g.setLineDash(tr || []); g.beginPath(); g.moveTo(s[0][0], s[0][1]); g.lineTo(s[1][0], s[1][1]); g.stroke(); g.setLineDash([]); return s; };
    const txt = (t, x, y, c, al = 'left') => { g.textAlign = al; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.9)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = 'round'; g.font = '12px "Segoe UI", system-ui, sans-serif'; g.textBaseline = 'middle';
    const solido = this.op.solido && this.gl, anc = solido && this.m.barras.some(b => esTirante(b.sec)) ? anclajesDe(this.m) : null;
    for (const b of this.m.piezas()) {
      if (!this.veBarra(b.id)) continue; const a = this.m.pos(b.i), c = this.m.pos(b.j), sel = this.sel.barras.has(b.id), col = ((this.colorDe && this.colorDe(b)) || colorSeccion(b.sec)).map(v => Math.round(v * 190)).join();
      const ti = anc && esTirante(b.sec) ? this._tirante(b, anc) || [a, c] : null; let s = null;
      if (esPantalla(b.sec) && (!solido || sel)) { const w = pantallas(this.m).find(q => q.z.id === b.id); if (w) { const A = esquinasPan(w, w.z0), D = esquinasPan(w, w.z1), k = sel ? NARANJA_CSS : `rgb(${col})`; A.forEach((p, i) => { const j = (i + 1) % 4; lin(p, A[j], k, 1.5); lin(D[i], D[j], k, 1.5); lin(p, D[i], k, 1.5); }); } }
      if (!solido) s = lin(a, c, sel ? NARANJA_CSS : `rgb(${col})`, sel ? 4 : 2.5); else if (sel) s = lin(...(ti || [a, c]), NARANJA_CSS, 1.5, [6, 4]); else if (ti) s = lin(...ti, `rgb(${col})`, 2); // visible aunque sea muy fino
      for (const [r, t, lado] of [[b.ri, 0.06, 0], [b.rj, 0.94, 1]]) if (r && !esTirante(b.sec)) { const P0 = V.add(a, V.mul(V.sub(c, a), t)), p = this.proyectar(P0); if (p) { const R = Math.min(4.5, V.len(V.sub(c, a)) * this.esc(p[2]) * 0.05); if (R < 1) continue; g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#b3261e'; g.lineWidth = Math.min(1.8, R * 0.5); g.stroke();
        if (r === 2) for (const v of dirsDeslizante(this.m, b.bs[lado ? b.bs.length - 1 : 0], lado)) { // deslizante: flecha doble en cada dirección libre
          const k = 1 / this.esc(p[2]), P = s => this.proyectar(V.add(P0, V.mul(v, s * k))), [q0, q1] = [P(-3.6 * R), P(3.6 * R)]; if (!q0 || !q1) continue; const u = [q1[0] - q0[0], q1[1] - q0[1]], n = Math.hypot(...u); if (n < 4) continue; const ex = u[0] / n, ey = u[1] / n;
          for (const [q, s] of [[q0, -1], [q1, 1]]) { g.beginPath(); g.moveTo(p[0] + s * ex * R, p[1] + s * ey * R); g.lineTo(q[0], q[1]); g.moveTo(q[0] - s * ex * R - ey * R * 0.7, q[1] - s * ey * R + ex * R * 0.7); g.lineTo(q[0], q[1]); g.lineTo(q[0] - s * ex * R + ey * R * 0.7, q[1] - s * ey * R - ex * R * 0.7); g.stroke(); }
        } } }
      if (this.op.ejes && V.len(V.sub(c, a)) > TOL) {
        const e = ejesLocales(a, c, b.giro), m = V.mul(V.add(a, c), 0.5), k = Math.min(0.6, V.len(V.sub(c, a)) * 0.2);
        for (const [q, cc] of [['x', '#c62828'], ['y', '#2e7d32'], ['z', '#1565c0']]) { const s2 = lin(m, V.add(m, V.mul(e[q], k)), cc, 2); if (s2) txt(q, s2[1][0] + 4, s2[1][1], cc); }
      }
      if (this.op.barras || this.op.secciones) { const p = this.proyectar(V.mul(V.add(a, c), 0.5)); if (p) txt([this.op.barras && 'B' + b.id, this.op.secciones && nombreSeccion(b.sec)].filter(Boolean).join(' · '), p[0], p[1] - 11, sel ? NARANJA_CSS : '#1f4e79', 'center'); }
    }
    if (this.capaCargas) this.capaCargas(g, lin, txt);
    if (this.capaCalculo) this.capaCalculo(g, lin, txt);
    const inter = this.m.intermedios(), rot = [];
    for (const n of this.m.nudos) {
      if (n.au && !this.sel.nudos.has(n.id)) continue; /* los del eje de un muro los lleva el programa */ const p = this.veNudo(n.id) && this.proyectar([n.x, n.y, n.z]); if (!p) continue; const sel = this.sel.nudos.has(n.id);
      if (n.ap.some(Boolean) && !(this.ocultaApoyo && this.ocultaApoyo(n.id))) this._apoyo(g, n, p, sel);
      g.beginPath(); g.arc(p[0], p[1], sel ? 5.5 : inter.has(n.id) ? 2.5 : 3.5, 0, 7); g.fillStyle = sel ? NARANJA_CSS : '#17232e'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke();
      if (this.op.nudos) rot.push({ t: 'N' + n.id, x: p[0] + 8, y: p[1] - 9, o: sel ? 0 : inter.has(n.id) ? 2 : 1 });
    }
    // números de nudo: primero los seleccionados y los extremos; los que pisarían a otro no se escriben
    const usados = []; rot.sort((a, b) => a.o - b.o);
    for (const r of rot) {
      const an = r.t.length * 7 + 3; if (r.o && usados.some(u => r.x < u.x + u.an && u.x < r.x + an && Math.abs(r.y - u.y) < 13)) continue;
      usados.push({ x: r.x, y: r.y, an }); txt(r.t, r.x, r.y, r.o ? '#17232e' : NARANJA_CSS);
    }
    const rb = this.resalte && this.m.pieza(this.resalte); if (rb) lin(this.m.pos(rb.i), this.m.pos(rb.j), NARANJA_CSS, 5);
    if (this.reparto) {
      const r = this.reparto; lin(r.o, V.add(r.o, V.mul(r.u, r.L)), '#1565c0', 4);
      for (const { pts, libre } of r.sitios) libre.forEach((l, i) => { if (l) lin(pts[i], pts[i + 1], NARANJA_CSS, 2, [7, 4]); });
    }
    if (this.guia) { // vista previa de una copia: {lineas, eje, centro}
      for (const [a, b] of this.guia.lineas) lin(a, b, NARANJA_CSS, 2, [7, 4]);
      if (this.guia.eje) lin(...this.guia.eje, '#1565c0', 4);
      const p = this.guia.centro && this.proyectar(this.guia.centro); if (p) { g.beginPath(); g.arc(p[0], p[1], 9, 0, 7); g.strokeStyle = '#1565c0'; g.lineWidth = 3; g.stroke(); }
    }
    if (this.trio && this.trio.length) { // nudos pinchados para una vista por tres nudos
      const P = this.trio.map(i => this.m.pos(i)), f = this.previo && this.previo.p; [...P, ...(f && P.length < 3 ? [f] : [])].forEach((q, i, l) => { if (i) lin(l[i - 1], q, NARANJA_CSS, 2, [7, 4]); if (i === 2) lin(q, l[0], NARANJA_CSS, 2, [7, 4]); });
      for (const p of P.map(q => this.proyectar(q))) if (p) { g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fillStyle = NARANJA_CSS; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
    }
    const q = this.previo;
    if (q) {
      if (q.desde) { const s = lin(q.desde, q.p, NARANJA_CSS, 2, [7, 5]); if (s) txt(V.len(V.sub(q.p, q.desde)).toFixed(2).replace('.', ',') + ' m', (s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2 - 12, NARANJA_CSS, 'center'); }
      const p = this.proyectar(q.p); if (p) { g.strokeStyle = NARANJA_CSS; g.lineWidth = 2; g.beginPath(); if (q.tipo === 'nudo') g.arc(p[0], p[1], 9, 0, 7); else if (q.tipo === 'barra') { g.moveTo(p[0], p[1] - 8); g.lineTo(p[0] + 8, p[1]); g.lineTo(p[0], p[1] + 8); g.lineTo(p[0] - 8, p[1]); g.closePath(); } else { g.moveTo(p[0] - 7, p[1]); g.lineTo(p[0] + 7, p[1]); g.moveTo(p[0], p[1] - 7); g.lineTo(p[0], p[1] + 7); } g.stroke(); }
    }
    if (this.ventana) { const [x0, y0, x1, y1] = this.ventana, cruz = x1 < x0; g.setLineDash(cruz ? [5, 4] : []); g.strokeStyle = cruz ? '#2e7d32' : '#1565c0'; g.fillStyle = cruz ? 'rgba(46,125,50,.10)' : 'rgba(21,101,192,.10)'; g.lineWidth = 1; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]); }
    // triedro global
    const B = this._B, o = [46, h - 46]; g.font = '600 12px "Segoe UI", system-ui, sans-serif';
    for (const [k, c] of [[0, '#c62828'], [1, '#2e7d32'], [2, '#1565c0']]) { const x = B.r[k] * 30, y = -B.u[k] * 30; if (Math.hypot(x, y) < 3) continue; g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath(); g.moveTo(...o); g.lineTo(o[0] + x, o[1] + y); g.stroke(); txt('XYZ'[k], o[0] + x * 1.32, o[1] + y * 1.32, c, 'center'); }
  }
  /* Símbolo del apoyo, situado en el espacio según su orientación y con tamaño fijo en pantalla */
  _apoyo(g, n, p, sel) {
    const t = tipoApoyo(n.ap), P = [n.x, n.y, n.z], e = ejesApoyo(n.ej), k = 1 / this.esc(p[2]), c = sel ? NARANJA_CSS : '#17232e';
    const pt = (x, y, z) => this.proyectar(V.add(P, V.add(V.add(V.mul(e.x, x * k), V.mul(e.y, y * k)), V.mul(e.z, z * k)))) || p;
    const cuadro = (r, z) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, y]) => pt(x, y, z)), ruta = (l, cerrar) => { g.beginPath(); l.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); if (cerrar) g.closePath(); };
    const cuerpo = l => { // relleno: envolvente convexa de los puntos proyectados
      const o = [...l].sort((a, b) => a[0] - b[0] || a[1] - b[1]), m = q => { const h = []; for (const v of q) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (v[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (v[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(v); } h.pop(); return h; };
      ruta([...m(o), ...m([...o].reverse())], true); g.fillStyle = sel ? '#fbe3d0' : '#dde5ec'; g.fill(); g.stroke();
    };
    g.strokeStyle = c; g.lineWidth = 1.4; g.setLineDash([]);
    if (t === 'empotrado' || t === 'otro') {
      const A = cuadro(9, -1), B = cuadro(9, -8); cuerpo([...A, ...B]); ruta(A, true); g.stroke(); g.lineWidth = 1;
      if (t === 'otro') { const q = pt(0, 0, -15); g.fillStyle = c; g.textAlign = 'center'; g.fillText('*', q[0], q[1] + 3); } else for (const s of [-1, 1]) for (let i = -9; i <= 9; i += 6) { ruta([pt(i, 9 * s, -8), pt(i - 4, 9 * s, -13)]); g.stroke(); }
    } else {
      const A = cuadro(8, -13); cuerpo([p, ...A]); g.lineWidth = 1; for (const q of A) { ruta([p, q]); g.stroke(); } ruta(A, true); g.stroke(); g.lineWidth = 1.8;
      for (const [libre, x, y] of [[!n.ap[0], 1, 0], [!n.ap[1], 0, 1]]) if (libre) { // carro: flechas en las direcciones libres
        const f = (a, b) => pt(x * a - y * b, y * a + x * b, -18); ruta([f(-15, 0), f(15, 0)]); g.stroke(); for (const s of [-1, 1]) { ruta([f(s * 11, 3), f(s * 15, 0), f(s * 11, -3)]); g.stroke(); }
      }
    }
    if (sel && n.ej || this.op.ejes) for (const [d, col] of [['x', '#c62828'], ['y', '#2e7d32'], ['z', '#1565c0']]) { const q = pt(d === 'x' ? 34 : 0, d === 'y' ? 34 : 0, d === 'z' ? 34 : 0); if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 6) continue; g.strokeStyle = g.fillStyle = col; g.lineWidth = 1.8; ruta([p, q]); g.stroke(); g.textAlign = 'center'; g.fillText(d, p[0] + (q[0] - p[0]) * 1.25, p[1] + (q[1] - p[1]) * 1.25); }
  }

  /* --- selección --- */
  nudoBajo(x, y, r = 11) { let m = null, d = r; this._B = this.base(); for (const n of this.m.nudos) { const p = !n.au && this.veNudo(n.id) && this.proyectar([n.x, n.y, n.z]); if (!p) continue; const e = Math.hypot(p[0] - x, p[1] - y); if (e < d - 0.01 || (m && Math.abs(e - d) <= 0.01 && p[2] < m.z)) { d = e; m = { n, z: p[2] }; } } this._B = null; return m && m.n; }
  /* Para seleccionar: un nudo intermedio solo gana a su barra si se pincha justo encima */
  nudoElegido(x, y) { const n = this.nudoBajo(x, y); return n && this.m.intermedios().has(n.id) ? this.nudoBajo(x, y, 5) : n; }
  /* Pantalla que se ve en ese punto: la más cercana por el rayo. Con el punto p del plano de trabajo dentro de una, esa */
  pantallaBajo(x, y, p = null) {
    const R = this.rayo(x, y); let m = null, t = Infinity;
    for (const w of pantallas(this.m)) { if (!this.veBarra(w.b.id)) continue; if (p && dentroPantalla(w, p)) return w; const h = puntoEnPantalla(w, R, 0); if (h && h.t < t) { t = h.t; m = w; } }
    return m;
  }
  fondoPantalla(w, x, y) { const R = this.rayo(x, y), h = puntoEnPantalla(w, R, 0), p = h && this.proyectar(V.add(R.o, V.mul(R.d, h.t))); return p ? p[2] : Infinity; }
  /* ancho = true amplía la zona sensible al canto visible de la barra; en un muro, a todas sus caras */
  barraBajo(x, y, ancho, ids) {
    let m = null, d = Infinity, z = Infinity; const vale = b => !ids || (typeof ids === 'function' ? ids(b) : ids.includes(b.id)); this._B = this.base();
    for (const b of this.m.barras) {
      if (!this.veBarra(b.id) || !vale(b) || (ancho && esPantalla(b.sec))) continue;
      const a = this.m.pos(b.i), c = this.m.pos(b.j), s = this.proyectarSeg(a, c); if (!s) continue;
      const u = [s[1][0] - s[0][0], s[1][1] - s[0][1]], L = u[0] ** 2 + u[1] ** 2, t = L ? Math.max(0, Math.min(1, ((x - s[0][0]) * u[0] + (y - s[0][1]) * u[1]) / L)) : 0;
      const e = Math.hypot(s[0][0] + u[0] * t - x, s[0][1] + u[1] * t - y); let tol = 8;
      if (ancho && this.op.solido) { const p = propiedades(b.sec); tol = Math.max(8, Math.max(p.b, p.h) / 2000 * this.esc(s[0][2] + (s[1][2] - s[0][2]) * t)); }
      if (e <= tol && e / tol < d) { d = e / tol; m = b; z = s[0][2] + (s[1][2] - s[0][2]) * t; }
    }
    this._B = null; if (ancho) { // un muro gana a lo que tapa
      const w = this.pantallaBajo(x, y), b = w && w.z.bs.find(vale); if (b && (!m || (this.op.solido && this.fondoPantalla(w, x, y) < z - 0.02))) m = b;
    }
    return m;
  }
  /* parámetro 0..1 del punto de la barra más próximo al rayo del cursor */
  puntoEnBarra(b, x, y) {
    const { o, d } = this.rayo(x, y), a = this.m.pos(b.i), c = this.m.pos(b.j), r = distSegmentos(a, c, o, V.add(o, d)); return r ? Math.max(0, Math.min(1, r.s)) : null;
  }
  enVentana([x0, y0, x1, y1]) {
    const cruz = x1 < x0, A = Math.min(x0, x1), B = Math.max(x0, x1), C = Math.min(y0, y1), D = Math.max(y0, y1), den = p => p && p[0] >= A && p[0] <= B && p[1] >= C && p[1] <= D;
    const nudos = new Set(this.m.nudos.filter(n => this.veNudo(n.id) && den(this.proyectar([n.x, n.y, n.z]))).map(n => n.id));
    const barras = new Set(this.m.barras.filter(b => {
      if (!this.veBarra(b.id)) return false;
      if (nudos.has(b.i) && nudos.has(b.j)) return true; if (!cruz) return false;
      const s = this.proyectarSeg(this.m.pos(b.i), this.m.pos(b.j)); if (!s) return false;
      let t0 = 0, t1 = 1; const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1]; // recorte de Liang-Barsky
      for (const [p, q] of [[-dx, s[0][0] - A], [dx, B - s[0][0]], [-dy, s[0][1] - C], [dy, D - s[0][1]]]) { if (p === 0) { if (q < 0) return false; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } }
      return t0 <= t1;
    }).map(b => b.id));
    if (!cruz) { const z = new Set(this.m.barras.filter(b => !barras.has(b.id)).map(b => b.pz)); this.m.barras.forEach(b => { if (z.has(b.pz)) barras.delete(b.id); }); } // la barra entera ha de quedar dentro
    this.m.nudos.forEach(n => { if (n.au) nudos.delete(n.id); }); return { nudos, barras };
  }
}
