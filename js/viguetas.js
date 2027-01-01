/* Uniones de una viga que llega al alma de otra: viguetas y correas a su jácena, con el ala entallada si van enrasadas (EN 1993-1-8; uniones simples según las recomendaciones de la CECM).
   Articulada: el alma lleva el cortante, soldada, atornillada a una chapa o con dos angulares. La articulación está en la cara del alma de la jácena, así que los tornillos llevan además V·z y la jácena no se tuerce.
   Continua (empotrada y con otra viga igual enfrente): cada ala lleva M/z ± N/2, la de arriba por una chapa que cruza la jácena y la de abajo soldada a su alma o con otra chapa.
   Empotrada sin otra enfrente: el momento lo lleva entero la unión del alma. Unidades: N, mm y MPa.
   Ejes del nudo: x según la normal al alma de la jácena, t hacia arriba y perpendicular a ella, y a lo largo. Origen en el eje de la jácena.
   n.vig guarda lo que fija el usuario en un nudo; lo que falta lo propone el programa */
'use strict';
const TIPOS_VIG = { sol: 'Soldada al alma', cha: 'Atornillada con una chapa', ang: 'Atornillada con dos angulares' }, CONT_VIG = { sol: 'Soldadas', tor: 'Atornilladas' };
const TOR_VIG = { 12: 84.3, 16: 157, 20: 245, 24: 353, 27: 459, 30: 561 }, CLASE_VIG = { '8.8': { fub: 800, av: 0.6 }, '10.9': { fub: 1000, av: 0.5 } }; // área resistente; av: cortante con la rosca en el plano de corte
const ANG_VIG = ['L 60×6', 'L 70×7', 'L 80×8', 'L 90×9', 'L 100×10', 'L 120×12'], FORRO_VIG = [3, 4, 5, 6, 8, 10, 12, 15, 20], HOLG_VIG = 10; // holgura entre la vigueta y el alma de la jácena, y del ala entallada
/* a: garganta del alma o de la chapa; t: grosor de la chapa del alma; ln y dn: largo y fondo de la entalla; tc, lc y ac: grosor, solape a cada lado y garganta de las chapas de continuidad */
const RANGO_VIG = { a: [3, 20], t: [5, 40], ln: [10, 500], dn: [10, 500], tc: [5, 60], lc: [30, 1500], ac: [3, 20] }, ENTERO_VIG = { nf: [2, 12], nc: [1, 2], nt: [1, 10] };
function validarVig(u) {
  if (!u || typeof u !== 'object') return null; const o = {}; if (TIPOS_VIG[u.ti]) o.ti = u.ti; if (CLASE_VIG[u.cl]) o.cl = u.cl; if (CONT_VIG[u.cs]) o.cs = u.cs; if (ANG_VIG.includes(u.an)) o.an = u.an; for (const k of ['d', 'dt']) if (TOR_VIG[u[k]]) o[k] = +u[k];
  for (const [k, [a, b]] of Object.entries(ENTERO_VIG)) if (Number.isInteger(u[k]) && u[k] >= a && u[k] <= b) o[k] = u[k]; for (const [k, [a, b]] of Object.entries(RANGO_VIG)) if (Number.isFinite(u[k]) && u[k] >= a && u[k] <= b) o[k] = u[k]; return Object.keys(o).length ? o : null;
}

/* ---------- Geometría ---------- */
/* Lo que recibe a las vigas: ti, 'viga' (el alma de una jácena), o el ala, el alma o la pared del tubo de un pilar; t, grosor de esa cara; el resto, cómo se nombra en los textos.
   En cada viga, x0 es la distancia del eje a esa cara; hi y lo, el alto útil de la cara; xt, lo que hay que entallar */
const SOPORTE_VIG = (nj, t) => ({ ti: 'viga', t, el: 'el alma de ' + nj, al: 'al alma de ' + nj, del: 'del alma de ' + nj, gr: 'Jácena', vg: 'vigueta', Gv: 'Vigueta' });
/* Nudos en que una viga llega al alma de otra: {lista: [J], por: Map('barra/lado' → por qué no se comprueba)} */
function nudosViga(m) {
  const k = 'nudosViga'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const EN = encuentros(m), C = candidatosCelosia(m), cel = new Set([...C.lista.map(J => J.id), ...C.otras.map(o => o.n)]), lista = [], por = new Map();
  for (const [id, info] of EN.nudos) {
    const eje = b => ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), hacia = b => V.mul(eje(b).x, b.i === id ? 1 : -1), P = info.pasa.map(i => m.barra(i)); if (cel.has(id) || !P.length || P.some(b => Math.abs(hacia(b)[2]) > 0.8)) continue;
    const base = P[0], cort = info.cortadas.map(([i, c]) => ({ b: m.barra(i), c })).filter(q => q.b.sec.mat === 'acero' && Math.abs(hacia(q.b)[2]) <= 0.8), no = (b, t) => por.set(b.id + '/' + (b.i === id ? 0 : 1), t), e = eje(base);
    const mal = base.sec.mat !== 'acero' ? 'llega a otra viga que no es de acero' : !FAM_I.includes(base.sec.tipo) || base.sec.doble ? 'llega a otra viga que no es un perfil en I o en H simple' : info.inglete ? 'llega donde se juntan dos barras en ángulo, como en una cumbrera' : Math.abs(e.y[2]) > 0.3 ? 'llega a otra viga que está tumbada' : ''; if (mal) { cort.forEach(q => no(q.b, mal)); continue; }
    const d = datosAcero(base.sec), q = d.q, up = V.mul(e.z, e.z[2] < 0 ? -1 : 1), n = e.y, yc = V.cross(up, n), O = V.add(m.pos(id), EN.desf.get(base.id) || [0, 0, 0]), L = [];
    for (const { b, c } of cort) {
      const lado = b.i === id ? 0 : 1, f = eje(b), v = hacia(b), s = Math.sign(V.dot(v, n)), co = Math.abs(V.dot(v, n)), la = V.dot(v, yc), su = V.dot(v, up), I = FAM_I.includes(b.sec.tipo), U = FAM_U.includes(b.sec.tipo);
      const t = (lado ? b.rj : b.ri) === 2 ? POR_DESL : !(I || U) || b.sec.doble ? 'llega a otra viga, pero no es un perfil en I, en H o en U simple' : Math.abs(la) > 0.26 || Math.abs(su) > 0.35 ? 'llega a otra viga en ángulo' : Math.abs(V.dot(f.z, up)) < 0.9 || Math.abs(V.dot(f.z, yc)) > 0.2 ? 'está girada respecto a la viga que la recibe' : datosAcero(b.sec).q.h > q.h + 1 ? 'es más alta que la viga que la recibe' : c * 1000 > Math.max(0, (q.tw / 2 - s * V.dot(V.sub(EN.desf.get(b.id), EN.desf.get(base.id)), n) * 1000) / co) + 1 ? 'no llega al alma de la viga que la recibe: sobresale de ella por arriba o por abajo' : L.some(w => w.s === s) ? 'coincide con otra viga en la misma cara' : ''; if (t) { no(b, t); continue; }
      const g = datosAcero(b.sec), p = g.q, ca = co / Math.hypot(co, su), S = V.mul(V.sub(V.add(m.pos(id), EN.desf.get(b.id) || [0, 0, 0]), O), 1000), X = V.add(S, V.mul(v, (q.tw / 2 - s * V.dot(S, n)) / co)), sy = V.dot(f.y, yc) < 0 ? -1 : 1, y = V.dot(X, yc), te = V.dot(X, up), hv = p.h / ca, y0 = y + sy * (U ? g.vert.reduce((a, w) => Math.min(a, w[0]), 1e9) : -p.b / 2), y1 = y0 + sy * p.b;
      L.push({ b, lado, s, co, ca, tan: su / co, sesgo: la, y: U ? y0 + sy * p.tw / 2 : y, y0: Math.min(y0, y1), y1: Math.max(y0, y1), U, ala: U ? sy : 0, te, hv, sup: te + hv / 2, inf: te - hv / 2, tf: p.tf / ca, d: g, p, cara: c, zs: Math.sign(V.dot(f.z, up)), art: !!(lado ? b.rj : b.ri), nombre: m.nombreBarra(b.id), L: m.largo(m.pieza(b.id)) * 1000 });
    }
    if (!L.length) continue; L.sort((a, b) => a.s - b.s); const con = L.length > 1 && L.every(v => !v.art), nj = m.nombreBarra(base.id), Lg = q.h / 2 - q.tf - q.r; L.forEach(v => { v.solo = !v.art && !con; v.x0 = q.tw / 2; v.hi = Lg; v.lo = -Lg; v.xt = (q.b - q.tw) / 2 + HOLG_VIG; });
    lista.push({ vig: true, id, base, d, q, O, up, n, zc: n, yc, fr: -1, g: e.x, v: L, con, fin: P.length === 1, nombre: nj, so: SOPORTE_VIG(nj, q.tw) });
  }
  const R = { lista, por }; if (m._memo) m._memo.set(k, R); return R;
}
/* Uniones iguales: mismos perfiles, niveles, pendiente y extremos */
const firmaViga2 = v => JSON.stringify([v.b.sec, Math.round(v.sup), Math.round(v.inf), v.tan.toFixed(2), Math.abs(v.sesgo).toFixed(2), v.art, ...(v.sitio || [])]), firmaVig = J => JSON.stringify([J.base.sec, J.con, J.v.length > 1 && caraChapa(J.v[0]) !== caraChapa(J.v[1]), ...(J.pil ? [J.so.ti, J.so.t] : []), ...J.v.map(firmaViga2).sort()]);
/* En cada ELU y en cada viga: N (a tracción), V hacia arriba, H a lo largo de la jácena, M positivo si tracciona el ala de arriba, Mz, Mu (el momento que hace sobre el nudo alrededor de la vertical) y el torsor T, en la cara que la recibe.
   Nb y Hb: N y H en los ejes de la viga; Hb, con el signo del giro que da al nudo, para que valga en una unión igual vista al revés */
const esfuerzosViga = (J, R) => R.casos.filter(c => c.tipo === 'ELU').map(c => ({ nombre: c.nombre, ...(J.pil ? { n: compresionPilar(J, R, c) } : {}), v: J.v.map(v => { const q = _alNudo(R, v.b, v.lado, c, v.cara), N = V.dot(q.F, J.n) * v.s, H = V.dot(q.F, J.yc), hh = Math.hypot(v.co, v.sesgo); return { N, V: V.dot(q.F, J.up), H, Nb: (N * v.co + H * v.sesgo) / hh, Hb: v.s * (H * v.co - N * v.sesgo) / hh, M: v.art ? 0 : q.My * v.zs, Mz: v.art ? 0 : q.Mz, Mu: v.art ? 0 : V.dot(q.Mo, J.up), T: Math.abs(q.T) }; }) }));
/* Los casos que pueden decidir las medidas, de todos los de unos nudos iguales */
function casosPeores(L) {
  const S = new Set(), n = L.length ? L[0].v.length : 0, max = f => { let w = null, x = 1e-9; for (const z of L) { const y = f(z); if (y > x) { x = y; w = z; } } if (w) S.add(w); }, a = Math.abs; max(z => a(z.v.reduce((s, f) => s + f.V, 0))); max(z => z.n === undefined ? 0 : a(z.v.reduce((s, f, i) => s + (i ? -1 : 1) * f.N, 0)) / (1.05 - z.n));
  for (let i = 0; i < n; i++) for (const f of [z => a(z.V), z => z.N, z => -z.N, z => z.M, z => -z.M, z => a(z.V) + a(z.N) + a(z.H), z => a(z.H), z => a(z.Mz), z => a(z.M) / 200 + a(z.N) / 2 + a(z.Mz) / 60, z => a(z.V) + a(z.M) / 100, z => a(z.T || 0), z => a(z.V) + 6 * a(z.H) + 2 * a(z.N) + a(z.T || 0) / 10]) max(z => f(z.v[i])); return [...S];
}

/* ---------- Piezas ---------- */
const _mayus = t => t[0].toUpperCase() + t.slice(1), agujeroVig = d => d + (d < 16 ? 1 : d < 27 ? 2 : 3), fvVig = (d, cl) => CLASE_VIG[cl].av * CLASE_VIG[cl].fub * TOR_VIG[d] / GM2_AC;
/* Aplastamiento (tabla 3.4). e1 y p1 en la dirección de la fuerza; e2 y p2, a través */
function aplastaVig(d, t, fu, cl, e1, p1, e2, p2) { const d0 = agujeroVig(d), ab = Math.min(1, e1 / (3 * d0), p1 / (3 * d0) - 0.25, CLASE_VIG[cl].fub / fu), k1 = Math.min(2.5, 2.8 * e2 / d0 - 1.7, 1.4 * p2 / d0 - 1.7); return Math.max(0, k1 * ab * fu * d * t / GM2_AC); }
/* Sección de la vigueta entallada, por rectángulos y sin contar los acuerdos. g: su centro, desde abajo. A cortante, un rectángulo cuenta 0,9 (SCI P358, comprobaciones 4 y 5) */
function seccionEntalla(v, dt, db) {
  const p = v.p, R = [[p.tw, db ? db * v.ca : p.tf, p.h - (dt ? dt * v.ca : p.tf)]]; if (!db) R.push([p.b, 0, p.tf]); if (!dt) R.push([p.b, p.h - p.tf, p.h]); const A = R.reduce((s, [b, a, c]) => s + b * (c - a), 0), g = R.reduce((s, [b, a, c]) => s + b * (c - a) * (a + c) / 2, 0) / A, I = R.reduce((s, [b, a, c]) => s + b * (c - a) ** 3 / 12 + b * (c - a) * ((a + c) / 2 - g) ** 2, 0), lo = Math.min(...R.map(r => r[1])), hi = Math.max(...R.map(r => r[2]));
  return { A, I, g, W: I / Math.max(hi - g, g - lo), h: hi - lo, Av: dt && db ? 0.9 * (hi - lo) * p.tw : dt || db ? A - p.b * p.tf + (p.tw + 2 * p.r) * p.tf / 2 : v.d.Avz };
}
/* Vuelco de una chapa de canto, de alto h y grosor t, cargada a una distancia z de su arranque */
function vuelcoChapa(h, t, z, fy) { const W = t * h * h / 6, Mc = 4.013 / z * Math.sqrt(E_AC * h * t ** 3 / 12 * G_AC * h * t ** 3 / 3), x = chiAc(Math.sqrt(W * fy / Mc), 'd'); return Math.min(W * fy / GM0_AC, x * W * fy / GM1_AC); }

/* Tipo de unión: el del nudo o el general. Los angulares piden ángulo recto: si no lo es, chapa */
const tipoVig = (J, u, gen) => J.pil ? tipoArt(J, u, gen) : u.ti || (gen.vig === 'ang' && J.v.some(v => Math.abs(v.sesgo) > 0.02) ? 'cha' : gen.vig || 'sol');
/* Dos filas de tornillos en las alas de unas vigas: si caben entre el alma y el borde, y a qué separación */
function torAla(vs, d) { const d0 = agujeroVig(d), e2 = Math.ceil(1.2 * d0), w = Math.min(...vs.map(v => v.p.b)) - 2 * e2; return { d, d0, e2, w, ok: Math.min(...vs.map(v => (w - v.p.tw) / 2 - v.p.r)) >= 0.95 * d && !vs.some(v => v.U) }; }
/* Medidas de la unión con lo elegido (c), lo que fija el usuario (u) y los casos que la deciden (Fz) */
function medidasVig(J, c, u, gen, Fz) {
  const q = J.q, so = J.so, ti = tipoVig(J, u, gen), ghs = J.v.map(v => ti === 'sol' ? 0 : ti === 'cha' ? Math.max(HOLG_VIG, v.gh || 0) : HOLG_VIG), gh = Math.max(...ghs), pl = gen.ac || (ACERO_PLACA[J.base.sec.grado] ? J.base.sec.grado : 'S275'), D = { ti, gh, pl, cl: u.cl || '8.8', cs: u.cs || (ti === 'sol' || !torAla(J.v, u.dt || 12).ok ? 'sol' : 'tor'), mal: [], k: [null, null] }, Lg = q.h / 2 - q.tf - q.r, jac = aceroPl(J.base.sec.grado, so.t), mal = t => { if (!D.mal.includes(t)) D.mal.push(t); }; D.Lg = Lg;
  D.v = J.v.map((v, i) => { // gh: hueco entre la cara y la viga. Entalla: hasta pasar el acuerdo de la jácena, por arriba, por abajo o por los dos lados. En un pilar, por los dos si la viga no cabe entre sus alas o choca con sus chapas
    const al = v.tf + v.p.r, gh = ghs[i], xt = v.xt, sin = J.pil && (ti === 'cha' || !v.ent), na = sin ? 0 : Math.max(J.pil ? 1 : -1e9, Math.max(v.sup, v.sup + v.tan * xt) - v.hi), nb = sin || v.arr ? 0 : Math.max(J.pil ? 1 : -1e9, v.lo - Math.min(v.inf, v.inf + v.tan * xt)), fondo = x => x > 0.5 ? u.dn || multiplo(Math.max(x, al), 5) : 0, dt = fondo(na), db = fondo(nb), ln = dt || db ? u.ln || multiplo(xt - gh, 5) : 0;
    if ((dt && dt < na - 0.5) || (db && db < nb - 0.5)) mal(`la entalla de ${v.nombre} es poco profunda: tiene que salvar ${_fx(Math.max(dt ? na : 0, db ? nb : 0), 0)} mm`); if (ln && ln < xt - HOLG_VIG - gh) mal(`la entalla de ${v.nombre} es corta: su ala choca con ${J.pil ? '' : 'la de '}${J.nombre}`);
    const tA = Math.min(v.hi, v.sup - (dt || al)), tB = Math.max(v.lo, v.inf + (db || al)); if (tA - tB < 40) mal(`a ${v.nombre} le queda muy poca alma para unirla${v.tope ? ': la cercha apoya en la cabeza del pilar y tapa su parte de arriba. Llévala a un nudo más abajo o enrásala por su cara superior' : ''}`); return { gh, dt, db, ln, tA, tB, hs: Math.max(10, tA - tB), s: dt || db ? seccionEntalla(v, dt, db) : null };
  });
  if (ti === 'sol') D.v.forEach((w, i) => { const v = J.v[i], a = aceroPl(v.b.sec.grado, v.p.tw); w.L = Math.floor(w.hs); w.fw = _debil(a, jac).fw; w.plena = Math.max(3, _mm5(v.p.tw * a.fy / GM0_AC / (Math.SQRT2 * w.fw))); w.gm = 0.7 * Math.min(v.p.tw, so.t); w.a = u.a || Math.max(3, Math.min(w.plena, Math.floor(2 * w.gm) / 2)); });
  else {
    const d = D.d = c.d, d0 = D.d0 = agujeroVig(d), nf = c.nf, nc = D.nc = ti === 'ang' ? 1 : c.nc, S = aceroPl(pl, 10), ang = ti === 'ang' ? PERFILES.L[c.an] : null; D.S = S; D.e2b = multiplo(2 * d0, 5); D.p2 = multiplo(3 * d0, 5); D.e2 = multiplo(1.5 * d0, 5);
    if (ang) { const g = Math.max(multiplo(ang.t + ang.r + 0.95 * d, 5), multiplo(ang.h / 2, 5)); D.an = c.an; D.la = ang.h; D.t = ang.t; D.g = g; D.e2b = g - gh; D.e2 = ang.h - g; D.W = multiplo(Math.max(...J.v.map(v => v.p.tw)) + 2 * g, 5); if (J.pil) anchoArt(J, D, ang, mal); D.v.forEach((w, i) => { w.gs = (D.W - J.v[i].p.tw) / 2; w.es = ang.h - w.gs; if (w.es < 1.2 * d0) mal(`en los ${c.an}, los tornillos M${d} ${J.so.al} quedan muy cerca del borde con el alma de ${J.v[i].nombre}`); }); if (D.e2 < 1.2 * d0) mal(`los tornillos M${d} no caben en las alas de ${c.an}`); if (J.v.some(v => Math.abs(v.bies || 0) > 3)) mal(`${J.nombre} cambia de dirección a la altura de la unión y los angulares no asientan: usa una chapa o la unión soldada`); if (J.v.some(v => Math.abs(v.sesgo) > 0.02)) mal('los angulares piden una llegada en ángulo recto: usa una chapa o la unión soldada'); } else D.t = c.t;
    D.v.forEach((w, i) => { w.x1 = w.gh + D.e2b; w.ex = Math.max(0, -(J.v[i].bies || 0)); w.z1 = w.x1 + w.ex; w.z = w.z1 + (nc - 1) * D.p2 / 2; w.bp = w.x1 + (nc - 1) * D.p2 + D.e2; }); for (const k of ['z1', 'z', 'bp']) D[k] = Math.max(...D.v.map(w => w[k])); // x1: primera columna de tornillos, desde donde empieza el dibujo; ex: lo que se separa la cara de verdad, si el pilar se quiebra; z1: desde ella. La chapa mide bp + ex
    const l = D.v.map((w, i) => [w.tA - Math.max(0, -J.v[i].tan) * w.bp, w.tB + Math.max(0, J.v[i].tan) * w.bp]); if (ang && l.length > 1) { const a = Math.min(l[0][0], l[1][0]), b = Math.max(l[0][1], l[1][1]); l.forEach(x => { x[0] = a; x[1] = b; }); }
    // filas: los angulares de las dos vigas comparten tornillos, y llevan las mismas; cada chapa es una pieza aparte y lleva las que le caben, hasta nf. Si a las dos les cabe casi lo mismo, se hacen iguales
    const e0 = Math.ceil(1.2 * d0), p0 = Math.ceil(2.2 * d0), s0 = l.map(x => x[0] - x[1]), sitio = Math.min(...s0) >= 0.8 * Math.max(...s0) ? s0.map(() => Math.min(...s0)) : s0, fil = sitio.map(h => ang || l.length < 2 ? nf : Math.min(nf, Math.max(2, Math.floor((h - 2 * e0) / p0 + 1e-9) + 1))), corto = (n, h) => mal(`${n} filas de M${d} piden ${_fx(2 * e0 + (n - 1) * p0, 0)} mm de alto y en el alma hay ${_fx(Math.max(0, h), 0)}`); if (Math.max(...fil) < nf) corto(nf, Math.max(...sitio));
    D.v.forEach((w, i) => { const h = sitio[i], n = w.nf = fil[i], alto = (e, p) => 2 * e + (n - 1) * p; let e1 = multiplo(1.5 * d0, 5), p1 = multiplo(3 * d0, 5); if (alto(e1, p1) > h) { p1 = Math.max(p0, Math.min(p1, Math.floor((h - 2 * e0) / (n - 1) / 5) * 5)); e1 = Math.max(e0, Math.min(e1, Math.floor((h - (n - 1) * p1) / 10) * 5)); } w.e1 = e1; w.p1 = p1; w.hp = w.L = alto(e1, p1); if (w.hp > h + 0.5) corto(n, h); });
    const may = D.v.reduce((a, b) => b.nf > a.nf ? b : a); for (const k of ['nf', 'e1', 'p1', 'hp']) D[k] = may[k]; D.cabe = Math.min(...sitio);
    D.v.forEach((w, i) => { w.tc = (l[i][0] + l[i][1]) / 2; if (ang && J.niv && J.niv.length) { const m = w.tc, h = (sitio[i] - w.hp) / 2, libre = t => J.niv.every(n => Array.from({ length: nf }, (_, k) => t + (k - (nf - 1) / 2) * w.p1).every(y => Math.abs(y - n.t) >= n.m + 0.95 * d)), o = [0]; for (let k = 5; k <= h; k += 5) o.push(k, -k); const x = o.find(k => libre(m + k)); if (x === undefined) mal(`los tornillos de los angulares chocan con las chapas de continuidad de ${J.nombre}`); else w.tc = m + x; } w.eA = w.dt ? w.tA - w.tc - (w.nf - 1) * w.p1 / 2 : Infinity; w.eB = w.db ? w.tc - (w.nf - 1) * w.p1 / 2 - w.tB : Infinity; const a = aceroPl(pl, D.t); if (!ang) { w.fw = _debil(a, jac).fw; w.plena = gargantaPlena(D.t, a, w.fw); w.gm = 0.7 * Math.min(D.t, so.t); w.a = u.a || Math.max(3, Math.min(w.plena, Math.floor(2 * w.gm) / 2)); } });
  }
  if (J.con) for (const a of [0, 1]) D.k[a] = contViga(J, D, u, Fz, a); D.k.forEach(k => { if (k && k.mal) mal(k.mal); }); return D;
}
/* Fuerza en un ala de una viga continua: a = 0 arriba, 1 abajo. eqViga suma la flexión lateral y la fuerza de lado, repartidas entre las dos alas.
   Mz/2 en cada ala: entre dos filas o dos cordones a una distancia b son Mz/b (k = 1); en una chapa de ancho b que se dobla en su plano, 2·Mz/b (k = 2, plástico) */
const alaViga = (v, f, a) => (a ? -1 : 1) * f.M / (v.p.h - v.p.tf) + f.N / 2, eqViga = (v, f, a, b, k = 1) => Math.hypot(Math.abs(alaViga(v, f, a)) + k * Math.abs(f.Mz) / b, f.H / 2);
/* Continuidad de un ala. m: 'pasa', chapa que cruza la jácena por fuera; 'dir', el ala soldada a su alma; 'plat', chapa soldada a su alma y unida al ala.
   x0: del alma de la jácena al comienzo del solape; l: largo del solape a cada lado; b, t: ancho y grosor de la chapa; fo: forro */
function contViga(J, D, u, Fz, a) {
  const q = J.q, vs = J.v, sg = a ? -1 : 1, cara = vs.map(v => sg * (a ? v.inf : v.sup)), ent = D.v.map(w => a ? w.db : w.dt), K = { a, mal: '', fo: 0 }, ba = Math.min(...vs.map(v => v.p.b)), tf = Math.min(...vs.map(v => v.p.tf)), donde = a ? 'de abajo' : 'de arriba', S = t => aceroPl(D.pl, t), fmax = (b, k) => Math.max(0, ...Fz.flatMap(z => z.v.map((f, i) => eqViga(vs[i], f, a, b, k)))), vf = vs.map(v => aceroPl(v.b.sec.grado, v.p.tf));
  if (ent.some(x => x > 0)) {
    K.m = 'pasa'; const xb = (q.b - q.tw) / 2, nec = Math.max(...vs.flatMap((v, i) => [0, xb].map(x => q.h / 2 - cara[i] - sg * v.tan * x))); K.fo = nec <= 1 ? 0 : FORRO_VIG.find(t => t >= nec - 0.5) || 0; K.x0 = Math.max(...D.v.map(w => D.gh + w.ln));
    if (!ent.every(x => x > 0) || Math.abs(cara[0] - cara[1]) > 3) K.mal = `las alas ${donde} de las dos vigas no están al mismo nivel, y la chapa no puede unirlas: iguálalas o articula sus extremos`; else if (Math.abs(vs[0].tan + vs[1].tan) > 0.03) K.mal = `las dos vigas cambian de pendiente en la jácena, y la chapa ${donde} no puede ir recta`; else if (nec > 20.5) K.mal = `el ala ${a ? 'de abajo queda' : 'de arriba queda'} ${_fx(nec, 0)} mm metida respecto a la de ${J.nombre}: enrásalas para que la chapa de continuidad cruce`;
  } else { K.m = D.ti === 'sol' && D.cs === 'sol' ? 'dir' : 'plat'; K.x0 = D.gh + 5; if (Math.abs(cara[0] - cara[1]) > Math.max(...vs.map(v => v.p.tf))) K.mal = `las alas ${donde} de las dos vigas llegan a distinto nivel y la fuerza de una no pasa a la otra: iguala sus cantos o articula sus extremos`; }
  const w0 = Math.min(...vs.map(v => 2 * v.p.b - v.p.tw - (v.U ? 1 : 2) * v.p.r)); K.b0 = ba;
  if (K.m === 'dir') { K.lf = w0; K.t = tf; K.b = ba; K.fw = Math.min(...vf.map(f => _debil(f, aceroPl(J.base.sec.grado, q.tw)).fw)); K.gm = 0.7 * Math.min(tf, q.tw); const Fe = fmax(ba, 2); K.ga = u.ac || Math.max(3, Math.min(_mm5(Math.SQRT2 * Fe / (w0 * K.fw)), Math.max(3, Math.floor(1.4 * tf) / 2))); return K; }
  if (D.cs === 'sol') {
    const sold = t => u.ac || Math.max(3, Math.floor(1.4 * Math.min(t, tf)) / 2), ancho = g => a ? ba + 2 * multiplo(g * Math.SQRT2 + 5, 5) : Math.floor((ba - 2 * (g * Math.SQRT2 + 3)) / 5) * 5; let t = u.tc || 0; if (!t) t = ESP_UNI.find(x => { const b = ancho(sold(x)); return x >= 0.6 * tf && fmax(b, 2) <= b * x * S(x).fy / GM0_AC; }) || 40;
    K.t = t; K.gs = sold(t); K.b = ancho(K.gs); K.fw = Math.min(...vf.map(f => _debil(f, S(t)).fw)); K.l = u.lc || multiplo(Math.max(K.b, fmax(K.b) / (2 * K.gs * K.fw / Math.sqrt(3)) + 2 * K.gs), 10); K.bw = K.b;
  } else {
    const cab = d => torAla(vs, d), L = Object.keys(TOR_VIG).map(Number).filter(d => d <= Math.max(16, Math.min(D.d || 24, 24))).map(cab), g = u.dt ? cab(u.dt) : [...L].reverse().find(x => x.ok) || L[0]; K.tor = g; K.w = g.w / 2; K.bw = g.w; K.b = ba;
    if (vs.some(v => v.U)) K.mal = K.mal || 'en las alas de un perfil en U no caben dos filas de tornillos: suelda las chapas de continuidad'; else if (!g.ok) K.mal = K.mal || `las alas de ${ba} mm son estrechas para tornillos M${g.d}: suelda las chapas de continuidad`;
    const F = fmax(K.bw), F2 = fmax(ba, 2), e1 = multiplo(1.5 * g.d0, 5), p1 = multiplo(3 * g.d0, 5); K.e1 = e1; K.p1 = p1; K.t = u.tc || ESP_UNI.find(t => t >= 0.6 * tf && F2 <= Math.min(ba * t * S(t).fy / GM0_AC, 0.9 * (ba - 2 * g.d0) * t * S(t).fu / GM2_AC)) || 40; K.bp = K.fo > g.d / 3 ? Math.min(1, 9 * g.d / (8 * g.d + 3 * K.fo)) : 1;
    K.Fv = fvVig(g.d, D.cl) * K.bp; K.Fb = nt => Math.min(...[[K.t, S(K.t).fu], ...vs.map((v, i) => [v.p.tf, vf[i].fu])].map(([t, fu]) => aplastaVig(g.d, t, fu, D.cl, e1, nt > 1 ? p1 : Infinity, g.e2, g.w))); K.nt = u.nt || [2, 3, 4, 5, 6, 7, 8, 9, 10].find(n => F <= 2 * n * Math.min(K.Fv, K.Fb(n))) || 10; K.l = 2 * e1 + (K.nt - 1) * p1;
  }
  if (K.m === 'plat') { const f = aceroPl(J.base.sec.grado, q.tw); K.fwj = _debil(S(K.t), f).fw; const F = fmax(K.b, 2); K.aj = u.ac || Math.max(3, Math.min(_mm5(F / (Math.SQRT2 * K.b * K.fwj)), Math.floor(1.4 * K.t) / 2)); const sitio = Math.min(...vs.map((v, i) => D.Lg - cara[i] - Math.abs(v.tan) * (K.x0 + K.l))) - K.t - K.fo - (K.tor ? 1.1 * K.tor.d + 5 : 5); if (sitio < 0) K.mal = K.mal || `entre el ala ${donde} de la viga y la de ${J.nombre} no hay sitio para la chapa de continuidad: faltan ${_fx(-sitio, 0)} mm`; }
  return K;
}

/* ---------- Resistencia ---------- */
/* Fuerza en el tornillo más cargado de un grupo centrado: v vertical, h horizontal */
function grupoVig(D, w, V0, N, M) { const n = w.nf * D.nc, xs = (D.nc - 1) * D.p2 / 2, ts = (w.nf - 1) * w.p1 / 2; let I = 0; for (let i = 0; i < w.nf; i++) for (let j = 0; j < D.nc; j++) I += (i * w.p1 - ts) ** 2 + (j * D.p2 - xs) ** 2; return { v: Math.abs(V0) / n + Math.abs(M) * xs / I, h: Math.abs(N) / n + Math.abs(M) * ts / I }; }
/* Cortante de una chapa taladrada, de alto h: sección bruta, neta y desgarro de bloque */
function corteVig(D, w, t, fy, fu, e2) { const h = w.hp; const r3 = Math.sqrt(3), l = [['la sección bruta', h * t * fy / (1.27 * r3 * GM0_AC)], ['la sección neta', t * (h - w.nf * D.d0) * fu / (r3 * GM2_AC)], ['el desgarro de bloque', 0.5 * fu * t * (e2 + (D.nc - 1) * D.p2 - (D.nc - 0.5) * D.d0) / GM2_AC + fy * t * (h - w.e1 - (w.nf - 0.5) * D.d0) / (r3 * GM0_AC)]]; return l.reduce((a, b) => b[1] < a[1] ? b : a); }
/* Alma de la jácena o del pilar empujada o doblada fuera de su plano en un alto l y un ancho t, por analogía con la cara de un tubo */
const almaVig = (q, fy, l, t, c1, c2) => lineasRotura(fy * q.tw * q.tw / GM5_AC, l, q.h - 2 * q.tf - 2 * q.r, t, c1, c2);
/* Lo mismo con una unión a cada lado, que pueden tener distinto alto: lo que no se equilibra lo lleva el alma en el alto de la que tira hacia ese lado. X: lo que hace cada viga, con su signo; B: distancias de cada una al final del pilar, por arriba y por abajo */
function almaNeta(q, fy, D, X, t, B) {
  const R = D.v.map((w, i) => almaVig(q, fy, w.L, t, ...(B ? B[i] : []))), suma = l => l.reduce((a, b) => a + b, 0), r = (k, j) => { const s = Math.sign(suma(X.map(x => x[k]))) || 1, f = X.map(x => Math.max(0, x[k] * s)), T = suma(f); return T > 0 ? T / suma(f.map((x, i) => x / R[i][j])) : Math.min(...R.map(x => x[j])); };
  const a = Math.abs(suma(X.map(x => x.lat))), b = Math.abs(suma(X.map(x => x.exc))), e = a / r('lat', 'ML') + b / r('exc', 'ML'); return { NR: r('N', 'NR'), MR: r('M', 'MR'), ML: e > 0 ? (a + b) / e : r('lat', 'ML') };
}
/* Comprobaciones de una unión en unos casos. Si el pilar acaba junto a ella, su alma o su pared no llega y cerrándolo con una tapa sí llega en todos los casos, se pide la tapa */
function evaluarVig(J, D, Fz) {
  const e = _evaluarVig(J, D, Fz), jn = r => { const c = r.comp.find(c => c.id === 'jn'); return c ? c.eta : 0; }; if (!J.pil || J.so.ti === 'ala' || J.tapa || jn(e) <= 1.0001 || !J.v.some(v => Number.isFinite(v.finT))) return e;
  const t = _evaluarVig({ ...J, tapa: true }, D, Fz); if (jn(t) > 1.0001) return e; t.avisos.push(`${J.nombre} acaba en este nudo, muy cerca de la unión: cierra su cabeza con una tapa soldada en todo el contorno, de ${_fx(Math.max(8, ESP_UNI.find(x => x >= J.so.t) || J.so.t), 0)} mm. Sin ella, ${J.so.el} no aguanta lo que tira la viga.`); return t;
}
function _evaluarVig(J, D, Fz) {
  const { pon, fin, avisos } = _listaCel(['duc', 'gma', 'est']), q = J.q, so = J.so, { vg, Gv, gr: Gs } = so, jac = aceroPl(J.base.sec.grado, so.t), r3 = Math.sqrt(3), nj = J.nombre, sold = D.ti === 'sol', ang = D.ti === 'ang', E8 = 'EN 1993-1-8 ', E1 = 'EN 1993-1-1 ', kNm = _ekNm;
  pon('hue', 'Montaje', 'Medidas y sitio', 'geometría', D.mal.length ? 9.99 : 0, () => D.mal.length ? D.mal.join('; ') : sold ? `la ${vg} entra hasta ${so.el} y el cordón cabe` : `la ${vg} entra, y los tornillos caben con sus distancias mínimas`, '', 'hue');
  J.v.forEach((v, i) => { const w = D.v[i], p = v.p, fy = v.d.fy, sl = Math.max(w.dt, w.db); // estabilidad del alma entallada
    if (w.gm !== undefined) pon('gma', 'Soldaduras', 'Garganta máxima', 'CTE DB SE-A 8.6.2', w.a <= 3 ? 0 : w.a / w.gm, () => `${_fx(w.a, 1)} mm ≤ 0,7·t = ${_fx(w.gm, 1)} mm, o la mínima de 3 mm (${v.nombre})`, '', 'sol' + i); if (w.plena && w.a < w.plena - 0.05) { const mx = Math.max(3, w.gm); avisos.add(`El cordón de ${v.nombre} resiste menos que ${sold ? 'su alma' : 'la chapa'}: para que la unión pueda girar sin romperse ${w.plena <= mx + 0.05 ? `convienen ${_fx(w.plena, 1)} mm de garganta` : `harían falta ${_fx(w.plena, 1)} mm de garganta, y el máximo es ${_fx(mx, 1)}${sold ? '' : ': usa una chapa más fina'}`}.`); } if (Math.abs(v.bies || 0) > 3 || v.lad > 3) avisos.add(avisoBies(J.nombre, v, D.ti === 'cha' ? 'cortar la chapa' : 'cortarlo'));
    if (w.s && !(w.dt && w.db)) { const x = p.h / p.tw, li = 54.3 * Math.sqrt(275 / fy), lm = x <= li ? p.h : 160000 * (275 / fy) ** 1.5 * p.h / x ** 3; pon('est', Gv, 'Entalla corta, para que el alma no abolle', 'SCI P358', Math.max((w.gh + w.ln) / lm, sl / (p.h / 2)), () => `largo ${_fx(w.gh + w.ln, 0)} ≤ ${_fx(lm, 0)} mm y fondo ${_fx(sl, 0)} ≤ ${_fx(p.h / 2, 0)} mm (${v.nombre})`, '', 'v' + i); }
    if (!sold) { const t = Math.min(D.t, p.tw), k = v.b.sec.grado === 'S355' || v.b.sec.grado === 'S450' ? 0.42 : 0.5; pon('duc', 'Tornillos', 'Chapa fina para que la unión pueda girar', 'SCI P358', t / (k * D.d), () => `t = ${_fx(t, 1)} ≤ ${_fx(k, 2)}·d = ${_fx(k * D.d, 1)} mm`, '', 'tor' + i); if (w.hp < 0.6 * p.h - 5) avisos.add(`La unión coge menos de 0,6 veces el canto de ${v.nombre} (${_fx(w.hp, 0)} de ${_fx(0.6 * p.h, 0)} mm): sujeta poco su giro mientras no haya forjado o cubierta.`); }
  });
  if (J.v.some(v => v.solo)) avisos.add(`${J.v.filter(v => v.solo).map(v => v.nombre).join(' y ')} llega empotrada y no hay otra enfrente que equilibre su momento: lo lleva la unión del alma y tuerce ${nj}. Lo normal es articular ese extremo.`); if (J.fin) avisos.add(`${nj} acaba en este nudo: déjala volar más allá de la unión lo que mide su chapa o su cordón.`);
  for (const z of Fz) {
    const c = z.nombre, X = []; let hL = 1e9, tn = 0, Nn = 0, Mn = 0;
    J.v.forEach((v, i) => {
      // ex: el axil no pasa por el centro de la unión. En una vigueta continua, todo menos el cortante va por las alas
      // N y H, a lo largo y a través de la viga, que puede llegar con algo de sesgo; NJ y HJ, a través y a lo largo de la pieza que la recibe. lat y exc: momentos alrededor de la vertical sobre esa pieza, con su signo
      const f = z.v[i], w = D.v[i], p = v.p, a = aceroPl(v.b.sec.grado, p.tw), sc = J.con ? 0 : 1, hh = Math.hypot(v.co, v.sesgo), V0 = Math.abs(f.V), N = sc * (f.Nb ?? (f.N * v.co + f.H * v.sesgo) / hh), Na = Math.abs(N), Hs = sc * (f.Hb ?? v.s * (f.H * v.co - f.N * v.sesgo) / hh), H = Math.abs(Hs), NJ = sc * f.N, HJ = sc * Math.abs(f.H), M = sc * Math.abs(f.M), Mz = sc * Math.abs(f.Mz), Mu = sc * (f.Mu || 0), T = sc * (f.T || 0), n = v.nombre, f0 = a.fy / GM0_AC, Av = w.s ? w.s.Av : v.d.Avz, VR = (sold ? Math.min(Av, 0.9 * w.L * p.tw) : Av) * f0 / r3, ec = v.te - (sold ? (w.tA + w.tB) / 2 : w.tc), ex = N * ec, y = { ex: NJ * ec, lat: Mu, exc: 0, tir: 0 }, tT = T > 1e3 ? `, con un torsor de ${kNm(T)}` : ''; y.N = NJ * v.s; y.M = (sc * f.M + y.ex) * v.s; X.push(y); hL = Math.min(hL, w.L); Nn += y.N; Mn += y.M;
      const hT = sold ? w.L : w.dt && w.db ? w.hs : 0, rT = hT ? T / (hT * p.tw ** 2 / 2 * f0 / r3) : 0, rN = sold ? (Na / (w.L * p.tw) + 4 * (M + Math.abs(ex)) / (w.L ** 2 * p.tw) + 4 * Mz / (w.L * p.tw ** 2)) / f0 : 0; let rt = rT;
      pon('vv', Gv, w.s ? 'Alma entallada a cortante' : 'Alma a cortante', E1 + '6.2.6 y SCI P358', Math.hypot(V0 / VR + rT, rN), () => `${_ekN(V0)} ≤ ${_ekN(VR)}${sold ? `, en los ${_fx(w.L, 0)} mm del cordón` : ''}${sold && Na > 1 ? `, con N = ${_ekN(N)}` : ''}${hT ? tT : ''} (${n})`, c, 'v' + i);
      if (w.s && sc) { const x = w.gh + w.ln, Me = V0 * x + M + Math.abs(N * (v.te - v.inf - w.s.g / v.ca)), ro = V0 > 0.5 * VR ? Math.max(0.01, 1 - (2 * V0 / VR - 1) ** 2) : 1, la = H * x + Mz, RL = (w.hs * p.tw ** 2 / 4 + (w.dt && w.db ? 0 : p.b ** 2 * p.tf / 4)) * f0; let WR = w.s.W * f0; if (w.dt && w.db) WR = Math.min(WR, vuelcoChapa(w.s.h, p.tw, x, a.fy)); pon('vm', Gv, 'Flexión donde acaba la entalla', E1 + '6.2.5 y 6.2.8', Me / (WR * ro) + Na / (w.s.A * f0) + la / RL, () => `${kNm(Me)} a ${_fx(x, 0)} mm ${so.del} ≤ ${kNm(WR * ro)}${Na > 1 ? `, con N = ${_ekN(N)}` : ''}${la > 1e3 ? `, y ${kNm(la)} de lado, de ${kNm(RL)}` : ''} (${n})`, c, 'v' + i); }
      if (sold) {
        const L = w.L, nn = (Math.abs(NJ) + HJ) / (2 * L) + 3 * (M + Math.abs(ex) + T) / (L * L) + Mz / (p.tw * L), s = V0 / (2 * L), g = Math.sqrt(2 * nn * nn + 3 * s * s) / w.fw; pon('sw', 'Soldaduras', J.pil ? `Alma de la viga ${so.al}` : `Alma de la vigueta a la de ${nj}`, E8 + '4.5.3', g / w.a, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(w.a, 1)}, en dos cordones de ${_fx(L, 0)} mm (${n})`, c, 'sol' + i); tn = Math.max(tn, p.tw);
      } else {
        const e = z => N * (v.te + v.tan * z - w.tc), Mb = V0 * w.z + M + Math.abs(e(w.z)), G = grupoVig(D, w, V0, N, Mb), pn = ang ? 2 : 1, Fv = pn * fvVig(D.d, D.cl), Fr = Math.hypot(G.v, G.h), tx = `V = ${_ekN(V0)} a ${_fx(w.z, 0)} mm ${so.del}`, ts = (w.nf - 1) * w.p1 / 2, Sy = D.nc * Array.from({ length: w.nf }, (_, j) => (j * w.p1 - ts) ** 2).reduce((x, y) => x + y, 0), FtR = 0.9 * CLASE_VIG[D.cl].fub * TOR_VIG[D.d] / GM2_AC;
        // la fuerza de lado y el torsor empujan el alma fuera de su plano: con una sola chapa, tiran de los tornillos; con dos angulares, la sujetan entre los dos
        const Fl = ang ? 0 : H / (w.nf * D.nc) + T * ts / Sy, la = H * w.z + Mz; y.lat += Hs * w.z;
        pon('tv', 'Tornillos', `Tornillos de la ${vg} a cortante${ang ? ' doble' : ''}`, E8 + 'tabla 3.4', Fr / Fv + Fl / (1.4 * FtR), () => `${_ekN(Fr)} en el peor ≤ ${_ekN(Fv)}${Fl > 50 ? `, y ${_ekN(Fl)} de tracción, de ${_ekN(FtR)}` : ''}; ${tx} (${n})`, c, 'tor' + i);
        const p2 = D.nc > 1 ? D.p2 : Infinity, ev = Math.min(w.eA, w.eB), bear = (t, fu, eV, eH) => Math.hypot(G.v / aplastaVig(D.d, t, fu, D.cl, eV, w.p1, eH, p2), G.h / aplastaVig(D.d, t, fu, D.cl, eH, p2, eV, w.p1)), bw = bear(p.tw, a.fu, ev, D.e2b), bp = bear(pn * D.t, D.S.fu, w.e1, D.e2);
        pon('tb', 'Tornillos', `Aplastamiento en el alma de la ${vg}`, E8 + 'tabla 3.4', bw, () => `${_ekN(G.v)} en vertical y ${_ekN(G.h)} en horizontal, contra ${_fx(p.tw, 1)} mm de alma (${n})`, c, 'tor' + i); pon('tp', 'Tornillos', `Aplastamiento en ${ang ? 'los angulares' : 'la chapa'}`, E8 + 'tabla 3.4', bp, () => `${_ekN(G.v)} en vertical y ${_ekN(G.h)} en horizontal, contra ${pn > 1 ? '2 × ' : ''}${_fx(D.t, 1)} mm (${n})`, c, 'cha' + i);
        // una sola chapa va a un lado del alma: el axil las dobla a las dos, en proporción a lo que resisten, y más si comprime
        const McR = w.hp * D.t ** 2 / 4 * D.S.fy / GM0_AC, MwR = w.hp * p.tw ** 2 / 4 * f0, co = !ang && N < -1, am = co ? 1 / Math.max(0.01, 1 - Na * 12 * w.z1 ** 2 / (Math.PI ** 2 * E_AC * w.hp * D.t ** 3)) : 1, Mx = ang ? 0 : Na * (p.tw + D.t) / 2 * am, re = Mx / (McR + MwR), NtR = 0.9 * (w.hp - w.nf * D.d0) * p.tw * a.fu / GM2_AC, lado = re > 0.005 ? `, y ${kNm(Mx)} por ir la chapa a un lado del alma, de ${kNm(McR + MwR)} entre las dos` : ''; y.exc = v.s * caraChapa(v) * Math.sign(N) * re * McR;
        const Vw = Math.min(VR, (Av - w.nf * D.d0 * p.tw) * a.fu / (r3 * GM2_AC)), eb = Math.min(w.eA, w.eB), Vb = Number.isFinite(eb) ? 0.5 * a.fu * p.tw * (D.e2b + (D.nc - 1) * D.p2 - (D.nc - 0.5) * D.d0) / GM2_AC + a.fy * p.tw * (eb + (w.nf - 1) * w.p1 - (w.nf - 0.5) * D.d0) / (r3 * GM0_AC) : Infinity, Vm = Math.max(1, Math.min(Vw, Vb));
        pon('vd', Gv, (w.s ? 'Desgarro del alma por los tornillos' : 'Alma taladrada a cortante') + (N > 1 || re > 0.005 ? ', con el axil' : ''), E8 + '3.10.2', V0 / Vm + Math.max(0, N) / NtR + re, () => `${_ekN(V0)} ≤ ${_ekN(Vm)}, por ${Vb < Vw ? 'el desgarro de bloque' : 'la sección neta'}${N > 1 ? `, y ${_ekN(N)} de ${_ekN(NtR)}` : ''}${lado} (${n})`, c, 'v' + i);
        if (!ang && w.z1 > D.t / 0.15) { // chapa larga: el trozo de alma que cogen los tornillos no debe girar con ellos
          const l = (w.nf - 1) * w.p1, b = (D.nc - 1) * D.p2, Vl = V0 * l / p.h, Vp = l * p.tw * f0 / r3, ro = Vl > 0.5 * Vp ? Math.max(0, 1 - (2 * Vl / Vp - 1) ** 2) : 1, R = l * l * p.tw / 6 * f0 * ro + (D.e2b + b) * p.tw * f0 / r3 * l, Ml = V0 * (w.z1 + b) + M + Math.abs(e(w.z1 + b));
          pon('vt', Gv, 'Alma junto a los tornillos, por ser larga la chapa', 'SCI P358, comprobación 4', Ml / R, () => `${kNm(Ml)} ≤ ${kNm(R)} (${n})`, c, 'v' + i);
        }
        const nm = ang ? 'Angulares' : 'Chapa', V1 = V0 / pn, TR = w.hp * D.t ** 2 / 2 * D.S.fy / (r3 * GM0_AC), qT = ang ? 0 : T / TR, [por, VP] = corteVig(D, w, D.t, D.S.fy, D.S.fu, D.e2); if (!ang) rt = Math.max(rt, qT); pon('pv', 'Chapa', `${nm} a cortante`, E8 + '3.10.2 y CECM', V1 / Math.max(1, VP) + qT, () => `${_ekN(V1)}${pn > 1 ? ' cada uno' : ''} ≤ ${_ekN(VP)}, por ${por}${qT > 0.005 ? `, y un torsor de ${kNm(T)}, de ${kNm(TR)}` : ''} (${n})`, c, 'cha' + i);
        const MR = vuelcoChapa(w.hp, D.t, w.z, D.S.fy), M1 = V1 * w.z + M / pn, N1 = Na / pn + (ang ? ((H + 6 * T / w.hp) * w.z + Mz) / (p.tw + D.t) : 0), Ng = w.hp * D.t * D.S.fy / GM0_AC, NR = co ? Ng * GM0_AC / GM1_AC * chiAc(w.z1 * Math.sqrt(12) / D.t / (Math.PI * Math.sqrt(E_AC / D.S.fy)), 'c') : Math.min(Ng, 0.9 * (w.hp - w.nf * D.d0) * D.t * D.S.fu / GM2_AC); pon('pm', 'Chapa', `${nm} a flexión y axil`, E1 + '6.2.5 y 6.3.2', Math.hypot(M1 / MR + N1 / NR + (ang ? 0 : la * am / McR) + re, qT), () => `${kNm(M1)} de ${kNm(MR)}${N1 > 1 ? ` y ${_ekN(N1)} de ${_ekN(NR)}` : ''}${pn > 1 ? ' en cada uno' : ''}${!ang && la > 1e3 ? `, y ${kNm(la)} por la fuerza de lado, de ${kNm(McR)}` : ''}${lado}${qT > 0.005 ? tT : ''} (${n})`, c, 'cha' + i);
        if (!ang) {
          const L = w.hp - 2 * w.a, nn = (Math.abs(NJ) + HJ) / (2 * L) + 3 * (Mb + T) / (L * L) + (la + re * McR) / (D.t * L), s = V0 / (2 * L), g = Math.sqrt(2 * nn * nn + 3 * s * s) / w.fw; pon('sw', 'Soldaduras', `Chapa ${so.al}`, E8 + '4.5.3', g / w.a, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(w.a, 1)}, en dos cordones de ${_fx(w.hp, 0)} mm (${n})`, c, 'sol' + i); tn = Math.max(tn, D.t);
        } else {
          // tornillos a la pieza que la recibe: cortante de cada lado y, si hay tracción, con el efecto palanca del ala del angular (casquillo en T). La fuerza de lado tira de una columna de tornillos y aprieta el otro angular
          const o = J.v[1 - i], fo = o ? z.v[1 - i] : null, k = 2 * w.nf, Ip = 2 * Sy + k * D.W ** 2 / 4, tir = ((H / w.nf + T * ts / Sy) * w.z + Mz / w.nf) / ((D.W + p.tw + D.t) / 2), Fx = V0 / k + T * D.W / 2 / Ip, Fy = H / k + T * ts / Ip, F1 = Math.hypot(Fx, Fy), Ft = Math.max(0, N) / k + (M + Math.abs(ex)) * ts / (2 * Sy) + tir, m1 = w.gs - D.t - 0.8 * PERFILES.L[D.an].r, nn = Math.min(w.es, 1.25 * m1), Mpl = 0.25 * Math.min(w.p1, 2 * m1 + 0.625 * w.es * 2) * D.t ** 2 * D.S.fy / GM0_AC, FT = Math.min(FtR, 2 * Mpl / m1, (Mpl + nn * FtR) / (m1 + nn)), Fj = fvVig(D.d, D.cl), e1 = F1 / Fj + Ft / (1.4 * FT), e2 = Ft / FT; y.tir = tir * w.nf; rt = Math.max(rt, T * ts / Ip / Fj, T * ts / Sy * w.z / ((D.W + p.tw + D.t) / 2) / FT);
          pon('jt', 'Tornillos', `Tornillos ${so.al}`, E8 + 'tabla 3.4', Math.max(e1, e2), () => `${_ekN(F1)} de cortante en cada uno ≤ ${_ekN(Fj)}${Ft > 1 ? ` y ${_ekN(Ft)} de tracción ≤ ${_ekN(FT)}, con el angular doblándose` : ''} (${n})`, c, 'tor' + i);
          const T2 = T + (fo ? sc * (fo.T || 0) : 0), Sx = Math.abs(f.V + (fo ? fo.V : 0)) / k + T2 * D.W / 2 / Ip, Sh = (H + (fo ? sc * Math.abs(fo.H) : 0)) / k + T2 * ts / Ip, eb1 = J.pil ? bordeArt(v, w, D) : Infinity, el = so.ti === 'ala' ? q.b / 2 - yArt(v) - D.W / 2 : Infinity, Rj = aplastaVig(D.d, so.t, jac.fu, D.cl, eb1, w.p1, el, D.W), Rh = aplastaVig(D.d, so.t, jac.fu, D.cl, el, D.W, eb1, w.p1), Ra = aplastaVig(D.d, D.t, D.S.fu, D.cl, w.e1, w.p1, w.es, Infinity), Rl = aplastaVig(D.d, D.t, D.S.fu, D.cl, w.es, Infinity, w.e1, w.p1), ap = (x, h, R, Q) => Math.hypot(x / R, h / Q);
          pon('jb', Gs, `Aplastamiento ${so.del}`, E8 + 'tabla 3.4', Math.max(ap(Sx, Sh, Rj, Rh), ap(Fx, Fy, Rj, Rh)), () => `${_ekN(Math.max(Math.hypot(Sx, Sh), F1))} por tornillo${fo ? `, con lo que traen las dos ${vg}s,` : ''} ≤ ${_ekN(Rj)}`, c, 'jac'); pon('ja', 'Tornillos', `Aplastamiento del angular contra ${nj}`, E8 + 'tabla 3.4', ap(Fx, Fy, Ra, Rl), () => `${_ekN(F1)} por tornillo ≤ ${_ekN(Ra)} (${n})`, c, 'cha' + i); tn = Math.max(tn, D.W);
        }
      }
      if (rt > 0.5 && T > 1e5) avisos.add(`${n} llega con torsor, y una unión solo por el alma no está pensada para llevarlo: céntrale la carga o sujétala de lado.`);
    });
    const hn = ang ? hL - D.nf * D.d0 : hL, Rl = 2 * so.t * Math.min(hL * jac.fy / GM0_AC, ang ? hn * jac.fu / GM2_AC : 1e12) / r3, ql = z.v.map((f, i) => f.V / D.v[i].L), Vs = hL * Math.max(Math.abs(ql.reduce((a, b) => a + b, 0)), ...ql.map(Math.abs)), igL = D.v.every(w => w.L === hL); pon('jv', Gs, J.pil ? `${_mayus(so.el)} a cortante junto a la unión` : `Alma de ${nj} a cortante junto a la unión`, E1 + '6.2.6', Vs / Rl, () => igL ? `${_ekN(Vs)}${J.v.length > 1 ? ` de las dos ${vg}s` : ''} ≤ ${_ekN(Rl)}, en ${_fx(hL, 0)} mm${J.pil ? '' : ' de alma'}` : `${J.v.map((v, i) => `${_ekN(Math.abs(z.v[i].V))} de ${v.nombre} en ${_fx(D.v[i].L, 0)} mm`).join(' y ')}: ${_fx(Vs / hL / 1e3, 2)} kN/mm ≤ ${_fx(Rl / hL / 1e3, 2)}`, c, 'jac');
    const de = k => Math.abs(X.reduce((s, x) => s + x[k], 0)), lat = de('lat') + de('exc'); if (J.pil) apoyoArt(J, D, z, pon, avisos, { tn, Nn, Mn, lat, X }); else if (Math.abs(Nn) > 1 || Math.abs(Mn) > 1 || lat > 1) { const R = almaNeta(q, jac.fy, D, X, tn); pon('jn', 'Jácena', `Alma de ${nj} doblada fuera de su plano`, E8 + 'tabla 7.13, por analogía', Math.abs(Nn) / R.NR + Math.abs(Mn) / R.MR + lat / R.ML, () => `${_ekN(Math.abs(Nn))} de ${_ekN(R.NR)}${Math.abs(Mn) > 1e3 ? ` y ${kNm(Math.abs(Mn))} de ${kNm(R.MR)}` : ''}${lat > 1e3 ? ` y ${kNm(lat)} de lado, de ${kNm(R.ML)}` : ''}, sin equilibrar por el otro lado`, c, 'jac'); }
    for (const K of D.k) if (K) contiEval(J, D, K, z, pon);
  }
  return fin();
}
/* Comprobaciones de la continuidad en un ala */
function contiEval(J, D, K, z, pon) {
  const a = K.a, G = 'Continuidad', c = z.nombre, zo = 'c' + a, A = a ? 'de abajo' : 'de arriba', S = aceroPl(D.pl, K.t), r3 = Math.sqrt(3), F = J.v.map((v, i) => alaViga(v, z.v[i], a)), peor = (b, k) => { const l = J.v.map((v, i) => eqViga(v, z.v[i], a, b || v.p.b, k)), m = Math.max(...l); return [m, l.indexOf(m)]; }, [mA, i] = peor(0, 2), [mC] = peor(K.b, 2), [m] = peor(K.bw || K.b), v = J.v[i], n = v.nombre, dF = Math.abs(F[0] - F[1]), E8 = 'EN 1993-1-8 ', id = t => t + a, tr = F[i] > 0 ? 'tracción' : 'compresión', q = J.q; if (mA < 1) return;
  const fa = v.d.fy / GM0_AC, NRa = K.tor && F[i] > 0 ? Math.min(v.p.b * v.p.tf * fa, 0.9 * (v.p.b - 2 * K.tor.d0) * v.p.tf * v.d.fu / GM2_AC) : v.p.b * v.p.tf * fa; pon(id('cf'), G, `Ala ${A} de la vigueta`, 'EN 1993-1-1 6.2.3', mA / NRa, () => `${_ekN(mA)} ≤ ${_ekN(NRa)}, a ${tr} (${n})`, c, zo);
  if (K.m === 'dir') { const g = Math.SQRT2 * mC / (K.lf * K.fw); pon(id('cs'), G, `Ala ${A} soldada al alma de ${J.nombre}`, E8 + '4.5.3', g / K.ga, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(K.ga, 1)}: ${_ekN(mC)} en ${_fx(K.lf, 0)} mm de cordón (${n})`, c, zo); }
  else {
    const NR = Math.min(K.b * K.t * S.fy / GM0_AC, K.tor && F[i] > 0 ? 0.9 * (K.b - 2 * K.tor.d0) * K.t * S.fu / GM2_AC : 1e12); pon(id('ct'), G, `Chapa ${A}`, 'EN 1993-1-1 6.2.3', mC / NR, () => `${_ekN(mC)} ≤ ${_ekN(NR)}, a ${tr}, con ${_fx(K.b, 0)} × ${_fx(K.t, 0)} mm`, c, zo);
    if (K.tor) { const fb = K.Fb(K.nt), R = 2 * K.nt * Math.min(K.Fv, fb); pon(id('cb'), G, `Tornillos de la chapa ${A}`, E8 + 'tabla 3.4', m / R, () => `${_ekN(m / 2 / K.nt)} en cada uno ≤ ${_ekN(Math.min(K.Fv, fb))}, por ${fb < K.Fv ? 'aplastamiento' : 'cortante'}${K.bp < 1 ? ' (reducido por el forro)' : ''}; ${2 * K.nt} M${K.tor.d} (${n})`, c, zo); }
    else { const R = 2 * Math.max(1, K.l - 2 * K.gs) * K.gs * K.fw / r3; pon(id('cs'), G, `Chapa ${A} soldada a la vigueta`, E8 + '4.5.3.3', m / R, () => `${_ekN(m)} ≤ ${_ekN(R)}, con dos cordones de ${_fx(K.l, 0)} mm y garganta de ${_fx(K.gs, 1)} mm (${n})`, c, zo); }
    if (K.m === 'plat') { const g = mC / (Math.SQRT2 * K.b * K.fwj); pon(id('cw'), G, `Chapa ${A} al alma de ${J.nombre}`, E8 + '4.5.3', g / K.aj, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(K.aj, 1)}, en dos cordones de ${_fx(K.b, 0)} mm`, c, zo); }
  }
  if (dF > 1) { if (K.m === 'pasa') { const g = 3, fw = _debil(S, aceroPl(J.base.sec.grado, q.tf)).fw, R = 2 * q.b * g * fw / r3; pon(id('cd'), G, `Desequilibrio en la chapa ${A}`, E8 + '4.5.3.3', dF / R, () => `${_ekN(dF)} entre las dos vigas ≤ ${_ekN(R)}, con la chapa cosida al ala de ${J.nombre} con garganta de 3 mm`, c, zo); }
    else { const fy = aceroPl(J.base.sec.grado, q.tw).fy, b0 = q.h - 2 * q.tf - 2 * q.r, be = Math.min(0.85, K.b / b0), R = fy * q.tw * q.tw * (2 + 2.8 * be) / Math.sqrt(1 - 0.9 * be) / GM0_AC; pon(id('cd'), 'Jácena', `Alma de ${J.nombre} por el desequilibrio en el ala ${A}`, E8 + 'tabla 7.13, por analogía', dF / R, () => `${_ekN(dF)} que no equilibra la viga de enfrente ≤ ${_ekN(R)}`, c, 'jac'); } }
}

/* ---------- Dimensionado ---------- */
/* Combinaciones de tornillos y chapa que se prueban, de menos a más material */
function candidatasVig(J, u, gen) {
  const ti = tipoVig(J, u, gen); if (ti === 'sol') return [{}]; const L = [], ds = u.d ? [u.d] : [12, 16, 20, 24], nfs = u.nf ? [u.nf] : [2, 3, 4, 5, 6, 7, 8], hm = Math.max(...J.v.map(v => v.p.h));
  for (const d of ds) for (const nf of nfs) for (const nc of ti === 'ang' ? [1] : u.nc ? [u.nc] : [1, 2]) for (const x of ti === 'ang' ? u.an ? [u.an] : ANG_VIG : u.t ? [u.t] : [6, 8, 10, 12, 15, 20]) { const t = ti === 'ang' ? PERFILES.L[x].t : x, d0 = agujeroVig(d), hp = 2 * multiplo(1.5 * d0, 5) + (nf - 1) * multiplo(3 * d0, 5), an = ti === 'ang' ? 2 * PERFILES.L[x].h * 2 : 5 * d0; L.push({ d, nf, nc, ...(ti === 'ang' ? { an: x } : { t: x }), coste: hp * t * an / 1e5 + nf * nc * (ti === 'ang' ? 2 : 1) * (0.35 + (d / 16) ** 2 * 0.35) + (d === 12 && hm > 180 ? 1 : 0) + (hp < 0.6 * hm - 5 ? 100 : 0) }); /* mejor que coja 0,6 veces el canto, para sujetar el giro de la vigueta */ }
  return L.sort((a, b) => a.coste - b.coste);
}
/* Unión de unos nudos iguales: la misma para todos, con la que cumple el más cargado. Devuelve lo elegido y los casos que la deciden */
function elegirVig(J, L, u, gen) {
  const Fz = casosPeores(L), C = candidatasVig(J, u, gen); for (let vez = 0; ; vez++) {
    let mejor = null, ok = false, n = 0; for (const c of C) { const D = medidasVig(J, c, u, gen, Fz); if (D.mal.length && mejor && mejor.D.mal.length <= D.mal.length && n++ < 1e4) { if (mejor.D.mal.length || C.length > 1) continue; } const e = evaluarVig(J, D, Fz), k = D.mal.length * 100 + e.eta; if (e.cumple) { mejor = { c, D }; ok = true; break; } if (!mejor || k < mejor.k - 1e-9) mejor = { k, c, D }; }
    // lo elegido se mira con todos los casos: si alguno de los que no se habían contado no cumple, entra en la cuenta y se vuelve a elegir
    let peor = null, x = 1.0001; if (ok && vez < 6 && !evaluarVig(J, mejor.D, L).cumple) for (const z of L) if (!Fz.includes(z)) { const { eta } = evaluarVig(J, mejor.D, [z]); if (eta > x) { x = eta; peor = z; } } if (!peor) return { c: mejor.c, Fz }; Fz.push(peor);
  }
}
/* Resuelve unas uniones [{J, u: lo que fija el usuario, Fz}]: las iguales llevan las mismas medidas. Cada resultado se conoce por k */
function resolverVig(items, gen, sin) {
  const G = new Map(), out = []; for (const q of items) { const k = firmaVig(q.J) + JSON.stringify(q.u); if (!G.has(k)) G.set(k, { u: q.u, L: [] }); G.get(k).L.push(q); }
  for (let { u, L } of G.values()) {
    const orden = L.map(({ J, Fz }) => ({ J, Fz, v: J.v.map(firmaViga2) })), ref = orden[0].v, F = orden.flatMap(q => q.v[0] === ref[0] ? q.Fz : q.Fz.map(z => ({ ...z, v: [...z.v].reverse() }))), J0 = L[0].J; let { c, Fz } = elegirVig(J0, F, u, gen); // los nudos en espejo se miran al revés
    if (!u.ti && !u.an && tipoVig(J0, u, gen) === 'ang') { const auto = o => { const e = Object.keys(u).length || o.ti ? elegirVig(J0, F, o, gen) : { c, Fz }; return !medidasVig(J0, e.c, o, gen, e.Fz).mal.length; }; if (!auto({}) && auto({ ti: 'cha' })) { u = { ...u, ti: 'cha' }; ({ c, Fz } = elegirVig(J0, F, u, gen)); } } // donde no caben los angulares se propone una chapa. Lo deciden las medidas del programa, no las que fije el usuario
    for (const q of orden) { const D = medidasVig(q.J, c, u, gen, q.v[0] === ref[0] ? Fz : Fz.map(z => ({ ...z, v: [...z.v].reverse() }))), e = evaluarVig(q.J, D, q.Fz); out.push({ id: q.J.id, k: q.J.k ?? q.J.id, J: q.J, D, ...e, sin, V: Math.max(0, ...q.Fz.flatMap(z => z.v.map(f => Math.abs(f.V)))), M: Math.max(0, ...q.Fz.flatMap(z => z.v.map(f => Math.abs(f.M)))), N: Math.max(0, ...q.Fz.flatMap(z => z.v.map(f => Math.abs(f.N)))) }); }
  }
  return out.sort((a, b) => a.id - b.id || (a.k < b.k ? -1 : 1));
}
/* Todas las uniones entre vigas. Sin R, solo sus medidas */
function comprobarViguetas(m, R) {
  const g = m._memo && m._memo.get('vig'); if (g && g.R === R) return g.v; const { lista, por } = nudosViga(m), out = resolverVig(lista.map(J => ({ J, u: m.nudo(J.id).vig || {}, Fz: R ? esfuerzosViga(J, R) : [] })), validarUni(m.uni), !R);
  const v = { lista: out, por, de: new Map(out.map(r => [r.id, r])), R }; if (m._memo) m._memo.set('vig', { R, v }); return v;
}

/* ---------- Piezas en el espacio ---------- */
/* Punto junto a una viga: x desde la cara que la recibe, t hacia arriba e y a lo largo de ella */
const enVig = (J, v, x, t, y) => V.add(J.O, V.mul(V.add(V.add(V.mul(J.n, v.s * (v.x0 + x)), V.mul(J.up, t)), V.mul(J.yc, y + v.sesgo / v.co * x)), 1e-3)), caraChapa = v => v.ala ? -v.ala : -1; // la chapa va por el lado sin alas de una U y, en un perfil en I, por el que se ve en el alzado
/* Donde empieza la chapa a la altura t: si el pilar se quiebra y su cara se separa, llega hasta ella */
const iniChapa = (J, v, t) => J.dq ? Math.min(0, huecoQuiebro(J.dq, V.mul(J.n, v.s), J.up, J.yc, v.x0, [t]).bies) : 0;
/* Cara exterior del ala a = 0 arriba, 1 abajo, a la distancia x */
const alaEn = (v, a, x) => (a ? v.inf : v.sup) + v.tan * x;
/* Extremo de una vigueta, para mallaBarra: es una sola pieza hasta el plano que pasa por q, y a partir del que pasa por p le falta la entalla */
function extremoVig(J, D, i) {
  const v = J.v[i], w = D.v[i], x1 = w.gh + w.ln, en = x => V.add(J.O, V.mul(J.n, v.s * (v.x0 + x) * 1e-3)), F = t => enVig(J, v, x1, t + v.tan * x1, v.y), quita = w.ln ? [...(w.dt ? [{ p: F(v.sup - w.dt), d: J.up }] : []), ...(w.db ? [{ p: F(v.inf + w.db), d: V.mul(J.up, -1) }] : [])] : [];
  return { p: en(quita.length ? x1 : w.gh), n: J.n, q: en(w.gh), quita };
}
/* Chapas, angulares, forros y tornillos: prismas {tipo, B, h, zonas} */
function solidosVig(r) {
  const { J, D } = r, S = [], k = 1e-3, pr = (tipo, B, h, zonas) => S.push({ tipo, B, h, zonas }), hex = (c, u, w, R) => Array.from({ length: 6 }, (_, i) => V.add(c, V.add(V.mul(u, R * k * Math.cos(i * Math.PI / 3)), V.mul(w, R * k * Math.sin(i * Math.PI / 3)))));
  const perno = (c, eje, a, b, d, u, w, zonas) => { for (const [o, l] of [[a, -0.65 * d], [b, 0.8 * d]]) if (o !== null) pr('tornillo', hex(V.add(c, V.mul(eje, o * k)), u, w, 0.92 * d), V.mul(eje, l * k), zonas); }; // cabeza en a y tuerca en b
  J.v.forEach((v, i) => {
    const w = D.v[i], tw = v.p.tw / 2, rect = (x0, x1, y, x2 = x0) => [[x0, w.tc - w.hp / 2], [x1, w.tc - w.hp / 2], [x1, w.tc + w.hp / 2], [x2, w.tc + w.hp / 2]].map(([x, t]) => enVig(J, v, x, t, y)), ex = V.norm(V.add(V.mul(J.n, v.s), V.mul(J.yc, v.sesgo / v.co))); if (D.ti === 'sol') return; const z = ['cha' + i], filas = Array.from({ length: w.nf }, (_, f) => w.tc + (f - (w.nf - 1) / 2) * w.p1);
    if (D.ti === 'cha') { const g = caraChapa(v); pr('chapa', rect(iniChapa(J, v, w.tc - w.hp / 2), w.bp, v.y + g * tw, iniChapa(J, v, w.tc + w.hp / 2)), V.mul(J.yc, g * D.t * k), z); for (const t of filas) for (let c = 0; c < D.nc; c++) perno(enVig(J, v, w.x1 + c * D.p2, t, v.y), V.mul(J.yc, g), -tw, tw + D.t, D.d, ex, J.up, ['tor' + i]); return; }
    for (const g of [1, -1]) { pr('angular', rect(0, D.la, v.y + g * tw), V.mul(J.yc, g * D.t * k), z); pr('angular', rect(0, D.t, v.y + g * (tw + D.t)), V.mul(J.yc, g * (D.la - D.t) * k), z); for (const t of filas) perno(enVig(J, v, 0, t, v.y + g * D.W / 2), V.mul(J.n, -v.s), -D.t, J.v.length > 1 ? null : v.x0 + J.so.t - (J.so.ti === 'ala' ? v.x0 : J.so.t / 2) + (v.wo || 0), D.d, J.yc, J.up, ['tor' + i]); }
    for (const t of filas) perno(enVig(J, v, w.x1, t, v.y), J.yc, -tw - D.t, tw + D.t, D.d, ex, J.up, ['tor' + i]);
  });
  // la chapa que cruza la jácena es una sola; con las viguetas en distinta pendiente se dobla en el eje, y ahí sí se ve la línea
  const recta = (K, [v, u]) => { const en = (v, x) => enVig(J, v, x, alaEn(v, K.a, x), v.y), h = J.q.tw / 2, e = K.x0 + K.l, a = en(v, e), b = en(u, e); return K.m === 'pasa' && [en(v, -h), en(u, -h)].every(p => V.len(V.cross(V.sub(p, a), V.norm(V.sub(b, a)))) < 2e-4); };
  for (const K of D.k) if (K && K.m !== 'dir') J.v.forEach((v, i) => {
    const una = J.v.length === 2 && recta(K, J.v), sg = K.a ? -1 : 1, xe = K.x0 + K.l, xi = K.m === 'pasa' ? -J.q.tw / 2 : 0, z = ['c' + K.a], tira = (x0, x1, d0, t, b) => pr('chapa', [[x0, d0], [x1, d0], [x1, d0 + t], [x0, d0 + t]].map(([x, d]) => enVig(J, v, x, alaEn(v, K.a, x) + sg * d, v.y - b / 2)), V.mul(J.yc, b * k), z), pt = (v, d) => enVig(J, v, xe, alaEn(v, K.a, xe) + sg * d, v.y - K.b / 2); if (!una) tira(xi, xe, K.fo, K.t, K.b); else if (!i) pr('chapa', [[v, K.fo], [J.v[1], K.fo], [J.v[1], K.fo + K.t], [v, K.fo + K.t]].map(q => pt(...q)), V.mul(J.yc, K.b * k), z); if (K.fo) tira(K.x0, xe, 0, K.fo, K.tor || !K.a ? K.b : K.b0);
    if (K.tor) for (const g of [1, -1]) for (let i = 0; i < K.nt; i++) { const x = K.x0 + K.e1 + i * K.p1; perno(enVig(J, v, x, alaEn(v, K.a, x), v.y + g * K.w), V.mul(J.up, -sg), -K.fo - K.t, v.tf, K.tor.d, J.yc, J.n, z); }
  }); return S;
}
/* Cordones: {tipo, p0, p1, u, v, a}, con un lado según u y el otro según v */
function cordonesVig(r) {
  const { J, D } = r, L = [], pon = (tipo, p0, p1, u, v, a) => L.push({ tipo, p0, p1, u, v, a }), ab = V.mul(J.up, -1);
  J.v.forEach((v, i) => {
    const w = D.v[i], tw = v.p.tw / 2, sal = V.mul(J.n, v.s), Y = g => V.mul(J.yc, g), ve = (tipo, y, g, t0, t1) => { const x = t => tipo === 'chapa' ? iniChapa(J, v, t) : 0; pon(tipo, enVig(J, v, x(t0), t0, y), enVig(J, v, x(t1), t1, y), sal, Y(g), w.a); }; if (D.ti === 'sol') for (const g of [1, -1]) ve('alma', v.y + g * tw, g, w.tB, w.tB + w.L);
    if (D.ti === 'cha') { const g = caraChapa(v); ve('chapa', v.y + g * tw, -g, w.tc - w.hp / 2, w.tc + w.hp / 2); ve('chapa', v.y + g * (tw + D.t), g, w.tc - w.hp / 2, w.tc + w.hp / 2); }
    for (const K of D.k) if (K) {
      const sg = K.a ? -1 : 1, fu = K.a ? ab : J.up, de = K.a ? J.up : ab, t0 = alaEn(v, K.a, 0);
      if (K.m === 'dir') { pon('ala', enVig(J, v, 0, t0, v.y0), enVig(J, v, 0, t0, v.y1), sal, fu, K.ga); for (const [a, b] of [[v.y0, v.y - tw - v.p.r], [v.y + tw + v.p.r, v.y1]]) if (b - a > 3) pon('ala', enVig(J, v, 0, t0 - sg * v.tf, a), enVig(J, v, 0, t0 - sg * v.tf, b), sal, de, K.ga); continue; }
      if (K.gs) { const an = K.a ? K.b0 : K.b, d = K.fo; for (const g of [1, -1]) { const q = x => enVig(J, v, x, alaEn(v, K.a, x) + sg * d, v.y + g * an / 2); pon('continuidad', q(K.x0), q(K.x0 + K.l), J.up, Y(g), K.gs); } }
      if (K.m === 'plat') for (const [d, u] of [[0, de], [K.t, fu]]) pon('continuidad', enVig(J, v, 0, t0 + sg * d, v.y - K.b / 2), enVig(J, v, 0, t0 + sg * d, v.y + K.b / 2), sal, u, K.aj);
    }
  }); return L;
}
const COL_VIG = { chapa: [0.80, 0.56, 0.26], angular: [0.80, 0.56, 0.26], tornillo: [0.30, 0.36, 0.42] }, colorVig = (r, q) => { const e = r.sin ? 0 : Math.max(0, ...q.zonas.map(z => r.zonas[z] || 0)); return e > 1.0001 ? [0.90, 0.42, 0.37] : e > 0.9 ? [0.95, 0.74, 0.30] : COL_VIG[q.tipo]; };
