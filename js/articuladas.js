/* Vigas articuladas a un pilar de acero: al ala o al alma de un perfil en I o en H, o a la pared de un tubo (EN 1993-1-8; SCI P358, uniones simples).
   La unión del alma de la viga es la misma que la de una vigueta con su jácena (viguetas.js): soldada, con una chapa o con dos angulares. Aquí está lo propio del pilar.
   La articulación está en la cara del pilar, así que los tornillos y la chapa llevan V·z.
   b.vgi y b.vgj guardan lo que fija el usuario en cada extremo de viga; lo que falta lo propone el programa */
'use strict';
const TIPOS_ART = { sol: 'Soldada', cha: 'Atornillada con una chapa', ang: 'Atornillada con dos angulares' };
const SOPORTE_PIL = (nj, ti, t) => { const [el, al, del] = { ala: ['el ala', 'al ala', 'del ala'], alma: ['el alma', 'al alma', 'del alma'], tubo: ['la pared', 'a la pared', 'de la pared'] }[ti], de = ' de ' + nj; return { ti, t, el: el + de, al: al + de, del: del + de, gr: 'Pilar', vg: 'viga', Gv: 'Viga' }; };
const vigDe = (b, lado) => (lado ? b.vgj : b.vgi) || null, datosArt = J => J.v.map(v => vigDe(v.b, v.lado)).find(Boolean) || {};

/* ---------- Geometría ---------- */
/* Extremos articulados de viga que llegan a un pilar: {lista: [J], por: Map('barra/lado' → por qué no se comprueba), hechas: Set('barra/lado')}. Hay una unión por cada ala o cara de tubo, y una para las dos caras del alma */
function nudosArticulados(m) {
  const k = 'nudosArt'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const EN = encuentros(m), C = candidatosCelosia(m), cel = new Map([...C.lista.map(J => [J.id, new Set([...J.cor, ...J.br].map(v => v.b.id))]), ...C.otras.map(o => [o.n, new Set(o.bs)])]), lista = [], por = new Map(), hechas = new Set();
  for (const [id, info] of EN.nudos) {
    const eje = b => ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), lad = b => b.i === id ? 0 : 1, hacia = b => V.mul(eje(b).x, lad(b) ? -1 : 1), P = [...info.pasa, ...(info.inglete ? [info.inglete] : [])].map(i => m.barra(i)), ab = P.find(b => hacia(b)[2] < -0.8), ar = P.find(b => hacia(b)[2] > 0.8), base = ab || ar; if (!base || base.sec.mat !== 'acero') continue;
    const cort = info.cortadas.map(([i, c]) => ({ b: m.barra(i), c })).filter(q => q.b.sec.mat === 'acero' && (lad(q.b) ? q.b.rj : q.b.ri) && Math.abs(hacia(q.b)[2]) <= 0.8 && !(cel.has(id) && cel.get(id).has(q.b.id))), no = (b, t) => por.set(b.id + '/' + lad(b), t); if (!cort.length) continue;
    const I = FAM_I.includes(base.sec.tipo), chs = base.sec.tipo === 'CHS'; if ((!I && !FAM_TUBO.includes(base.sec.tipo)) || base.sec.doble) { cort.forEach(q => no(q.b, 'es articulada, y el pilar no es un perfil en I, en H ni un tubo')); continue; }
    const e = eje(base), up = V.mul(e.x, Math.sign(e.x[2])), d = datosAcero(base.sec), q = I ? d.q : { ...d.q, tw: d.q.t, tf: d.q.t, r: 0 }, O = m.pos(id), nj = m.nombreBarra(base.id), caras = new Map();
    // final del pilar por arriba, desde el nudo, en un punto separado w metros de su eje. Si arriba sigue con el mismo perfil, no acaba
    const c0 = !ar && ab ? corteDe(m, ab, lad(ab)) : null, sigue = ab && ar && (info.inglete || JSON.stringify([ab.sec, ab.giro]) === JSON.stringify([ar.sec, ar.giro])), fin = w => ar ? sigue || !ab ? Infinity : (info.empalme || 0) * 1000 : c0 && Math.abs(V.dot(c0.n, up)) > 0.1 ? -V.dot(c0.n, V.sub(V.add(O, w), c0.p)) / V.dot(c0.n, up) * 1000 : 0;
    for (const { b, c } of cort) {
      const lado = lad(b), f = eje(b), v = hacia(b), h = V.norm(V.sub(v, V.mul(up, V.dot(v, up)))), hy = !chs && Math.abs(V.dot(h, e.y)) >= Math.abs(V.dot(h, e.z)), ej = hy ? e.y : e.z, sg = Math.sign(V.dot(h, ej)) || 1, ti = I ? hy ? 'alma' : 'ala' : 'tubo';
      const n = chs ? h : ti === 'alma' ? ej : V.mul(ej, sg), s = ti === 'alma' ? sg : 1, x0 = ti === 'alma' ? q.tw / 2 : hy ? q.b / 2 : q.h / 2, yc = V.cross(up, n), co = Math.abs(V.dot(v, n)), la = V.dot(v, yc), su = V.dot(v, up), FI = FAM_I.includes(b.sec.tipo), U = FAM_U.includes(b.sec.tipo), clave = ti === 'alma' ? 'alma' : chs ? 'b' + b.id : (hy ? 'y' : 'z') + sg;
      let t = !(FI || U) || b.sec.doble ? 'es articulada, y no es un perfil en I, en H o en U simple' : Math.abs(la) > 0.26 || Math.abs(su) > 0.35 ? 'es articulada y llega en ángulo' : Math.abs(V.dot(f.z, up)) < 0.9 || Math.abs(V.dot(f.z, yc)) > 0.2 ? 'es articulada y está girada respecto al pilar' : caras.has(clave) && caras.get(clave).v.some(w => w.s === s) ? 'es articulada y coincide con otra en la misma cara' : ''; if (t) { no(b, t); continue; }
      const g = datosAcero(b.sec), p = g.q, ca = co / Math.hypot(co, su), S = V.mul(EN.desf.get(b.id) || [0, 0, 0], 1000), X = V.add(S, V.mul(v, (x0 - s * V.dot(S, n)) / co)), sy = V.dot(f.y, yc) < 0 ? -1 : 1, y = V.dot(X, yc), te = V.dot(X, up), hv = p.h / ca, y0 = y + sy * (U ? g.vert.reduce((a, w) => Math.min(a, w[0]), 1e9) : -p.b / 2), y1 = y0 + sy * p.b, ya = U ? y0 + sy * p.tw / 2 : y;
      if (!ab && te - hv / 2 < -1) { no(b, 'es articulada y queda por debajo del pie del pilar'); continue; }
      const b0 = ti === 'ala' ? q.b : ti === 'alma' ? q.h - 2 * q.tf - 2 * q.r : hy ? q.h : q.b; if (Math.abs(ya) + p.tw / 2 > (chs ? b0 / 4 : ti === 'tubo' ? b0 / 2 - 1.5 * q.t : b0 / 2)) { no(b, 'es articulada y no llega centrada al pilar'); continue; }
      if (!caras.has(clave)) { const J = { vig: true, pil: true, k: id + ':' + clave, id, base, ab, ar, d, q, O, up, n, zc: n, yc, fr: -1, g: e.x, v: [], con: false, fin: false, nombre: nj, so: SOPORTE_PIL(nj, ti, ti === 'ala' ? q.tf : q.tw), chs, b0, dq: info.inglete && ab && ar ? hacia(ar) : null }; caras.set(clave, J); lista.push(J); }
      hechas.add(b.id + '/' + lado); caras.get(clave).v.push({ b, lado, enr: enraseDe(m, b), s, co, ca, tan: su / co, sesgo: la, y: ya, y0: Math.min(y0, y1), y1: Math.max(y0, y1), U, ala: U ? sy : 0, te, hv, sup: te + hv / 2, inf: te - hv / 2, tf: p.tf / ca, d: g, p, cara: c, zs: Math.sign(V.dot(f.z, up)), art: true, solo: false, nombre: m.nombreBarra(b.id), L: m.largo(m.pieza(b.id)) * 1000, x0, finT: fin(V.mul(n, s * x0 / 1000)), pie: ab ? -Infinity : 5, fuera: ti === 'alma' && c * 1000 > Math.max(0, (x0 - s * V.dot(S, n)) / co) + 2 });
    }
    for (const J of caras.values()) J.v.sort((a, b) => a.s - b.s);
  }
  const R = { lista, por, hechas }; if (m._memo) m._memo.set(k, R); return R;
}
/* Sitio que tiene cada viga en el pilar. r0: unión rígida del mismo nudo, cuyas chapas de continuidad quitan sitio en el alma.
   ent: soldada o con angulares, hay que cortarle las alas para que entre; gh: con chapa, la viga se queda a esta distancia; hondo: el corte pasaría de medio canto */
function sitioArt(J, r0) {
  const q = J.q, alma = J.so.ti === 'alma', D0 = alma && r0 && r0.D, niv = D0 ? nivelesUnion(r0.J, D0).map(n => ({ t: n.p ? n.t : n.t - n.tan * q.h / 2, m: D0.tr / 2 + Math.abs(n.tan) * q.h / 4 + 10 })) : [];
  // en el ala, los tornillos de los angulares no pueden caer donde llegan esas chapas por detrás
  const nA = J.so.ti === 'ala' && r0 && r0.D ? nivelesUnion(r0.J, r0.D).map(n => ({ t: n.p || Math.sign(V.dot(J.n, r0.J.zc)) === n.s ? n.t : n.t - n.tan * q.h, m: r0.D.tr / 2 + 5 })) : [];
  return { ...J, niv: nA, tapa: !!(r0 && r0.J.tapa && r0.D.rs), v: J.v.map(v => {
    let l = [[Math.max(v.pie, v.inf), Math.min(v.finT, v.sup)]], choca = false; for (const { t, m } of niv) l = l.flatMap(([a, b]) => { if (t - m >= b || t + m <= a) return [[a, b]]; choca = true; return [[a, Math.min(b, t - m)], [Math.max(a, t + m), b]].filter(([x, y]) => y - x > 1); });
    const [lo, hi] = l.reduce((a, b) => b[1] - b[0] > a[1] - a[0] ? b : a, [v.te, v.te]), wt = D0 && D0.wp && (D0.wp > 1 || v.s > 0) ? D0.wt : 0, wo = D0 && D0.wp && (D0.wp > 1 || v.s < 0) ? D0.wt : 0, qb = J.dq ? huecoQuiebro(J.dq, V.mul(J.n, v.s), J.up, J.yc, v.x0, [v.inf + v.tf + v.p.r, v.sup - v.tf - v.p.r]) : { bies: 0, lad: 0 }, fuera = alma && (v.fuera || Math.max(Math.abs(v.y0), Math.abs(v.y1)) > q.h / 2 - q.tf), roce = alma && !fuera && Math.max(Math.abs(v.y0), Math.abs(v.y1)) > q.h / 2 - q.tf - q.r, ent = fuera || roce || choca;
    const HG = v.p.h > 610 ? 20 : HOLG_VIG, ala = (q.b - q.tw) / 2 - wt, xt = fuera || choca ? ala + HOLG_VIG : q.r + 5, gh = Math.max(0, qb.bies) + (fuera || choca ? ala + HG : roce ? Math.max(HG, q.r + 2) : HG), r = Math.round;
    return { ...v, ...qb, wo, x0: v.x0 + wt, hi, lo, ent, choca, xt, gh, hondo: choca && Math.max(v.sup - hi, lo - v.inf) > v.hv / 2, sitio: [r(v.sup - hi), r(lo - v.inf), ent, gh, r(Math.min(9999, v.finT - v.te)), r(Math.abs(v.y)), v.x0 + wt, r(qb.bies), r(qb.lad), ...nA.map(n => r(n.t - v.te))] };
  }) };
}
/* Tipo de unión: el del extremo o el general. A un tubo no se llega con tornillos por dentro: chapa */
function tipoArt(J, u, gen) { const g = u.ti || gen.art || 'sol'; return g === 'ang' && (J.so.ti === 'tubo' || (!u.ti && J.v.some(v => Math.abs(v.sesgo) > 0.02))) ? 'cha' : !u.ti && g !== 'cha' && J.v.some(v => v.hondo) ? 'cha' : g; }
/* Lo que se aparta una viga del eje del pilar; si este se quiebra, con lo que se va de lado a la altura de la unión */
const yArt = v => Math.abs(v.y) + (v.lad || 0);
/* Con angulares: separación entre los tornillos del pilar, que en su ala tienen que librar el acuerdo y quedar lejos del borde */
function anchoArt(J, D, ang, mal) {
  const q = J.q, tw = Math.max(...J.v.map(v => v.p.tw)), t0 = Math.min(...J.v.map(v => v.p.tw)), y = Math.max(...J.v.map(yArt));
  if (J.v.length > 1 && Math.abs(J.v[0].y - J.v[1].y) > 1) mal('los angulares de las dos vigas comparten tornillos, y sus almas no están enfrentadas');
  if (J.so.ti === 'alma') { if (tw / 2 + ang.h + y > q.h / 2 - q.tf - q.r) mal(`los angulares no caben entre las alas de ${J.nombre}`); return; }
  D.W = Math.max(D.W, multiplo(q.tw + 2 * q.r + 1.9 * D.d + 2 * y, 5)); if (ang.h - (D.W - t0) / 2 < 1.2 * D.d0) mal(`entre el acuerdo de ${J.nombre} y el borde de los ${D.an} no caben tornillos M${D.d}`); if ((q.b - D.W) / 2 - y < 1.2 * D.d0) mal(`el ala de ${J.nombre}, de ${_fx(q.b, 0)} mm, es estrecha para estos tornillos`);
}
/* Del último tornillo al final del pilar, por arriba o por abajo */
const bordeArt = (v, w, D) => { const l = (w.nf - 1) * w.p1 / 2; return Math.max(0, Math.min(v.finT - w.tc - l, w.tc - l - v.pie)); };

/* ---------- Resistencia ---------- */
/* Compresión del pilar junto a la unión, de 0 a 1: en un tubo, con sus flectores; en el centro del alma, solo la del axil */
function compresionPilar(J, R, c) {
  return Math.min(1, Math.max(0, ...[J.ar, J.ab].filter(b => b && b.sec.mat === 'acero').map(b => { const q = _alNudo(R, b, b.i === J.id ? 0 : 1, c, 0), d = datosAcero(b.sec); return (-q.N / d.A + (J.so.ti === 'alma' ? 0 : Math.abs(q.My) / d.Wely + Math.abs(q.Mz) / d.Welz)) / d.fy; })));
}
/* Ala del pilar tirada por los tornillos de los angulares: casquillo en T sin rigidizar (EN 1993-1-8, 6.2.4 y tabla 6.4). Resistencia de todas las filas y su longitud eficaz */
function alaTArt(J, D, v, w) {
  const q = J.q, y = yArt(v), m = (D.W - q.tw) / 2 - 0.8 * q.r - y, e = (q.b - D.W) / 2 - y, n = Math.min(e, w.es, 1.25 * m), p = w.p1, nf = w.nf, l = (nf - 1) * p / 2, fy = aceroPl(J.base.sec.grado, q.tf).fy, Ft = 2 * nf * 0.9 * CLASE_VIG[D.cl].fub * TOR_VIG[D.d] / GM2_AC, pi = Math.PI;
  const F = Array.from({ length: nf }, (_, i) => { const e1 = i === 0 ? w.tc - l - v.pie : i === nf - 1 ? v.finT - w.tc - l : Infinity, fin = i === 0 || i === nf - 1; return { cp: Math.min(2 * pi * m, pi * m + 2 * e1), nc: Math.min(4 * m + 1.25 * e, 2 * m + 0.625 * e + e1), gc: fin ? Math.min(pi * m + p, 2 * e1 + p) : 2 * p, gn: fin ? Math.min(2 * m + 0.625 * e + 0.5 * p, e1 + 0.5 * p) : p }; }), S = f => F.reduce((a, r) => a + f(r), 0);
  const l1 = Math.min(S(r => Math.min(r.cp, r.nc)), S(r => r.gc), S(r => r.gn)), l2 = Math.min(S(r => r.nc), S(r => r.gn)), M = x => 0.25 * x * q.tf ** 2 * fy / GM0_AC; return m > 0 && n > 0 ? { F: Math.min(4 * M(l1) / m, (2 * M(l2) + n * Ft) / (m + n), Ft), l: l1 } : { F: 1, l: 1 };
}
/* Lo que la unión hace al pilar en un caso, además del cortante junto a ella. tn: ancho unido; Nn, Mn y lat: tiro, momento y momento de lado netos sobre el alma; X: lo mismo de cada viga, con lo que tira la fuerza de lado de una columna de tornillos */
function apoyoArt(J, D, z, pon, avisos, { tn, Nn, Mn, lat, X }) {
  const q = J.q, so = J.so, jac = aceroPl(J.base.sec.grado, so.t), c = z.nombre, E8 = 'EN 1993-1-8 ', El = _mayus(so.el), n = z.n || 0, kp = n > 0.005 ? `, con el pilar al ${_fx(100 * n, 0)} % de su límite` : '';
  // de la unión al final del pilar, por arriba y por abajo: sin pared donde formarse, la rotura es más corta. Con una tapa en la cabeza, no
  const B = J.v.map((v, i) => { const w = D.v[i], t0 = w.tc === undefined ? w.tB : w.tc - w.L / 2; return [J.tapa ? Infinity : Math.max(0, v.finT - t0 - w.L), Math.max(0, t0 - v.pie)]; }), c1 = Math.min(...B.map(b => b[0])), c2 = Math.min(...B.map(b => b[1])), kn = Math.max(0.01, Math.min(1, 1.3 * (1 - n))), kf = l => Math.min(...l) < J.b0 ? `, con el final del pilar a ${_fx(Math.min(...l), 0)} mm` : '', mas = (R, M, La) => `${Math.abs(M) > 1e3 ? ` y ${_ekNm(Math.abs(M))} de ${_ekNm(R.MR)}` : ''}${La > 1e3 ? ` y ${_ekNm(La)} de lado, de ${_ekNm(R.ML)}` : ''}`;
  if (so.ti === 'alma' && (Math.abs(Nn) > 1 || Math.abs(Mn) > 1 || lat > 1)) {
    const Q = almaNeta(q, jac.fy, D, X, tn, B), R = { NR: Q.NR * kn, MR: Q.MR * kn, ML: Q.ML * kn };
    pon('jn', 'Pilar', `${El}, doblada fuera de su plano`, E8 + 'tabla 7.13, por analogía', Math.abs(Nn) / R.NR + Math.abs(Mn) / R.MR + lat / R.ML, () => `${_ekN(Math.abs(Nn))} de ${_ekN(R.NR)}${mas(R, Mn, lat)}${kp}${kf([c1, c2])}${J.v.length > 1 ? '; es lo que no equilibra la viga de enfrente' : ''}`, c, 'jac');
  }
  const largas = []; J.v.forEach((v, i) => {
    const N = z.v[i].N, V0 = Math.abs(z.v[i].V), w = D.v[i], L = w.L, a = D.ti === 'ang' ? 0 : w.a, { ex: Me, tir } = X[i], La = Math.abs(X[i].lat) + Math.abs(X[i].exc);
    if (D.ti === 'cha' && w.gh + w.ex > 20 && w.z1 > D.t / 0.15) largas.push([v.nombre, so.ti === 'alma' && w.gh + v.x0 > q.b / 2 ? 'fuera' : Math.abs(v.bies) > 3 ? 'quiebro' : 'acuerdo']);
    if (D.ti === 'cha' && so.ti !== 'ala') { const R = so.t * jac.fu / GM2_AC, x = D.t * D.S.fy / R, s = 6 * (V0 * w.z + Math.abs(Me)) / w.hp ** 2 + Math.abs(N) / w.hp; pon('pz', 'Pilar', `${El} a punzonamiento junto a la chapa`, 'SCI P358, comprobación 10', Math.min(x, s / R), () => x <= s / R ? x > 1.0001 ? `la chapa es demasiado gruesa para ceder antes: ${_fx(D.t, 1)} mm, y el máximo es ${_fx(D.t / x, 1)} (${v.nombre})` : `la chapa cede antes: ${_fx(D.t, 1)} ≤ ${_fx(D.t / x, 1)} mm (${v.nombre})` : `${_fx(s / 1e3, 2)} kN/mm en el extremo de la chapa ≤ ${_fx(R / 1e3, 2)} (${v.nombre})`, c, 'jac'); }
    if (so.ti === 'tubo' && (Math.abs(N) > 1 || La > 1)) { const R = paredTubo(J.chs, jac.fy, q.t, L, J.b0, tn, n, ...B[i]), qR = 2 * q.t * jac.fy / Math.sqrt(3) / GM5_AC * L; pon('jn', 'Pilar', `${El}, doblada por ${La > 1e3 ? 'lo que empuja la viga' : 'el axil de la viga'}`, E8 + 'tabla ' + (J.chs ? '7.3' : '7.13'), Math.abs(N) / R.NR + Math.abs(Me) / R.MR + La / R.ML, () => `${_ekN(Math.abs(N))} de ${_ekN(R.NR)}${mas(R, Me, La)}${kp}${kf(B[i])} (${v.nombre})`, c, 'jac'); pon('jp', 'Pilar', `${El} a punzonamiento por el axil`, E8 + 'tabla ' + (J.chs ? '7.3' : '7.13'), (Math.abs(N) + 6 * Math.abs(Me) / L) / qR, () => `${_ekN(Math.abs(N))} ≤ ${_ekN(qR)} (${v.nombre})`, c, 'jac'); }
    if (so.ti !== 'ala') return;
    // ala: el axil va al alma del pilar, repartido a 2,5:1. Con angulares y tracción, los tornillos doblan antes el ala
    const f = aceroPl(J.base.sec.grado, q.tw).fy, t0 = w.tc === undefined ? w.tB : w.tc - L / 2, ex = Math.SQRT2 * a + 2.5 * (q.tf + q.r), T = D.ti === 'ang' && (N > 1 || tir > 1) ? alaTArt(J, D, v, w) : null, b = T && N > 1 ? T.l : L + Math.max(0, Math.min(ex, v.finT - t0 - L)) + Math.max(0, Math.min(ex, t0 - v.pie)), dw = q.h - 2 * q.tf - 2 * q.r;
    let R = b * q.tw * f / GM0_AC, tx = ''; if (N < 0) { const lp = 0.932 * Math.sqrt(b * dw * f / (E_AC * q.tw ** 2)), ro = lp <= 0.72 ? 1 : (lp - 0.2) / lp ** 2, kw = n > 0.7 ? 1.7 - n : 1; R *= ro * kw; if (ro < 1) tx = `, con ρ = ${_fx(ro, 2)} por abolladura`; }
    if (Math.abs(N) > 1) pon('ja2', 'Pilar', `Alma de ${J.nombre} a ${N > 0 ? 'tracción' : 'compresión'} por el axil de la viga`, E8 + (N > 0 ? '6.2.6.3' : '6.2.6.2'), (Math.abs(N) + 6 * Math.abs(Me) / b) / R, () => `${_ekN(Math.abs(N))} ≤ ${_ekN(R)}, en ${_fx(b, 0)} mm${tx} (${v.nombre})`, c, 'jac');
    if (T) pon('jf', 'Pilar', `${El}, doblada por los tornillos`, E8 + '6.2.6.4 y tabla 6.4', (Math.max(0, N) + 2 * tir) / T.F, () => `${_ekN(Math.max(0, N) + 2 * tir)} ≤ ${_ekN(T.F)}, con ${_fx(T.l, 0)} mm de ala${tir > 1 ? ' y la fuerza de lado' : ''} (${v.nombre})`, c, 'jac');
    if (D.ti !== 'ang' && Math.abs(N) > 1) { const y = D.ti === 'cha' ? v.y + caraChapa(v) * (v.p.tw + D.t) / 2 : v.y, mv = Math.abs(y) - q.tw / 2 - 0.8 * q.r; if (mv > 0) { const RM = (L + 2 * mv) * q.tf ** 2 / 4 * jac.fy / GM0_AC / mv; pon('jf', 'Pilar', `${El}, doblada por el axil de la viga`, 'EN 1993-1-1 6.2.5', Math.abs(N) / RM, () => `${_ekN(Math.abs(N))} ≤ ${_ekN(RM)}: la viga llega a ${_fx(Math.abs(y), 0)} mm del alma (${v.nombre})`, c, 'jac'); } }
  });
  for (const k of new Set(largas.map(l => l[1]))) { const L = largas.filter(l => l[1] === k).map(l => l[0]), m = L.length > 1, vi = m ? 'las vigas' : 'la viga', [a, b] = m ? ['Las chapas de', 'son largas'] : ['La chapa de', 'es larga']; avisos.add(`${a} ${L.join(' y ')} ${b}, porque ${k === 'fuera' ? `${vi} se ${m ? 'quedan' : 'queda'} fuera de las alas de ${J.nombre}` : k === 'quiebro' ? `${J.nombre} cambia de dirección ahí` : `${vi} se ${m ? 'separan' : 'separa'} para librar el acuerdo de ${J.nombre}`}. Solo vale si un forjado, una cubierta u otras barras sujetan ${vi} de lado.`); }
}
/* Vigas que llegan a caras distintas del pilar y se pisan: se comparan en planta, a la altura de cada ala y del alma, desde donde empiezan. L: uniones articuladas del nudo; r0: la rígida. Entran también las que no se comprueban */
function crucesArt(m, L, r0) {
  const { base, O, up } = L[0].J, e = ejesLocales(m.pos(base.i), m.pos(base.j), base.giro), P = [], pon = (r, nombre, n, yc, tr) => P.push({ r, nombre, tr: tr.map(([x, a, b, k, lo, hi]) => ({ lo, hi, p: [[x, a], [x, b], [x + 600, b + 600 * k], [x + 600, a + 600 * k]].map(([x, y]) => { const w = V.add(V.mul(n, x), V.mul(yc, y)); return [V.dot(w, e.y), V.dot(w, e.z)]; }) })) });
  for (const r of L) r.J.v.forEach((v, i) => { const w = r.D.v[i], k = v.sesgo / v.co, t = (x, a, b, lo, hi) => [v.x0 + x, a + k * x, b + k * x, k, lo, hi]; pon(r, v.nombre, V.mul(r.J.n, v.s), r.J.yc, [t(w.gh + (w.dt ? w.ln : 0), v.y0, v.y1, v.sup - v.tf, v.sup), t(w.gh + (w.db ? w.ln : 0), v.y0, v.y1, v.inf, v.inf + v.tf), t(w.gh, v.y - v.p.tw / 2, v.y + v.p.tw / 2, v.inf + v.tf, v.sup - v.tf)]); });
  // la rígida que va al alma y no cabe entre las alas empieza fuera de ellas, o en las chapas de continuidad
  if (r0) for (const v of todasUnion(r0.J)) { const Q = r0.J.d.q, q = v.d.q, x = (v.al ? Q.tw : Q.h) / 2, xa = v.al ? Math.max(Math.abs(v.xo) + q.b / 2 > Q.h / 2 - Q.tf ? Q.b / 2 + 2 : x, r0.D.rs || r0.D.ri ? x + r0.D.bst : x) : x, t = (x, b, lo, hi) => [x, v.xo - b / 2, v.xo + b / 2, 0, lo, hi]; pon(null, v.nombre, V.mul(v.al ? e.y : e.z, v.s), v.al ? e.z : e.y, [t(xa, q.b, v.sup - v.tf, v.sup), t(xa, q.b, v.inf0, v.inf0 + v.tf), t(x, q.tw, v.inf0 + v.tf, v.sup - v.tf)]); }
  const id = L[0].J.id, EN = encuentros(m), ya = new Set([...L.flatMap(r => r.J.v), ...(r0 ? todasUnion(r0.J) : [])].map(v => v.b.id)); for (const [i] of EN.nudos.get(id).cortadas) {
    const b = m.barra(i), l = b.i === id ? 0 : 1, c = corteDe(m, b, l), g = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), v = V.mul(g.x, l ? -1 : 1); if (ya.has(i) || b.sec.mat !== 'acero' || b.sec.doble || !c || Math.abs(V.dot(v, up)) > 0.35) continue; // una diagonal no es una viga: va con su cartela
    const n = V.mul(c.n, Math.sign(V.dot(c.n, v))), yc = V.cross(up, n), co = V.dot(v, n), S = V.mul(EN.desf.get(i) || [0, 0, 0], 1000), x = V.dot(V.sub(c.p, O), n) * 1000, X = V.add(S, V.mul(v, (x - V.dot(S, n)) / co)), y = V.dot(X, yc), te = V.dot(X, up), k = V.dot(v, yc) / co, P2 = propiedades(b.sec), q = FAM_I.includes(b.sec.tipo) ? datosAcero(b.sec).q : null, t = (w, lo, hi) => [x, y - w / 2, y + w / 2, k, te + lo, te + hi], cj = [P2.y0, P2.y1].flatMap(a => [P2.z0, P2.z1].map(z => V.add(V.mul(g.y, a), V.mul(g.z, z)))), de = (f, d) => f(...cj.map(w => V.dot(w, d))); if (co < 0.3 || Math.abs(V.dot(n, up)) > 0.3) continue;
    pon(null, m.nombreBarra(i), n, yc, q ? [t(q.b, q.h / 2 - q.tf, q.h / 2), t(q.b, -q.h / 2, -q.h / 2 + q.tf), t(q.tw, -q.h / 2 + q.tf, q.h / 2 - q.tf)] : [[x, y + de(Math.min, yc), y + de(Math.max, yc), k, te + de(Math.min, up), te + de(Math.max, up)]]);
  }
  const pisa = (a, b) => { let h = Infinity; for (const p of [a, b]) for (const [i, j] of [[0, 1], [1, 2]]) { const d = [p[j][1] - p[i][1], p[i][0] - p[j][0]], l = Math.hypot(...d), f = q => q.map(c => (c[0] * d[0] + c[1] * d[1]) / l), A = f(a), B = f(b); h = Math.min(h, Math.min(Math.max(...A), Math.max(...B)) - Math.max(Math.min(...A), Math.min(...B))); } return h; };
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j]; if (!a.r && !b.r) continue; if (a.tr.some(x => b.tr.some(y => Math.min(x.hi, y.hi) - Math.max(x.lo, y.lo) > 1 && pisa(x.p, y.p) > 1))) for (const r of new Set([a.r, b.r])) if (r) r.avisos.push(`${a.nombre} y ${b.nombre} se pisan junto al pilar: recorta sus alas o separa las vigas.`); }
}
/* Todas las vigas articuladas a pilares. Sin R, solo sus medidas. de: nudo → sus uniones; porK: clave → unión */
function comprobarArticuladas(m, R) {
  const g = m._memo && m._memo.get('art'); if (g && g.R === R) return g.v; const { lista, por } = nudosArticulados(m), U = lista.some(J => J.so.ti !== 'tubo') && nudosUnion(m).lista.length ? unionesDe(m, R).de : new Map();
  const out = resolverVig(lista.map(q => { const J = sitioArt(q, U.get(q.id)); return { J, u: datosArt(J), Fz: R ? esfuerzosViga(J, R) : [] }; }), validarUni(m.uni), !R), de = new Map(); for (const r of out) { r.act = r.k; r.rig = U.get(r.id) || null; if (!de.has(r.id)) de.set(r.id, []); de.get(r.id).push(r); r.nudo = de.get(r.id); } for (const [id, L] of de) crucesArt(m, L, U.get(id));
  const v = { lista: out, por, de, porK: new Map(out.map(r => [r.k, r])), R }; if (m._memo) m._memo.set('art', { R, v }); return v;
}
