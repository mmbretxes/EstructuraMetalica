/* Cumbreras, quiebros y empalmes: dos vigas en I o en H del mismo perfil, una a continuación de otra, con o sin cartela (EN 1993-1-8 6.2.7; SCI P398, 4.4 y 4.6).
   Soldadas, a una chapa intermedia o a tope entre sí, o atornilladas con dos chapas de testa (testa.js), que es el lado de la viga de la unión viga-pilar por partida doble.
   Van en la misma lista que las uniones viga-pilar (nudosUnion), como una unión sin pilar: J.emp dice de qué tipo es, y J.vigas son las dos vigas.
   Ejes del nudo: x normal al plano de corte, que es la bisectriz de las dos vigas; t hacia arriba en ese plano; origen en el nudo. Unidades: N, mm y MPa.
   n.emp = 'p<pz>': el usuario empalma ahí esa viga, que es de una sola pieza (con 1, la que pase por el nudo). Los demás datos, en n.uni, como en uniones.js */
'use strict';
const TIPO_EMP = { rec: 'Empalme', cum: 'Cumbrera', lim: 'Limahoya', qui: 'Quiebro' }, TIPOS_EMP = { sol: 'Soldada', tes: 'Atornillada con chapas de testa' };
const TAN_EMP = Math.tan(Math.PI / 6) + 1e-6; // hasta 30° entre la viga y la normal al corte: con más, los cordones en ángulo se salen de los 60° a 120° de EN 1993-1-8 4.3.2.1(1)

/* ---------- Geometría ---------- */
const empalmaA = (n, pz) => n.emp === 1 || n.emp === 'p' + pz;
/* Las dos barras que siguen una a otra en un nudo: las que se cortan por la bisectriz o, si van alineadas, las de distinta pieza o las que ha empalmado el usuario */
function parejaEmpalme(m, n, l, info) {
  if (info && info.inglete) return [m.barra(info.pasa[0]), m.barra(info.inglete)]; const O = m.pos(n.id), dir = b => V.norm(V.sub(m.pos(b.i === n.id ? b.j : b.i), O)), libre = (info ? info.pasa.map(i => m.barra(i)) /* si hay más barras, solo sigue la que pasa */ : l).filter(b => !corteDe(m, b, b.i === n.id ? 0 : 1));
  for (const [k, a] of libre.entries()) for (const b of libre.slice(k + 1)) if (V.dot(dir(a), dir(b)) < -0.9995 && (a.pz !== b.pz || empalmaA(n, a.pz))) return [a, b]; return null;
}
/* Las dos barras que une el empalme que ha marcado el usuario en un nudo, o null si ahí no hay ninguna que lo tenga. Aunque ahora pase otra barra por el nudo, el empalme sigue siendo de la suya */
function barrasEmpalme(m, n) {
  if (!n.emp) return null; const plana = b => Math.abs(m.pos(b.i)[2] - m.pos(b.j)[2]) <= 0.8 * m.largo(b), l = m.barras.filter(b => (b.i === n.id || b.j === n.id) && !esTirante(b.sec) && plana(b)), p = parejaEmpalme(m, n, l, encuentros(m).nudos.get(n.id)), par = p && p.every(plana) ? p : null;
  const a = l.find(b => empalmaA(n, b.pz) && l.some(q => q !== b && q.pz === b.pz)), suya = a ? [a, l.find(q => q !== a && q.pz === a.pz)] : null; return n.emp === 1 ? par || suya : suya || par;
}
/* Perfiles en I o en H de una sola pieza: los que se pueden empalmar */
const esI = b => b.sec.mat === 'acero' && FAM_I.includes(b.sec.tipo) && !b.sec.doble;
/* Nudos que se comprueban con los de cercha. Donde la cercha no se comprueba, sus cordones en I se tratan como cualquier otra viga */
const nudosCercha = m => new Set(candidatosCelosia(m).lista.filter(J => !J.lat).map(J => J.id));
/* Las dos partes de una viga de una sola pieza que pasa por un nudo y se puede empalmar ahí, o null */
function piezaEmpalmable(m, id) {
  const info = encuentros(m).nudos.get(id), O = m.pos(id); if ((info && info.modo === 'ejes') || nudosCercha(m).has(id)) return null;
  for (const a of m.barras) if ((a.i === id || a.j === id) && esI(a)) { const b = m.barras.find(q => q.id > a.id && q.pz === a.pz && (q.i === id || q.j === id)); if (b && [a, b].every(q => !corteDe(m, q, q.i === id ? 0 : 1) && (!info || info.pasa.includes(q.id))) && Math.abs(V.norm(V.sub(m.pos(a.i === id ? a.j : a.i), O))[2]) <= 0.8 && Math.abs(ejesLocales(m.pos(a.i), m.pos(a.j), a.giro).y[2]) <= 0.7) return [a, b]; }
  return null;
}
/* {lista: [J], otras: [{n, b, por}]}: las que se calculan y las que no, con el motivo */
function nudosEmpalme(m) {
  const EN = encuentros(m), cel = nudosCercha(m), celO = new Set([...candidatosCelosia(m).otras.map(o => o.n), ...candidatosCelosia(m).lista.filter(J => J.lat).map(J => J.id)]), S = nudosSosten(m), en = new Map(), lista = [], otras = []; for (const b of m.barras) if (!esTirante(b.sec) && m.largo(b) > TOL) for (const n of [b.i, b.j]) { if (!en.has(n)) en.set(n, []); en.get(n).push(b); }
  for (const n of m.nudos) {
    const l = en.get(n.id) || [], info = EN.nudos.get(n.id); if (l.length < 2) continue; if (info && info.modo === 'ejes') {
      const v = l.filter(b => b.sec.mat === 'acero').map(b => ({ b, d: V.norm(V.sub(m.pos(b.i === n.id ? b.j : b.i), m.pos(n.id))) })); if (v.some(q => Math.abs(q.d[2]) > 0.8)) continue; // con pilar, ya lo dice nudosUnion
      const p = v.find((q, i) => v.some((r, j) => j > i && V.dot(q.d, r.d) < -0.5 && JSON.stringify(q.b.sec) === JSON.stringify(r.b.sec) && (q.b.pz !== r.b.pz || empalmaA(n, q.b.pz)))); if (p) otras.push({ n: n.id, b: p.b.id, por: 'llega a un nudo puesto sin recortar, y así no se comprueba' }); continue;
    }
    const par = parejaEmpalme(m, n, l, info); if (cel.has(n.id) || celO.has(n.id)) { // en un nudo de cercha
      const una = n.emp && l.find(b => empalmaA(n, b.pz) && l.some(q => q !== b && q.pz === b.pz)), rig = par && par.every(b => esI(b) && !(b.i === n.id ? b.ri : b.rj)), ingl = info && info.inglete; if (cel.has(n.id)) { if (una) otras.push({ n: n.id, b: una.id, por: 'tiene un empalme en un nudo de cercha, y ahí no se comprueba' }); else if (rig && !ingl) otras.push({ n: n.id, b: par[0].id, por: 'se empalma con otra en un nudo de cercha, y ahí no se comprueba' }); else if (rig && !par.some(b => { const l = m.pieza(b.id).bs, d = b.i === n.id ? 1 : -1; for (let k = l.findIndex(q => q.id === b.id); l[k]; k += d) { const o = d > 0 ? l[k].j : l[k].i; if (cel.has(o) || celO.has(o)) return !S.has(o); } return false; }) /* si alguna pasa por otro nudo de cercha antes de llegar a su apoyo o a su pilar, son cordones, y su momento es pequeño; si no, son los pares de un pórtico, con tirante y péndola */) otras.push({ n: n.id, b: par[0].id, por: 'se junta con otra en un nudo de cercha, y ahí no se comprueba el momento entre las dos' }); continue; }
      if (!par || !par.every(esI)) { if (una) otras.push({ n: n.id, b: una.id, por: 'tiene un empalme en un nudo de cercha, y ahí no se comprueba' }); continue; }
    }
    if (!par || par.some(b => b.sec.mat !== 'acero')) continue; const h = par.map(b => V.mul(ejesLocales(m.pos(b.i), m.pos(b.j), b.giro).x, b.i === n.id ? 1 : -1)); if (h.some(d => Math.abs(d[2]) > 0.8)) continue; // los pilares, aparte
    let zc = V.norm(V.sub(h[1], h[0])); const k = Math.abs(zc[0]) >= Math.abs(zc[1]) - 1e-9 ? 0 : 1; if (zc[k] < 0) zc = V.mul(zc, -1); const ejes = par.map(b => ejesLocales(m.pos(b.i), m.pos(b.j), b.giro)), yc = ejes[0].y; let up = V.norm(V.cross(yc, zc)); if (up[2] < 0) up = V.mul(up, -1);
    const no = par.some(b => (b.i === n.id ? b.ri : b.rj) === 2) ? 'desliza respecto a la que la continúa, y esa unión todavía no se calcula' : par.some(b => b.i === n.id ? b.ri : b.rj) ? 'se une articulada a la que la continúa' : par.some(b => !FAM_I.includes(b.sec.tipo) || b.sec.doble) ? 'se empalma con otra, pero no es un perfil en I o en H simple' : JSON.stringify(par[0].sec) !== JSON.stringify(par[1].sec) ? 'se empalma con otra de distinto perfil'
      : h.some(d => Math.abs(V.dot(yc, d)) > 0.02) ? 'se junta con otra que cambia de dirección en planta o está girada' : Math.abs(V.dot(yc, ejes[1].y)) < 0.98 ? 'está girada respecto a la que la continúa' : Math.abs(yc[2]) > 0.7 ? 'se empalma tumbada' : ''; if (no) { otras.push({ n: n.id, b: par[0].id, por: no }); continue; }
    const vs = par.map(b => ({ ...datosViga(m, caraViga(m, b, n.id, zc, yc, up, 0)), al: false, cara: 0 })).sort((a, b) => a.s - b.s), mal = Math.abs(vs[0].tan) > TAN_EMP ? 'se junta con otra con demasiado ángulo, más de 30° respecto a la perpendicular al corte' : Math.abs(vs[0].sup - vs[1].sup) > 1 || Math.abs(vs[0].xo - vs[1].xo) > 1 ? 'se junta con otra que va a distinta altura: revisa el enrase de las dos' : ''; if (mal) { otras.push({ n: n.id, b: par[0].id, por: mal }); continue; }
    const st = vs.map(v => sitioCartela(m, v.b, v.lado)), sitio = { ...st.reduce((a, b) => b.tope < a.tope ? b : a), luz: Math.min(...st.map(s => s.luz)) }, L = S.has(n.id) ? Math.min(...vs.map(v => v.L)) : vs.reduce((s, v) => s + v.L, 0), una = vs[0].b.pz === vs[1].b.pz, c = vs.map(v => cartelaDe(v.b, v.lado)).find(Boolean), d = vs[0].d, emp = !info || !info.inglete ? 'rec' : h.every(x => x[2] < -1e-3) ? 'cum' : h.every(x => x[2] > 1e-3) ? 'lim' : 'qui'; // L: de apoyo a apoyo, sumando los dos lados; si el empalme está justo en uno, la menor
    for (const v of vs) { v.L = L; v.cart = c || null; if (una) { const z = m.pieza(v.b.id); v.nombre += ` hacia N${v.lado ? z.i : z.j}`; } if (c) ponerCartela(m, v, c, sitio, true); }
    const nombre = una ? 'B' + m.pieza(vs[0].b.id).id : `${vs[0].nombre} y ${vs[1].nombre}`, llegan = [...new Set(m.barras.filter(b => (b.i === n.id || b.j === n.id) && !par.includes(b)).map(b => m.nombreBarra(b.id)))];
    lista.push({ emp, id: n.id, base: vs[0].b, d: { ...d, q: { ...d.q, h: 0, tf: 0, tw: 0, r: 0 } }, ab: null, ar: null, up, zc, yc, O: m.pos(n.id), fin: () => Infinity, ini: () => -Infinity, cara: () => Infinity, bies: null, tapa: false, cambia: false, otro: null, fr: Math.sign(V.dot(yc, V.cross(zc, up))) || 1, vigas: vs, alma: [], ver: [], llegan, nombre, titulo: `${TIPO_EMP[emp]} de ${nombre}` });
  }
  return { lista, otras };
}

/* ---------- Medidas ---------- */
/* Lo que pide de más un par de cordones, uno a cada cara de un ala, cuando llega inclinada: por su ángulo, cada uno trabaja distinto, y la fuerza del ala es mayor que la normal a la chapa. 1 si es perpendicular */
function oblicuoEmp(tan) { const a = Math.atan(Math.abs(tan)), r = g => Math.sqrt(Math.sin(g) ** 2 + 3 * Math.cos(g) ** 2); return Math.SQRT2 / (Math.cos(a) * (1 / r(Math.PI / 4 - a / 2) + 1 / r(Math.PI / 4 + a / 2))); }
/* me: con chapa intermedia, que hace falta si las alas cambian de dirección; sin ella y sin chapas de testa, todo va a tope con penetración completa */
function medidasEmpalme(J, u, gen) {
  const v = J.vigas[0], p = v.d.q, k = v.ca, ac = gen.ac || J.base.sec.grado, tes = tipoRig(u, gen, J) === 'tes', fijaMe = J.emp !== 'rec' || !!k, me = !tes && (fijaMe || u.cm === 1), esp = min => ESP_UNI.find(t => t >= min - 1e-9) || 40, tf = Math.max(p.tf, k ? k.tf : 0), tan = Math.max(Math.abs(v.tan), k ? Math.abs(k.tani) : 0);
  const tm = me ? u.tm || esp(Math.max(tf, 2 * tan * tf * v.d.fy / aceroPl(ac, tf).fy)) : 0, S = aceroPl(ac, tm || tf), D = { rs: 0, ri: 0, wp: 0, dg: 0, rp: u.rp ?? null, ac, S, eps: Math.sqrt(235 / S.fy), sa: tes || me ? u.sa || '' : 'tope', me, fijaMe, tm, te: null, w: [], tr: 0, wt: 0, dt: 0, ar: 0, ad: 0, bst: 0, cl: 0, bn: 0, bs: 0, hw: 0 };
  D.v = J.vigas.map(x => soldaViga(x, S, u, D.sa, oblicuoEmp)); if (!tes && !me) D.v.forEach(w => { w.aw = 0; });
  if (me) { const s = D.v[0], sale = a => multiplo(_pie(a) + 4, 5), b = Math.max(p.b, k ? k.b : 0); D.pm = { b: multiplo(b + 2 * sale(Math.max(s.af, s.afi)), 10), y1: v.sup + sale(s.af), y0: v.inf - sale(s.afi) }; } return D;
}
/* La chapa intermedia en el espacio: {o, a, b, c}, esquina y tres aristas, en metros */
function chapaMedia({ J, D }) {
  const { b, y0, y1 } = D.pm, x = J.vigas[0].xo, P = (n, t, y) => V.add(J.O, V.add(V.add(V.mul(J.zc, n / 1000), V.mul(J.up, t / 1000)), V.mul(J.yc, y / 1000))), o = P(-D.tm / 2, y0, x - b / 2); return { o, a: V.sub(P(D.tm / 2, y0, x - b / 2), o), b: V.sub(P(-D.tm / 2, y1, x - b / 2), o), c: V.sub(P(-D.tm / 2, y0, x + b / 2), o) };
}

/* ---------- Comprobación ---------- */
/* Mínimo que conviene que resista un empalme atornillado, para dar continuidad: 0,25·Mc,Rd en los dos sentidos y 0,025·Npl,Rd de cortante (EN 1993-1-8 6.2.7.1(13), que SCI P398 aplica también a vigas) */
const minimoEmp = v => { const f0 = v.d.fy / GM0_AC; return [1, -1].map(s => ({ f: { M: s * 0.25 * v.d.Wply * f0, N: 0, V: 0.025 * v.d.A * f0 }, bt: [0, 0] })); };
function evaluarEmpalme(J, D, Fz, gen) {
  const Q = new Map(), zonas = {}, avisos = new Set(), mz = new Set(), pon = apuntaUnion(Q, zonas), E8 = 'EN 1993-1-8 ', LU = ['superior', 'inferior'], tan = (v, a) => Math.abs(a && v.ca ? v.ca.tani : v.tan); if (D.te) for (const P of D.te) { P.act = new Map(); P.mal = new Map(); P.peor = null; }
  const G = J.vigas.map((v, i) => { if (v.ca) comprobarCartela(v, i, D.v[i], D.rp, Fz, pon, 'de la unión'); return { ...alasViga(v, D.v[i], D.sa && !D.me && !D.te), peor: null }; }), v0 = J.vigas[0]; if (v0.ca && v0.ca.corta) avisos.add(`La cartela ${textoCorta(v0.ca)}.`); if (v0.ca && !D.sa && v0.ca.tani > TAN_EMP) avisos.add(`El ala de la cartela llega a ${_fx(Math.atan(v0.ca.tani) * 180 / Math.PI, 1)}° de la perpendicular a la chapa. Con más de 30° no valen los cordones en ángulo (EN 1993-1-8 4.3.2.1): haz la cartela más larga o más baja, o suelda las alas a tope.`);
  for (const c of Fz) {
    const rep = D.te && c.v.map((f, i) => repartoTesta(J, D, i, D.te[i], f, [0, 0])), T = c.v.map((f, i) => rep ? rep[i].T : fuerzasAlas(J.vigas[i], f));
    J.vigas.forEach((v, i) => {
      const g = G[i], f = c.v[i], n = v.nombre, P = D.te && D.te[i]; let sobra = 0; if (!g.peor || Math.abs(f.M) > Math.abs(g.peor.f.M)) g.peor = { c, f }; if (Math.abs(f.Mz) > 0.05 * v.d.Wplz * v.d.fy) mz.add(n);
      [0, 1].forEach(a => {
        const F = T[i][a], N = Math.abs(F), comp = F < 0, zo = (a ? 'inf' : 'sup') + i; if (N < 1) return;
        if (P && comp && rep[i].a === 1 - a && N > 1.0001 * g.Rfb[a]) { const x = P.mal.get(f) || { bt: [0, 0], lim: [1e18, 1e18] }; x.lim[1 - a] = g.Rfb[a]; P.mal.set(f, x); } // con más brazo, menos compresión: puede que otra chapa lo arregle
        if (comp || !P) pon('viga', 'Viga', 'Ala y alma de la viga', E8 + '6.2.6.7', N / g.Rfb[a], () => `${_ekN(N)} ≤ Mc,Rd/z = ${_ekN(g.Rfb[a])} (${n}${v.ca ? ', con su cartela' : ''})`, c.nombre, 'viga-' + zo);
        const enAla = Math.min(P && !comp ? cercaTesta(v, rep[i], a) : N, g.Rf[a]), af = g.wa[a]; if (comp || !P) sobra = Math.max(sobra, N - enAla);
        if (!D.sa) { const L = P ? Math.max(10, g.wl[a] - 2 * Math.max(0, (a && v.ca ? v.ca.b : g.p.b) - P.b)) : g.wl[a]; pon('sola', 'Soldaduras', 'Alas de la viga', E8 + '4.5.3', Math.SQRT2 * g.fs[a] * enAla / (af * L) / g.w.fw, () => `garganta ${_fx(af, 1)} mm: ${_ekN(enAla)} en ${_fx(L, 0)} mm de cordón (ala ${LU[a]} de ${n}${a && v.ca ? ', la de su cartela' : ''})`, c.nombre, 'sol-' + zo); }
        // las alas inclinadas empujan a la chapa hacia arriba o hacia abajo, y ella pasa esa fuerza de un ala a la otra. Con chapa intermedia, la de los dos lados
        const t = tan(v, a), X = P ? N * t : Math.abs(T[0][a] + T[1][a]) * t; if (t > 0.03 && (P || (D.me && !i))) { const b = P ? P.b : D.pm.b, e = P ? P.tp : D.tm, R = b * e * (P ? P.S : D.S).fy / GM0_AC; pon('desv', 'Chapa', P ? 'Chapa de testa, por la inclinación de las alas' : 'Chapa intermedia, por el quiebro de las alas', 'EN 1993-1-1 6.2.3', X / R, () => `${_ekN(X)} ≤ ${_ekN(R)} de un ala a la otra, por la chapa de ${_fx(b, 0)} × ${_fx(e, 1)} mm (ala ${LU[a]}, a ${_fx(Math.atan(t) * 180 / Math.PI, 1)}°${P ? `; ${n}` : ''})`, c.nombre, P ? 'tes' + i : 'med'); }
      });
      if (g.w.aw) cordonAlma(v, g, f, T[i][1], sobra, P ? almaTesta(rep[i]) : null, pon, c.nombre, 'solv' + i); if (P) comprobarTesta(J, D, i, P, rep[i], f, c, [0, 0], pon, zonas);
    });
  }
  if (D.te) J.vigas.forEach((v, i) => geometriaTesta(J, D, i, D.te[i], pon, avisos)); const p = v0.d.q, tm = Math.max(p.tf, v0.ca ? v0.ca.tf : 0);
  if (D.me) { const f = Math.max(v0.d.fy / D.S.fy, 0); pon('cmed', 'Chapa', 'Grosor y acero de la chapa intermedia', 'SCI P398, 4.6', Math.max(tm / D.tm, f), () => tm / D.tm >= f ? `${_fx(D.tm, 1)} mm ≥ ala más gruesa = ${_fx(tm, 1)} mm` : `${D.ac}: fy = ${_fx(D.S.fy, 0)} ≥ ${_fx(v0.d.fy, 0)} MPa, el de las vigas`, '', 'med'); }
  if (!D.sa) for (const [a, t] of [[D.v[0].af, p.tf], [D.v[0].afi, v0.ca ? v0.ca.tf : p.tf]]) { const x = 0.7 * Math.min(t, D.te ? D.te[0].tp : D.tm); if (a > x + 0.05) pon('gmax', 'Soldaduras', 'Garganta máxima en las alas', 'CTE DB SE-A 8.6.2', a / x, () => `${_fx(a, 1)} mm ≤ 0,7·t = ${_fx(x, 1)} mm: usa soldadura a tope`, ''); }
  // rigidez: soldada, no cede; atornillada, ceden las dos chapas y los tornillos (6.3.3.1(5))
  const vigas = J.vigas.map((v, i) => {
    const g = G[i], q = g.peor || { f: { M: -1, N: 0 } }, com = q.f.M >= 0 ? 1 : 0, EIL = E_AC * v.d.Iy / v.L, kb = gen.tras ? 25 : 8, x = D.te ? rigidezTesta(J, D, i, D.te[i], q.f, 0, [['viga', g.Rfb[com]]], Infinity, Infinity) : { MRd: Math.min(...g.Rfb) * v.z, manda: 'viga', k: [], Si: Infinity };
    return { b: v.b.id, nombre: v.nombre, M: q.f.M, N: q.f.N, comb: q.c ? q.c.nombre : '', ...x, Mpl: g.Mc, bt: 0, lim: kb * EIL, art: 0.5 * EIL, clase: x.Si >= kb * EIL ? 'rígida' : x.Si <= 0.5 * EIL ? 'articulada' : 'semirrígida' };
  });
  if (D.te) {
    const P = D.te[0], min = 0.25 * v0.d.Wply * v0.d.fy / GM0_AC, R = [1, -1].map(s => rigidezTesta(J, D, 0, P, { M: s, N: 0 }, 0, [['viga', G[0].Rfb[s > 0 ? 1 : 0]]], Infinity, Infinity).MRd), a = R[0] < R[1] ? 0 : 1; if (R[a] < 0.999 * min) avisos.add(`Con la tracción ${a ? 'abajo' : 'arriba'} solo resiste ${_ekNm(R[a])}. Para dar continuidad a la viga conviene que llegue a ${_ekNm(min)}, la cuarta parte de lo que resiste el perfil (SCI P398, 4.3).`);
    if (P.y1 > v0.sup + 25) avisos.add(`La chapa de testa sobresale ${_fx(P.y1 - v0.sup, 0)} mm por encima de las vigas: comprueba que no estorba a la cubierta, a las correas o al forjado.`);
    if (!J.llegan.length) avisos.add('Aquí no llega ninguna barra que sujete las vigas de lado. Si el punto no está arriostrado, la unión debe tener también resistencia a flexión lateral, que aquí no se comprueba (SCI P398, 4.3).');
  } else if (D.me && !D.sa && D.v.some((w, i) => [0, 1].some(a => Math.SQRT2 * G[i].fs[a] * (a && v0.ca ? v0.ca.b : p.b) * G[i].tp[a] * G[i].fa[a] / GM0_AC / (G[i].wa[a] * G[i].wl[a]) / w.fw > 1.03))) avisos.add('Los cordones de las alas resisten menos que las propias alas. En una estructura hiperestática conviene que sean de resistencia completa (SCI P398, 4.6): más garganta o soldadura a tope.');
  if (D.sa && tm > 25) avisos.add(`Con alas de ${_fx(tm, 0)} mm soldadas a tope${D.me || D.te ? ' contra una chapa' : ''}, la chapa necesita buena ductilidad a través de su grosor (EN 10164) y la soldadura, un procedimiento estudiado.`);
  if (J.llegan.length) avisos.add(`A esta unión ${J.llegan.length > 1 ? 'llegan' : 'llega'} también ${J.llegan.join(', ').replace(/, ([^,]*)$/, ' y $1')}: comprueba que ${J.llegan.length > 1 ? 'caben' : 'cabe'} con ${D.te ? 'las chapas y los tornillos' : 'las soldaduras'}. ${J.llegan.length > 1 ? 'Sus' : 'Su'} ${J.llegan.length > 1 ? 'uniones van' : 'unión va'} aparte.`);
  if (mz.size) avisos.add(`${[...mz].join(' y ')} ${mz.size > 1 ? 'traen' : 'trae'} también flexión lateral (Mz), que aquí no se comprueba.`);
  return { ...cierraUnion(Q), zonas, vigas, avisos: [...avisos], Rfb: G.map(g => g.Rfb) };
}

/* ---------- Dimensionado ---------- */
/* Soldada, no hay nada que buscar. Con chapas de testa, la más barata que cumple: con tornillos 8.8 o, si no bastan, 10.9; y solo si tampoco, con una fila por encima de las vigas */
function dimensionarEmpalme(J, Fz, u, gen) {
  if (tipoRig(u, gen, J) !== 'tes') { const D = medidasEmpalme(J, u, gen); return { J, D, ...evaluarEmpalme(J, D, Fz, gen) }; } let mejor = null; const casos = J.vigas.map((_, i) => casosTesta(J, Fz, i)), Fs = [...new Set(casos.flat().map(x => x.c))].filter(Boolean); casos[0].push(...minimoEmp(J.vigas[0]));
  for (const [tc, arr] of [['8.8', 0], ['10.9', 0], ['8.8', 1], ['10.9', 1]]) {
    if ((u.tc && tc !== '8.8') || (u.px && arr)) continue; const D = medidasEmpalme(J, u, gen); D.arr = arr; let e = evaluarTesta(J, D, Fz, { ...u, tc: u.tc || tc }, gen, casos, Fs); if (e.parte) e = { ...e, ...evaluarEmpalme(J, D, Fz, gen) };
    const r = { J, D, ...e }; if (r.cumple && r.bien) return r; if (!mejor || (r.cumple && !mejor.cumple) || (r.cumple === mejor.cumple && r.eta < mejor.eta - 1e-6)) mejor = r; if (e.nunca) break;
  }
  return mejor;
}
