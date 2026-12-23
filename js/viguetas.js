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
      const t = !(I || U) || b.sec.doble ? 'llega a otra viga, pero no es un perfil en I, en H o en U simple' : Math.abs(la) > 0.26 || Math.abs(su) > 0.35 ? 'llega a otra viga en ángulo' : Math.abs(V.dot(f.z, up)) < 0.9 || Math.abs(V.dot(f.z, yc)) > 0.2 ? 'está girada respecto a la viga que la recibe' : datosAcero(b.sec).q.h > q.h + 1 ? 'es más alta que la viga que la recibe' : c * 1000 > Math.max(0, (q.tw / 2 - s * V.dot(V.sub(EN.desf.get(b.id), EN.desf.get(base.id)), n) * 1000) / co) + 1 ? 'no llega al alma de la viga que la recibe: sobresale de ella por arriba o por abajo' : L.some(w => w.s === s) ? 'coincide con otra viga en la misma cara' : ''; if (t) { no(b, t); continue; }
      const g = datosAcero(b.sec), p = g.q, ca = co / Math.hypot(co, su), S = V.mul(V.sub(V.add(m.pos(id), EN.desf.get(b.id) || [0, 0, 0]), O), 1000), X = V.add(S, V.mul(v, (q.tw / 2 - s * V.dot(S, n)) / co)), sy = V.dot(f.y, yc) < 0 ? -1 : 1, y = V.dot(X, yc), te = V.dot(X, up), hv = p.h / ca, y0 = y + sy * (U ? g.vert.reduce((a, w) => Math.min(a, w[0]), 1e9) : -p.b / 2), y1 = y0 + sy * p.b;
      L.push({ b, lado, s, co, ca, tan: su / co, sesgo: la, y: U ? y0 + sy * p.tw / 2 : y, y0: Math.min(y0, y1), y1: Math.max(y0, y1), U, ala: U ? sy : 0, te, hv, sup: te + hv / 2, inf: te - hv / 2, tf: p.tf / ca, d: g, p, cara: c, zs: Math.sign(V.dot(f.z, up)), art: !!(lado ? b.rj : b.ri), nombre: m.nombreBarra(b.id), L: m.largo(m.pieza(b.id)) * 1000 });
    }
    if (!L.length) continue; L.sort((a, b) => a.s - b.s); const con = L.length > 1 && L.every(v => !v.art); L.forEach(v => { v.solo = !v.art && !con; });
    lista.push({ vig: true, id, base, d, q, O, up, n, zc: n, yc, fr: -1, g: e.x, v: L, con, fin: P.length === 1, nombre: m.nombreBarra(base.id) });
  }
  const R = { lista, por }; if (m._memo) m._memo.set(k, R); return R;
}
/* Uniones iguales: mismos perfiles, niveles, pendiente y extremos */
const firmaViga2 = v => JSON.stringify([v.b.sec, Math.round(v.sup), Math.round(v.inf), v.tan.toFixed(2), Math.abs(v.sesgo).toFixed(2), v.art]), firmaVig = J => JSON.stringify([J.base.sec, J.con, ...J.v.map(firmaViga2).sort()]);
/* En cada ELU y en cada viga: N (a tracción), V hacia arriba, H a lo largo de la jácena, M positivo si tracciona el ala de arriba y Mz, en la cara del alma de la jácena */
const esfuerzosViga = (J, R) => R.casos.filter(c => c.tipo === 'ELU').map(c => ({ nombre: c.nombre, v: J.v.map(v => { const q = _alNudo(R, v.b, v.lado, c, v.cara); return { N: V.dot(q.F, J.n) * v.s, V: V.dot(q.F, J.up), H: V.dot(q.F, J.yc), M: v.art ? 0 : q.My * v.zs, Mz: v.art ? 0 : q.Mz }; }) }));
/* Los casos que pueden decidir las medidas, de todos los de unos nudos iguales */
function casosPeores(L) {
  const S = new Set(), n = L.length ? L[0].v.length : 0, max = f => { let w = null, x = 1e-9; for (const z of L) { const y = f(z); if (y > x) { x = y; w = z; } } if (w) S.add(w); }, a = Math.abs; max(z => a(z.v.reduce((s, f) => s + f.V, 0)));
  for (let i = 0; i < n; i++) for (const f of [z => a(z.V), z => z.N, z => -z.N, z => z.M, z => -z.M, z => a(z.V) + a(z.N) + a(z.H), z => a(z.H), z => a(z.Mz), z => a(z.M) / 200 + a(z.N) / 2 + a(z.Mz) / 60, z => a(z.V) + a(z.M) / 100]) max(z => f(z.v[i])); return [...S];
}

/* ---------- Piezas ---------- */
const agujeroVig = d => d + (d < 16 ? 1 : d < 27 ? 2 : 3), fvVig = (d, cl) => CLASE_VIG[cl].av * CLASE_VIG[cl].fub * TOR_VIG[d] / GM2_AC;
/* Aplastamiento (tabla 3.4). e1 y p1 en la dirección de la fuerza; e2 y p2, a través */
function aplastaVig(d, t, fu, cl, e1, p1, e2, p2) { const d0 = agujeroVig(d), ab = Math.min(1, e1 / (3 * d0), p1 / (3 * d0) - 0.25, CLASE_VIG[cl].fub / fu), k1 = Math.min(2.5, 2.8 * e2 / d0 - 1.7, 1.4 * p2 / d0 - 1.7); return Math.max(0, k1 * ab * fu * d * t / GM2_AC); }
/* Sección de la vigueta entallada, por rectángulos y sin contar los acuerdos */
function seccionEntalla(v, dt, db) {
  const p = v.p, R = [[p.tw, db ? db * v.ca : p.tf, p.h - (dt ? dt * v.ca : p.tf)]]; if (!db) R.push([p.b, 0, p.tf]); if (!dt) R.push([p.b, p.h - p.tf, p.h]); const A = R.reduce((s, [b, a, c]) => s + b * (c - a), 0), g = R.reduce((s, [b, a, c]) => s + b * (c - a) * (a + c) / 2, 0) / A, I = R.reduce((s, [b, a, c]) => s + b * (c - a) ** 3 / 12 + b * (c - a) * ((a + c) / 2 - g) ** 2, 0), lo = Math.min(...R.map(r => r[1])), hi = Math.max(...R.map(r => r[2]));
  return { A, I, W: I / Math.max(hi - g, g - lo), h: hi - lo, Av: dt && db ? (hi - lo) * p.tw : dt || db ? A - p.b * p.tf + (p.tw + 2 * p.r) * p.tf / 2 : v.d.Avz };
}
/* Vuelco de una chapa de canto, de alto h y grosor t, cargada a una distancia z de su arranque */
function vuelcoChapa(h, t, z, fy) { const W = t * h * h / 6, Mc = 4.013 / z * Math.sqrt(E_AC * h * t ** 3 / 12 * G_AC * h * t ** 3 / 3), x = chiAc(Math.sqrt(W * fy / Mc), 'd'); return Math.min(W * fy / GM0_AC, x * W * fy / GM1_AC); }

/* Tipo de unión: el del nudo o el general. Los angulares piden ángulo recto: si no lo es, chapa */
const tipoVig = (J, u, gen) => u.ti || (gen.vig === 'ang' && J.v.some(v => Math.abs(v.sesgo) > 0.02) ? 'cha' : gen.vig || 'sol');
/* Dos filas de tornillos en las alas de unas vigas: si caben entre el alma y el borde, y a qué separación */
function torAla(vs, d) { const d0 = agujeroVig(d), e2 = Math.ceil(1.2 * d0), w = Math.min(...vs.map(v => v.p.b)) - 2 * e2; return { d, d0, e2, w, ok: Math.min(...vs.map(v => (w - v.p.tw) / 2 - v.p.r)) >= 0.95 * d && !vs.some(v => v.U) }; }
/* Medidas de la unión con lo elegido (c), lo que fija el usuario (u) y los casos que la deciden (Fz) */
function medidasVig(J, c, u, gen, Fz) {
  const q = J.q, ti = tipoVig(J, u, gen), gh = ti === 'sol' ? 0 : HOLG_VIG, pl = gen.ac || (ACERO_PLACA[J.base.sec.grado] ? J.base.sec.grado : 'S275'), D = { ti, gh, pl, cl: u.cl || '8.8', cs: u.cs || (ti === 'sol' || !torAla(J.v, u.dt || 12).ok ? 'sol' : 'tor'), mal: [], k: [null, null] }, Lg = q.h / 2 - q.tf - q.r, xt = (q.b - q.tw) / 2 + HOLG_VIG, jac = aceroPl(J.base.sec.grado, q.tw), mal = t => { if (!D.mal.includes(t)) D.mal.push(t); }; D.Lg = Lg;
  D.v = J.v.map(v => { // entalla: hasta pasar el acuerdo de la jácena, por arriba, por abajo o por los dos lados
    const al = v.tf + v.p.r, na = Math.max(v.sup, v.sup + v.tan * xt) - Lg, nb = -Lg - Math.min(v.inf, v.inf + v.tan * xt), fondo = x => x > 0.5 ? u.dn || multiplo(Math.max(x, al), 5) : 0, dt = fondo(na), db = fondo(nb), ln = dt || db ? u.ln || multiplo(xt - gh, 5) : 0;
    if ((dt && dt < na - 0.5) || (db && db < nb - 0.5)) mal(`la entalla de ${v.nombre} es poco profunda: tiene que salvar ${_fx(Math.max(dt ? na : 0, db ? nb : 0), 0)} mm`); if (ln && ln < xt - HOLG_VIG - gh) mal(`la entalla de ${v.nombre} es corta: su ala choca con la de ${J.nombre}`);
    const tA = Math.min(Lg, v.sup - (dt || al)), tB = Math.max(-Lg, v.inf + (db || al)); if (tA - tB < 40) mal(`a ${v.nombre} le queda muy poca alma para unirla`); return { dt, db, ln, tA, tB, hs: Math.max(10, tA - tB), s: dt || db ? seccionEntalla(v, dt, db) : null };
  });
  if (ti === 'sol') D.v.forEach((w, i) => { const v = J.v[i], a = aceroPl(v.b.sec.grado, v.p.tw); w.L = Math.floor(w.hs); w.fw = _debil(a, jac).fw; w.plena = Math.max(3, _mm5(v.p.tw * a.fy / GM0_AC / (Math.SQRT2 * w.fw))); w.gm = 0.7 * Math.min(v.p.tw, q.tw); w.a = u.a || Math.max(3, Math.min(w.plena, Math.floor(2 * w.gm) / 2)); });
  else {
    const d = D.d = c.d, d0 = D.d0 = agujeroVig(d), nf = D.nf = c.nf, nc = D.nc = ti === 'ang' ? 1 : c.nc, S = aceroPl(pl, 10), ang = ti === 'ang' ? PERFILES.L[c.an] : null; D.S = S; D.e2b = multiplo(2 * d0, 5); D.p2 = multiplo(3 * d0, 5); D.e2 = multiplo(1.5 * d0, 5);
    if (ang) { const g = Math.max(multiplo(ang.t + ang.r + 0.95 * d, 5), multiplo(ang.h / 2, 5)); D.an = c.an; D.la = ang.h; D.t = ang.t; D.g = g; D.e2b = g - gh; D.e2 = ang.h - g; D.W = multiplo(Math.max(...J.v.map(v => v.p.tw)) + 2 * g, 5); if (D.e2 < 1.2 * d0) mal(`los tornillos M${d} no caben en las alas de ${c.an}`); if (J.v.some(v => Math.abs(v.sesgo) > 0.02)) mal('los angulares piden una llegada en ángulo recto: usa una chapa o la unión soldada'); } else D.t = c.t;
    D.z1 = gh + D.e2b; D.z = D.z1 + (nc - 1) * D.p2 / 2; D.bp = D.z1 + (nc - 1) * D.p2 + D.e2; const zm = D.bp, l = D.v.map((w, i) => [w.tA - Math.max(0, -J.v[i].tan) * zm, w.tB + Math.max(0, J.v[i].tan) * zm]); if (ang && l.length > 1) { const a = Math.min(l[0][0], l[1][0]), b = Math.max(l[0][1], l[1][1]); l.forEach(x => { x[0] = a; x[1] = b; }); }
    const cabe = Math.min(...l.map(x => x[0] - x[1])), alto = (e, p) => 2 * e + (nf - 1) * p; let e1 = multiplo(1.5 * d0, 5), p1 = multiplo(3 * d0, 5); if (alto(e1, p1) > cabe) { const e0 = Math.ceil(1.2 * d0); p1 = Math.max(Math.ceil(2.2 * d0), Math.min(p1, Math.floor((cabe - 2 * e0) / (nf - 1) / 5) * 5)); e1 = Math.max(e0, Math.min(e1, Math.floor((cabe - (nf - 1) * p1) / 10) * 5)); } D.e1 = e1; D.p1 = p1; D.hp = alto(e1, p1); D.cabe = cabe; if (D.hp > cabe + 0.5) mal(`${nf} filas de M${d} piden ${_fx(D.hp, 0)} mm de alto y en el alma hay ${_fx(Math.max(0, cabe), 0)}`);
    D.v.forEach((w, i) => { w.tc = (l[i][0] + l[i][1]) / 2; w.eA = w.dt ? w.tA - w.tc - (nf - 1) * p1 / 2 : Infinity; w.eB = w.db ? w.tc - (nf - 1) * p1 / 2 - w.tB : Infinity; w.L = D.hp; const a = aceroPl(pl, D.t); if (!ang) { w.fw = _debil(a, jac).fw; w.plena = gargantaPlena(D.t, a, w.fw); w.gm = 0.7 * Math.min(D.t, q.tw); w.a = u.a || Math.max(3, Math.min(w.plena, Math.floor(2 * w.gm) / 2)); } });
  }
  if (J.con) for (const a of [0, 1]) D.k[a] = contViga(J, D, u, Fz, a); D.k.forEach(k => { if (k && k.mal) mal(k.mal); }); return D;
}
/* Fuerza en un ala de una viga continua: a = 0 arriba, 1 abajo. Fe suma la flexión lateral y la fuerza de lado, repartidas entre las dos alas */
const alaViga = (v, f, a) => (a ? -1 : 1) * f.M / (v.p.h - v.p.tf) + f.N / 2, eqViga = (v, f, a, bw) => Math.hypot(Math.abs(alaViga(v, f, a)) + Math.abs(f.Mz) / bw, f.H / 2);
/* Continuidad de un ala. m: 'pasa', chapa que cruza la jácena por fuera; 'dir', el ala soldada a su alma; 'plat', chapa soldada a su alma y unida al ala.
   x0: del alma de la jácena al comienzo del solape; l: largo del solape a cada lado; b, t: ancho y grosor de la chapa; fo: forro */
function contViga(J, D, u, Fz, a) {
  const q = J.q, vs = J.v, sg = a ? -1 : 1, cara = vs.map(v => sg * (a ? v.inf : v.sup)), ent = D.v.map(w => a ? w.db : w.dt), K = { a, mal: '', fo: 0 }, ba = Math.min(...vs.map(v => v.p.b)), tf = Math.min(...vs.map(v => v.p.tf)), donde = a ? 'de abajo' : 'de arriba', S = t => aceroPl(D.pl, t), fmax = bw => Math.max(0, ...Fz.flatMap(z => z.v.map((f, i) => eqViga(vs[i], f, a, bw)))), vf = vs.map(v => aceroPl(v.b.sec.grado, v.p.tf));
  if (ent.some(x => x > 0)) {
    K.m = 'pasa'; const xb = (q.b - q.tw) / 2, nec = Math.max(...vs.flatMap((v, i) => [0, xb].map(x => q.h / 2 - cara[i] - sg * v.tan * x))); K.fo = nec <= 1 ? 0 : FORRO_VIG.find(t => t >= nec - 0.5) || 0; K.x0 = Math.max(...D.v.map(w => D.gh + w.ln));
    if (!ent.every(x => x > 0) || Math.abs(cara[0] - cara[1]) > 3) K.mal = `las alas ${donde} de las dos vigas no están al mismo nivel, y la chapa no puede unirlas: iguálalas o articula sus extremos`; else if (Math.abs(vs[0].tan + vs[1].tan) > 0.03) K.mal = `las dos vigas cambian de pendiente en la jácena, y la chapa ${donde} no puede ir recta`; else if (nec > 20.5) K.mal = `el ala ${a ? 'de abajo queda' : 'de arriba queda'} ${_fx(nec, 0)} mm metida respecto a la de ${J.nombre}: enrásalas para que la chapa de continuidad cruce`;
  } else { K.m = D.ti === 'sol' && D.cs === 'sol' ? 'dir' : 'plat'; K.x0 = D.gh + 5; if (Math.abs(cara[0] - cara[1]) > Math.max(...vs.map(v => v.p.tf))) K.mal = `las alas ${donde} de las dos vigas llegan a distinto nivel y la fuerza de una no pasa a la otra: iguala sus cantos o articula sus extremos`; }
  const w0 = Math.min(...vs.map(v => 2 * v.p.b - v.p.tw - (v.U ? 1 : 2) * v.p.r)); K.b0 = ba;
  if (K.m === 'dir') { K.lf = w0; K.t = tf; K.b = ba; K.fw = Math.min(...vf.map(f => _debil(f, aceroPl(J.base.sec.grado, q.tw)).fw)); K.gm = 0.7 * Math.min(tf, q.tw); const Fe = fmax(ba); K.ga = u.ac || Math.max(3, Math.min(_mm5(Math.SQRT2 * Fe / (w0 * K.fw)), Math.max(3, Math.floor(1.4 * tf) / 2))); return K; }
  if (D.cs === 'sol') {
    const sold = t => u.ac || Math.max(3, Math.floor(1.4 * Math.min(t, tf)) / 2), ancho = g => a ? ba + 2 * multiplo(g * Math.SQRT2 + 5, 5) : Math.floor((ba - 2 * (g * Math.SQRT2 + 3)) / 5) * 5; let t = u.tc || 0; if (!t) t = ESP_UNI.find(x => { const b = ancho(sold(x)); return x >= 0.6 * tf && fmax(b) <= b * x * S(x).fy / GM0_AC; }) || 40;
    K.t = t; K.gs = sold(t); K.b = ancho(K.gs); K.fw = Math.min(...vf.map(f => _debil(f, S(t)).fw)); K.l = u.lc || multiplo(Math.max(K.b, fmax(K.b) / (2 * K.gs * K.fw / Math.sqrt(3)) + 2 * K.gs), 10); K.bw = K.b;
  } else {
    const cab = d => torAla(vs, d), L = Object.keys(TOR_VIG).map(Number).filter(d => d <= Math.max(16, Math.min(D.d || 24, 24))).map(cab), g = u.dt ? cab(u.dt) : [...L].reverse().find(x => x.ok) || L[0]; K.tor = g; K.w = g.w / 2; K.bw = g.w; K.b = ba;
    if (vs.some(v => v.U)) K.mal = K.mal || 'en las alas de un perfil en U no caben dos filas de tornillos: suelda las chapas de continuidad'; else if (!g.ok) K.mal = K.mal || `las alas de ${ba} mm son estrechas para tornillos M${g.d}: suelda las chapas de continuidad`;
    const F = fmax(K.bw), e1 = multiplo(1.5 * g.d0, 5), p1 = multiplo(3 * g.d0, 5); K.e1 = e1; K.p1 = p1; K.t = u.tc || ESP_UNI.find(t => t >= 0.6 * tf && F <= Math.min(ba * t * S(t).fy / GM0_AC, 0.9 * (ba - 2 * g.d0) * t * S(t).fu / GM2_AC)) || 40; K.bp = K.fo > g.d / 3 ? Math.min(1, 9 * g.d / (8 * g.d + 3 * K.fo)) : 1;
    K.Fv = fvVig(g.d, D.cl) * K.bp; K.Fb = nt => Math.min(...[[K.t, S(K.t).fu], ...vs.map((v, i) => [v.p.tf, vf[i].fu])].map(([t, fu]) => aplastaVig(g.d, t, fu, D.cl, e1, nt > 1 ? p1 : Infinity, g.e2, g.w))); K.nt = u.nt || [2, 3, 4, 5, 6, 7, 8, 9, 10].find(n => F <= 2 * n * Math.min(K.Fv, K.Fb(n))) || 10; K.l = 2 * e1 + (K.nt - 1) * p1;
  }
  if (K.m === 'plat') { const f = aceroPl(J.base.sec.grado, q.tw); K.fwj = _debil(S(K.t), f).fw; const F = fmax(K.b); K.aj = u.ac || Math.max(3, Math.min(_mm5(F / (Math.SQRT2 * K.b * K.fwj)), Math.floor(1.4 * K.t) / 2)); const sitio = Math.min(...vs.map((v, i) => D.Lg - cara[i] - Math.abs(v.tan) * (K.x0 + K.l))) - K.t - K.fo - (K.tor ? 1.1 * K.tor.d + 5 : 5); if (sitio < 0) K.mal = K.mal || `entre el ala ${donde} de la viga y la de ${J.nombre} no hay sitio para la chapa de continuidad: faltan ${_fx(-sitio, 0)} mm`; }
  return K;
}

/* ---------- Resistencia ---------- */
/* Fuerza en el tornillo más cargado de un grupo centrado: v vertical, h horizontal */
function grupoVig(D, V0, N, M) { const n = D.nf * D.nc, xs = (D.nc - 1) * D.p2 / 2, ts = (D.nf - 1) * D.p1 / 2; let I = 0; for (let i = 0; i < D.nf; i++) for (let j = 0; j < D.nc; j++) I += (i * D.p1 - ts) ** 2 + (j * D.p2 - xs) ** 2; return { v: Math.abs(V0) / n + Math.abs(M) * xs / I, h: Math.abs(N) / n + Math.abs(M) * ts / I }; }
/* Cortante de una chapa taladrada, de alto h: sección bruta, neta y desgarro de bloque */
function corteVig(D, h, t, fy, fu, e2) { const r3 = Math.sqrt(3), l = [['la sección bruta', h * t * fy / (1.27 * r3 * GM0_AC)], ['la sección neta', t * (h - D.nf * D.d0) * fu / (r3 * GM2_AC)], ['el desgarro de bloque', 0.5 * fu * t * (e2 + (D.nc - 1) * D.p2 - (D.nc - 0.5) * D.d0) / GM2_AC + fy * t * (h - D.e1 - (D.nf - 0.5) * D.d0) / (r3 * GM0_AC)]]; return l.reduce((a, b) => b[1] < a[1] ? b : a); }
/* Alma de la jácena empujada o doblada fuera de su plano en un alto l y un ancho t, por analogía con la cara de un tubo */
function almaVig(q, fy, l, t) { const b0 = q.h - 2 * q.tf - 2 * q.r, et = l / b0, be = Math.min(0.85, t / b0), k = fy * q.tw * q.tw / GM5_AC; return { NR: k * (2 * et + 4 * Math.sqrt(1 - be)), MR: k * l * (1 / (2 * et) + 2 / Math.sqrt(1 - be) + et / (1 - be)) }; }
function evaluarVig(J, D, Fz) {
  const { pon, fin, avisos } = _listaCel(['duc', 'gma', 'est']), q = J.q, jac = aceroPl(J.base.sec.grado, q.tw), r3 = Math.sqrt(3), nj = J.nombre, sold = D.ti === 'sol', ang = D.ti === 'ang', E8 = 'EN 1993-1-8 ', E1 = 'EN 1993-1-1 ', kNm = _ekNm;
  pon('hue', 'Montaje', 'Medidas y sitio', 'geometría', D.mal.length ? 9.99 : 0, () => D.mal.length ? D.mal.join('; ') : sold ? 'la vigueta entra hasta el alma y el cordón cabe' : 'la vigueta entra, y los tornillos caben con sus distancias mínimas', '', 'hue');
  J.v.forEach((v, i) => { const w = D.v[i], p = v.p, fy = v.d.fy, sl = Math.max(w.dt, w.db); // estabilidad del alma entallada
    if (w.gm !== undefined) pon('gma', 'Soldaduras', 'Garganta máxima', 'CTE DB SE-A 8.6.2', w.a <= 3 ? 0 : w.a / w.gm, () => `${_fx(w.a, 1)} mm ≤ 0,7·t = ${_fx(w.gm, 1)} mm, o la mínima de 3 mm (${v.nombre})`, '', 'sol' + i); if (w.plena && w.a < w.plena - 0.05) avisos.add(`El cordón de ${v.nombre} resiste menos que ${sold ? 'su alma' : 'la chapa'}: para que la unión pueda girar sin romperse convienen ${_fx(w.plena, 1)} mm de garganta.`);
    if (w.s && !(w.dt && w.db)) { const x = p.h / p.tw, li = 54.3 * Math.sqrt(275 / fy), lm = x <= li ? p.h : 160000 * (275 / fy) ** 1.5 * p.h / x ** 3; pon('est', 'Vigueta', 'Entalla corta, para que el alma no abolle', 'SCI P358', Math.max((D.gh + w.ln) / lm, sl / (p.h / 2)), () => `largo ${_fx(D.gh + w.ln, 0)} ≤ ${_fx(lm, 0)} mm y fondo ${_fx(sl, 0)} ≤ ${_fx(p.h / 2, 0)} mm (${v.nombre})`, '', 'v' + i); }
    if (!sold) { const t = Math.min(D.t, p.tw), k = v.b.sec.grado === 'S355' || v.b.sec.grado === 'S450' ? 0.42 : 0.5; pon('duc', 'Tornillos', 'Chapa fina para que la unión pueda girar', 'SCI P358', t / (k * D.d), () => `t = ${_fx(t, 1)} ≤ ${_fx(k, 2)}·d = ${_fx(k * D.d, 1)} mm`, '', 'tor' + i); if (D.hp < 0.6 * p.h - 5) avisos.add(`La unión coge menos de 0,6 veces el canto de ${v.nombre} (${_fx(D.hp, 0)} de ${_fx(0.6 * p.h, 0)} mm): sujeta poco su giro mientras no haya forjado o cubierta.`); }
  });
  if (J.v.some(v => v.solo)) avisos.add(`${J.v.filter(v => v.solo).map(v => v.nombre).join(' y ')} llega empotrada y no hay otra enfrente que equilibre su momento: lo lleva la unión del alma y tuerce ${nj}. Lo normal es articular ese extremo.`); if (J.fin) avisos.add(`${nj} acaba en este nudo: déjala volar más allá de la unión lo que mide su chapa o su cordón.`);
  for (const z of Fz) {
    const c = z.nombre; let suma = 0, hL = 1e9, tn = 0, Nn = 0, Mn = 0;
    J.v.forEach((v, i) => {
      const f = z.v[i], w = D.v[i], p = v.p, a = aceroPl(v.b.sec.grado, p.tw), V0 = Math.abs(f.V), N = J.con ? 0 : f.N, H = J.con ? 0 : Math.abs(f.H), M = J.con ? 0 : Math.abs(f.M), Mz = J.con ? 0 : Math.abs(f.Mz), n = v.nombre, f0 = a.fy / GM0_AC, Av = w.s ? w.s.Av : v.d.Avz, VR = Av * f0 / r3; suma += f.V; hL = Math.min(hL, w.L); Nn += N * v.s; Mn += f.M * (J.con ? 0 : v.s);
      pon('vv', 'Vigueta', w.s ? 'Alma entallada a cortante' : 'Alma a cortante', E1 + '6.2.6', V0 / VR, () => `${_ekN(V0)} ≤ ${_ekN(VR)} (${n})`, c, 'v' + i);
      if (w.s && !J.con) { const x = D.gh + w.ln, Me = V0 * x + M, ro = V0 > 0.5 * VR ? Math.max(0.01, 1 - (2 * V0 / VR - 1) ** 2) : 1; let WR = w.s.W * f0; if (w.dt && w.db) WR = Math.min(WR, vuelcoChapa(w.s.h, p.tw, x, a.fy)); pon('vm', 'Vigueta', 'Flexión donde acaba la entalla', E1 + '6.2.5 y 6.2.8', Me / (WR * ro) + Math.abs(N) / (w.s.A * f0), () => `${kNm(Me)} a ${_fx(x, 0)} mm del alma de ${nj} ≤ ${kNm(WR * ro)}${Math.abs(N) > 1 ? `, con N = ${_ekN(N)}` : ''} (${n})`, c, 'v' + i); }
      if (sold) {
        const L = w.L, nn = (Math.abs(N) + H) / (2 * L) + 3 * M / (L * L) + Mz / (p.tw * L), s = V0 / (2 * L), g = Math.sqrt(2 * nn * nn + 3 * s * s) / w.fw; pon('sw', 'Soldaduras', `Alma de la vigueta a la de ${nj}`, E8 + '4.5.3', g / w.a, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(w.a, 1)}, en dos cordones de ${_fx(L, 0)} mm (${n})`, c, 'sol' + i); tn = Math.max(tn, p.tw);
      } else {
        const e = z => N * (v.te + v.tan * z - w.tc), Mb = V0 * D.z + M + Math.abs(e(D.z)), G = grupoVig(D, V0, N, Mb), pn = ang ? 2 : 1, Fv = pn * fvVig(D.d, D.cl), Fr = Math.hypot(G.v, G.h), tx = `V = ${_ekN(V0)} a ${_fx(D.z, 0)} mm del alma de ${nj}`;
        pon('tv', 'Tornillos', `Tornillos de la vigueta a cortante${ang ? ' doble' : ''}`, E8 + 'tabla 3.4', Fr / Fv, () => `${_ekN(Fr)} en el peor ≤ ${_ekN(Fv)}; ${tx} (${n})`, c, 'tor' + i);
        const p2 = D.nc > 1 ? D.p2 : Infinity, ev = Math.min(w.eA, w.eB), bear = (t, fu, eV, eH) => Math.hypot(G.v / aplastaVig(D.d, t, fu, D.cl, eV, D.p1, eH, p2), G.h / aplastaVig(D.d, t, fu, D.cl, eH, p2, eV, D.p1)), bw = bear(p.tw, a.fu, ev, D.e2b), bp = bear(pn * D.t, D.S.fu, D.e1, D.e2);
        pon('tb', 'Tornillos', 'Aplastamiento en el alma de la vigueta', E8 + 'tabla 3.4', bw, () => `${_ekN(G.v)} en vertical y ${_ekN(G.h)} en horizontal, contra ${_fx(p.tw, 1)} mm de alma (${n})`, c, 'tor' + i); pon('tp', 'Tornillos', `Aplastamiento en ${ang ? 'los angulares' : 'la chapa'}`, E8 + 'tabla 3.4', bp, () => `${_ekN(G.v)} en vertical y ${_ekN(G.h)} en horizontal, contra ${pn > 1 ? '2 × ' : ''}${_fx(D.t, 1)} mm (${n})`, c, 'cha' + i);
        const Vw = Math.min(VR, (Av - D.nf * D.d0 * p.tw) * a.fu / (r3 * GM2_AC)), eb = Math.min(w.eA, w.eB), Vb = Number.isFinite(eb) ? 0.5 * a.fu * p.tw * (D.e2b + (D.nc - 1) * D.p2 - (D.nc - 0.5) * D.d0) / GM2_AC + a.fy * p.tw * (eb + (D.nf - 1) * D.p1 - (D.nf - 0.5) * D.d0) / (r3 * GM0_AC) : Infinity, Vm = Math.max(1, Math.min(Vw, Vb));
        pon('vd', 'Vigueta', w.s ? 'Desgarro del alma por los tornillos' : 'Alma taladrada a cortante', E8 + '3.10.2', V0 / Vm + Math.max(0, N) / (0.9 * (D.hp - D.nf * D.d0) * p.tw * a.fu / GM2_AC), () => `${_ekN(V0)} ≤ ${_ekN(Vm)}, por ${Vb < Vw ? 'el desgarro de bloque' : 'la sección neta'} (${n})`, c, 'v' + i);
        const nm = ang ? 'Angulares' : 'Chapa', V1 = V0 / pn, N1 = N / pn, [por, VP] = corteVig(D, D.hp, D.t, D.S.fy, D.S.fu, D.e2); pon('pv', 'Chapa', `${nm} a cortante`, E8 + '3.10.2 y CECM', V1 / Math.max(1, VP), () => `${_ekN(V1)}${pn > 1 ? ' cada uno' : ''} ≤ ${_ekN(VP)}, por ${por} (${n})`, c, 'cha' + i);
        const MR = vuelcoChapa(D.hp, D.t, D.z, D.S.fy), M1 = V1 * D.z + M / pn, NR = Math.min(D.hp * D.t * D.S.fy / GM0_AC, 0.9 * (D.hp - D.nf * D.d0) * D.t * D.S.fu / GM2_AC); pon('pm', 'Chapa', `${nm} a flexión y axil`, E1 + '6.2.5 y 6.3.2', M1 / MR + Math.abs(N1) / NR, () => `${kNm(M1)} de ${kNm(MR)}${Math.abs(N) > 1 ? ` y ${_ekN(Math.abs(N1))} de ${_ekN(NR)}` : ''}${pn > 1 ? ' en cada uno' : ''} (${n})`, c, 'cha' + i);
        if (!ang) {
          const L = D.hp - 2 * w.a, nn = (Math.abs(N) + H) / (2 * L) + 3 * (Mb) / (L * L) + (Mz + H * D.z) / (D.t * L), s = V0 / (2 * L), g = Math.sqrt(2 * nn * nn + 3 * s * s) / w.fw; pon('sw', 'Soldaduras', `Chapa al alma de ${nj}`, E8 + '4.5.3', g / w.a, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(w.a, 1)}, en dos cordones de ${_fx(D.hp, 0)} mm (${n})`, c, 'sol' + i); tn = Math.max(tn, D.t);
          if (H > 1 || Mz > 1) { const Ml = H * D.z + Mz, R = D.hp * D.t * D.t / 4 * D.S.fy / GM0_AC; pon('la', 'Chapa', 'Chapa doblada por la fuerza de lado', E1 + '6.2.5', Ml / R, () => `${kNm(Ml)} ≤ ${kNm(R)} (${n})`, c, 'cha' + i); }
        } else {
          // tornillos al alma de la jácena: cortante de cada lado y, si hay tracción, con el efecto palanca del ala del angular (casquillo en T)
          const o = J.v[1 - i], fo = o ? z.v[1 - i] : null, k = 2 * D.nf, F1 = V0 / k, I2 = 2 * Array.from({ length: D.nf }, (_, j) => (j * D.p1 - (D.nf - 1) * D.p1 / 2) ** 2).reduce((x, y) => x + y, 0), Ft = Math.max(0, N) / k + M * (D.nf - 1) * D.p1 / 2 / I2, FtR = 0.9 * CLASE_VIG[D.cl].fub * TOR_VIG[D.d] / GM2_AC, m1 = D.g - D.t - 0.8 * PERFILES.L[D.an].r, nn = Math.min(D.e2, 1.25 * m1), Mpl = 0.25 * Math.min(D.p1, 2 * m1 + 0.625 * D.e2 * 2) * D.t ** 2 * D.S.fy / GM0_AC, FT = Math.min(FtR, 2 * Mpl / m1, (Mpl + nn * FtR) / (m1 + nn)), Fj = fvVig(D.d, D.cl), e1 = F1 / Fj + Ft / (1.4 * FT), e2 = Ft / FT;
          pon('jt', 'Tornillos', `Tornillos al alma de ${nj}`, E8 + 'tabla 3.4', Math.max(e1, e2), () => `${_ekN(F1)} de cortante en cada uno ≤ ${_ekN(Fj)}${Ft > 1 ? ` y ${_ekN(Ft)} de tracción ≤ ${_ekN(FT)}, con el angular doblándose` : ''} (${n})`, c, 'tor' + i); const Fs = Math.abs(f.V + (fo ? fo.V : 0)) / k, Rj = aplastaVig(D.d, q.tw, jac.fu, D.cl, Infinity, D.p1, Infinity, D.W), Ra = aplastaVig(D.d, D.t, D.S.fu, D.cl, D.e1, D.p1, D.e2, Infinity);
          pon('jb', 'Jácena', `Aplastamiento del alma de ${nj}`, E8 + 'tabla 3.4', Math.max(Fs, F1) / Rj, () => `${_ekN(Math.max(Fs, F1))} por tornillo${fo ? ', con lo que traen las dos viguetas,' : ''} ≤ ${_ekN(Rj)}`, c, 'jac'); pon('ja', 'Tornillos', `Aplastamiento del angular contra ${nj}`, E8 + 'tabla 3.4', F1 / Ra, () => `${_ekN(F1)} por tornillo ≤ ${_ekN(Ra)} (${n})`, c, 'cha' + i); tn = Math.max(tn, D.W);
        }
      }
      if (sold && w.s && (H > 1 || Mz > 1)) { const Ml = H * w.ln + Mz, R = w.L * p.tw * p.tw / 4 * f0; pon('la', 'Vigueta', 'Alma doblada por la fuerza de lado', E1 + '6.2.5', Ml / R, () => `${kNm(Ml)} ≤ ${kNm(R)} (${n})`, c, 'v' + i); }
    });
    const hn = ang ? hL - D.nf * D.d0 : hL, Rl = 2 * q.tw * Math.min(hL * jac.fy / GM0_AC, ang ? hn * jac.fu / GM2_AC : 1e12) / r3, Vs = Math.max(Math.abs(suma), ...z.v.map(f => Math.abs(f.V))); pon('jv', 'Jácena', `Alma de ${nj} a cortante junto a la unión`, E1 + '6.2.6', Vs / Rl, () => `${_ekN(Vs)}${J.v.length > 1 ? ' de las dos viguetas' : ''} ≤ ${_ekN(Rl)}, en ${_fx(hL, 0)} mm de alma`, c, 'jac');
    if (Math.abs(Nn) > 1 || Math.abs(Mn) > 1) { const R = almaVig(q, jac.fy, hL, tn); pon('jn', 'Jácena', `Alma de ${nj} doblada fuera de su plano`, E8 + 'tabla 7.13, por analogía', Math.abs(Nn) / R.NR + Math.abs(Mn) / R.MR, () => `${_ekN(Math.abs(Nn))} de ${_ekN(R.NR)}${Math.abs(Mn) > 1 ? ` y ${kNm(Math.abs(Mn))} de ${kNm(R.MR)}` : ''}, sin equilibrar por el otro lado`, c, 'jac'); }
    for (const K of D.k) if (K) contiEval(J, D, K, z, pon);
  }
  return fin();
}
/* Comprobaciones de la continuidad en un ala */
function contiEval(J, D, K, z, pon) {
  const a = K.a, G = 'Continuidad', c = z.nombre, zo = 'c' + a, A = a ? 'de abajo' : 'de arriba', S = aceroPl(D.pl, K.t), r3 = Math.sqrt(3), F = J.v.map((v, i) => alaViga(v, z.v[i], a)), Fe = J.v.map((v, i) => eqViga(v, z.v[i], a, K.bw || K.b)), m = Math.max(...Fe), i = Fe.indexOf(m), v = J.v[i], n = v.nombre, dF = Math.abs(F[0] - F[1]), E8 = 'EN 1993-1-8 ', id = t => t + a, tr = F[i] > 0 ? 'tracción' : 'compresión', q = J.q; if (m < 1) return;
  const fa = v.d.fy / GM0_AC, NRa = K.tor && F[i] > 0 ? Math.min(v.p.b * v.p.tf * fa, 0.9 * (v.p.b - 2 * K.tor.d0) * v.p.tf * v.d.fu / GM2_AC) : v.p.b * v.p.tf * fa; pon(id('cf'), G, `Ala ${A} de la vigueta`, 'EN 1993-1-1 6.2.3', m / NRa, () => `${_ekN(m)} ≤ ${_ekN(NRa)}, a ${tr} (${n})`, c, zo);
  if (K.m === 'dir') { const g = Math.SQRT2 * m / (K.lf * K.fw); pon(id('cs'), G, `Ala ${A} soldada al alma de ${J.nombre}`, E8 + '4.5.3', g / K.ga, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(K.ga, 1)}: ${_ekN(m)} en ${_fx(K.lf, 0)} mm de cordón (${n})`, c, zo); }
  else {
    const NR = Math.min(K.b * K.t * S.fy / GM0_AC, K.tor && F[i] > 0 ? 0.9 * (K.b - 2 * K.tor.d0) * K.t * S.fu / GM2_AC : 1e12); pon(id('ct'), G, `Chapa ${A}`, 'EN 1993-1-1 6.2.3', m / NR, () => `${_ekN(m)} ≤ ${_ekN(NR)}, a ${tr}, con ${_fx(K.b, 0)} × ${_fx(K.t, 0)} mm`, c, zo);
    if (K.tor) { const fb = K.Fb(K.nt), R = 2 * K.nt * Math.min(K.Fv, fb); pon(id('cb'), G, `Tornillos de la chapa ${A}`, E8 + 'tabla 3.4', m / R, () => `${_ekN(m / 2 / K.nt)} en cada uno ≤ ${_ekN(Math.min(K.Fv, fb))}, por ${fb < K.Fv ? 'aplastamiento' : 'cortante'}${K.bp < 1 ? ' (reducido por el forro)' : ''}; ${2 * K.nt} M${K.tor.d} (${n})`, c, zo); }
    else { const R = 2 * Math.max(1, K.l - 2 * K.gs) * K.gs * K.fw / r3; pon(id('cs'), G, `Chapa ${A} soldada a la vigueta`, E8 + '4.5.3.3', m / R, () => `${_ekN(m)} ≤ ${_ekN(R)}, con dos cordones de ${_fx(K.l, 0)} mm y garganta de ${_fx(K.gs, 1)} mm (${n})`, c, zo); }
    if (K.m === 'plat') { const g = m / (Math.SQRT2 * K.b * K.fwj); pon(id('cw'), G, `Chapa ${A} al alma de ${J.nombre}`, E8 + '4.5.3', g / K.aj, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(K.aj, 1)}, en dos cordones de ${_fx(K.b, 0)} mm`, c, zo); }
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
  const Fz = casosPeores(L), C = candidatasVig(J, u, gen); let mejor = null, n = 0; for (const c of C) { const D = medidasVig(J, c, u, gen, Fz); if (D.mal.length && mejor && mejor.D.mal.length <= D.mal.length && n++ < 1e4) { if (mejor.D.mal.length || C.length > 1) continue; } const e = evaluarVig(J, D, Fz), k = D.mal.length * 100 + e.eta; if (e.cumple) return { c, Fz }; if (!mejor || k < mejor.k - 1e-9) mejor = { k, c, D }; } return { c: mejor.c, Fz };
}
/* Todas las uniones entre vigas. Sin R, solo sus medidas */
function comprobarViguetas(m, R) {
  const g = m._memo && m._memo.get('vig'); if (g && g.R === R) return g.v; const { lista, por } = nudosViga(m), gen = validarUni(m.uni), G = new Map(); for (const J of lista) { const u = m.nudo(J.id).vig || {}, k = firmaVig(J) + JSON.stringify(u); if (!G.has(k)) G.set(k, { u, L: [] }); G.get(k).L.push({ J, Fz: R ? esfuerzosViga(J, R) : [] }); }
  const out = []; for (const { u, L } of G.values()) {
    const orden = L.map(({ J, Fz }) => ({ J, Fz, v: J.v[0].b ? J.v.map(firmaViga2) : [] })), ref = orden[0].v, F = orden.flatMap(q => q.v[0] === ref[0] ? q.Fz : q.Fz.map(z => ({ ...z, v: [...z.v].reverse() }))), { c, Fz } = elegirVig(L[0].J, F, u, gen); // los nudos en espejo se miran al revés
    for (const q of orden) { const D = medidasVig(q.J, c, u, gen, q.v[0] === ref[0] ? Fz : Fz.map(z => ({ ...z, v: [...z.v].reverse() }))), e = evaluarVig(q.J, D, q.Fz); out.push({ id: q.J.id, J: q.J, D, ...e, sin: !R, V: Math.max(0, ...q.Fz.flatMap(z => z.v.map(f => Math.abs(f.V)))), M: Math.max(0, ...q.Fz.flatMap(z => z.v.map(f => Math.abs(f.M)))) }); }
  }
  out.sort((a, b) => a.id - b.id); const v = { lista: out, por, de: new Map(out.map(r => [r.id, r])), R }; if (m._memo) m._memo.set('vig', { R, v }); return v;
}

/* ---------- Piezas en el espacio ---------- */
/* Punto junto a una viga: x desde la cara del alma de la jácena, t hacia arriba e y a lo largo de ella */
const enVig = (J, v, x, t, y) => V.add(J.O, V.mul(V.add(V.add(V.mul(J.n, v.s * (J.q.tw / 2 + x)), V.mul(J.up, t)), V.mul(J.yc, y + v.sesgo / v.co * x)), 1e-3)), caraChapa = v => v.ala ? -v.ala : -1; // la chapa va por el lado sin alas de una U y, en un perfil en I, por el que se ve en el alzado
/* Cara exterior del ala a = 0 arriba, 1 abajo, a la distancia x */
const alaEn = (v, a, x) => (a ? v.inf : v.sup) + v.tan * x;
/* Extremo de una vigueta, para mallaBarra: es una sola pieza hasta el plano que pasa por q, y a partir del que pasa por p le falta la entalla */
function extremoVig(J, D, i) {
  const v = J.v[i], w = D.v[i], x1 = D.gh + w.ln, en = x => V.add(J.O, V.mul(J.n, v.s * (J.q.tw / 2 + x) * 1e-3)), F = t => enVig(J, v, x1, t + v.tan * x1, v.y), quita = w.ln ? [...(w.dt ? [{ p: F(v.sup - w.dt), d: J.up }] : []), ...(w.db ? [{ p: F(v.inf + w.db), d: V.mul(J.up, -1) }] : [])] : [];
  return { p: en(quita.length ? x1 : D.gh), n: J.n, q: en(D.gh), quita };
}
/* Chapas, angulares, forros y tornillos: prismas {tipo, B, h, zonas} */
function solidosVig(r) {
  const { J, D } = r, S = [], k = 1e-3, pr = (tipo, B, h, zonas) => S.push({ tipo, B, h, zonas }), hex = (c, u, w, R) => Array.from({ length: 6 }, (_, i) => V.add(c, V.add(V.mul(u, R * k * Math.cos(i * Math.PI / 3)), V.mul(w, R * k * Math.sin(i * Math.PI / 3)))));
  const perno = (c, eje, a, b, d, u, w, zonas) => { for (const [o, l] of [[a, -0.65 * d], [b, 0.8 * d]]) if (o !== null) pr('tornillo', hex(V.add(c, V.mul(eje, o * k)), u, w, 0.92 * d), V.mul(eje, l * k), zonas); }; // cabeza en a y tuerca en b
  J.v.forEach((v, i) => {
    const w = D.v[i], tw = v.p.tw / 2, rect = (x0, x1, y) => [[x0, w.tc - D.hp / 2], [x1, w.tc - D.hp / 2], [x1, w.tc + D.hp / 2], [x0, w.tc + D.hp / 2]].map(([x, t]) => enVig(J, v, x, t, y)), ex = V.norm(V.add(V.mul(J.n, v.s), V.mul(J.yc, v.sesgo / v.co))); if (D.ti === 'sol') return; const z = ['cha' + i], filas = Array.from({ length: D.nf }, (_, f) => w.tc + (f - (D.nf - 1) / 2) * D.p1);
    if (D.ti === 'cha') { const g = caraChapa(v); pr('chapa', rect(0, D.bp, v.y + g * tw), V.mul(J.yc, g * D.t * k), z); for (const t of filas) for (let c = 0; c < D.nc; c++) perno(enVig(J, v, D.z1 + c * D.p2, t, v.y), V.mul(J.yc, g), -tw, tw + D.t, D.d, ex, J.up, ['tor' + i]); return; }
    for (const g of [1, -1]) { pr('angular', rect(0, D.la, v.y + g * tw), V.mul(J.yc, g * D.t * k), z); pr('angular', rect(0, D.t, v.y + g * (tw + D.t)), V.mul(J.yc, g * (D.la - D.t) * k), z); for (const t of filas) perno(enVig(J, v, 0, t, v.y + g * D.W / 2), V.mul(J.n, -v.s), -D.t, J.v.length > 1 ? null : J.q.tw, D.d, J.yc, J.up, ['tor' + i]); }
    for (const t of filas) perno(enVig(J, v, D.z1, t, v.y), J.yc, -tw - D.t, tw + D.t, D.d, ex, J.up, ['tor' + i]);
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
    const w = D.v[i], tw = v.p.tw / 2, sal = V.mul(J.n, v.s), Y = g => V.mul(J.yc, g), ve = (tipo, y, g, t0, t1) => pon(tipo, enVig(J, v, 0, t0, y), enVig(J, v, 0, t1, y), sal, Y(g), w.a); if (D.ti === 'sol') for (const g of [1, -1]) ve('alma', v.y + g * tw, g, w.tB, w.tB + w.L);
    if (D.ti === 'cha') { const g = caraChapa(v); ve('chapa', v.y + g * tw, -g, w.tc - D.hp / 2, w.tc + D.hp / 2); ve('chapa', v.y + g * (tw + D.t), g, w.tc - D.hp / 2, w.tc + D.hp / 2); }
    for (const K of D.k) if (K) {
      const sg = K.a ? -1 : 1, fu = K.a ? ab : J.up, de = K.a ? J.up : ab, t0 = alaEn(v, K.a, 0);
      if (K.m === 'dir') { pon('ala', enVig(J, v, 0, t0, v.y0), enVig(J, v, 0, t0, v.y1), sal, fu, K.ga); for (const [a, b] of [[v.y0, v.y - tw - v.p.r], [v.y + tw + v.p.r, v.y1]]) if (b - a > 3) pon('ala', enVig(J, v, 0, t0 - sg * v.tf, a), enVig(J, v, 0, t0 - sg * v.tf, b), sal, de, K.ga); continue; }
      if (K.gs) { const an = K.a ? K.b0 : K.b, d = K.fo; for (const g of [1, -1]) { const q = x => enVig(J, v, x, alaEn(v, K.a, x) + sg * d, v.y + g * an / 2); pon('continuidad', q(K.x0), q(K.x0 + K.l), J.up, Y(g), K.gs); } }
      if (K.m === 'plat') for (const [d, u] of [[0, de], [K.t, fu]]) pon('continuidad', enVig(J, v, 0, t0 + sg * d, v.y - K.b / 2), enVig(J, v, 0, t0 + sg * d, v.y + K.b / 2), sal, u, K.aj);
    }
  }); return L;
}
const COL_VIG = { chapa: [0.80, 0.56, 0.26], angular: [0.80, 0.56, 0.26], tornillo: [0.30, 0.36, 0.42] }, colorVig = (r, q) => { const e = r.sin ? 0 : Math.max(0, ...q.zonas.map(z => r.zonas[z] || 0)); return e > 1.0001 ? [0.90, 0.42, 0.37] : e > 0.9 ? [0.95, 0.74, 0.30] : COL_VIG[q.tipo]; };
