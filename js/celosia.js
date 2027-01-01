/* Nudos de cercha soldados. Dos tipos:
   'dir': las barras se sueldan directamente al cordón. Tubos sobre tubos (EN 1993-1-8, capítulo 7; Código Estructural, Anejo 26), y tubos o perfiles en I sobre un cordón en I.
   'car': todo se suelda a una cartela: angulares y UPN, simples o dobles espalda con espalda, y tubos con ranura.
   Ejes del nudo: x por el cordón (t), y perpendicular a él dentro del plano de la cercha (s), con origen en el nudo. yc es la normal al plano.
   Unidades: N, mm y MPa; axiles positivos a tracción. n.cel guarda lo que fija el usuario; lo que falta lo propone el programa */
'use strict';
const GM5_AC = 1, HOLG_CEL = [10, 15]; // separación de las barras al cordón y entre sí, sobre la cartela
const TIPOS_CEL = { dir: 'Soldadas al cordón', car: 'Con cartela' };
const RANGO_CEL = { ex: [-500, 500], ag: [3, 30], tp: [4, 60], ls: [30, 2000], lg: [50, 4000], ac: [3, 30], pt: [5, 60], ps: [5, 60], nf: [1, 12], wx: [30, 1000], wy: [30, 1000], bx: [50, 1500], by: [50, 1500], a1: [3, 30], a2: [3, 30], tr: [5, 40], tk: [5, 40] };
/* ti: tipo de nudo; ex: excentricidad de las barras (+ se separan del cordón); so: 'tope' si se sueldan con penetración completa; ag: garganta de las barras;
   tp: grosor de la cartela; ls: solape de las barras en ella; lg: su largo a lo largo del cordón; ac: garganta de la cartela al cordón.
   Donde la cercha apoya en un pilar (cercha-pilar.js): cx, 'sol' o 'tor', soldada o atornillada; d y cl, diámetro y clase de los tornillos; nf, sus filas; wx y wy, separación entre ellos a lo largo y a lo ancho; pt y ps, grosor de la chapa del pilar y de la del cordón;
   bx y by, sus medidas; a1 y a2, gargantas del cordón y del pilar a sus chapas; rg, con rigidizadores en el pilar bajo la chapa de cabeza (0 o 1), y tr su grosor; rc, con rigidizadores en el cordón encima del pilar (0 o 1), y tk su grosor */
function validarCelNudo(u) {
  if (!u || typeof u !== 'object') return null; const o = {}; if (TIPOS_CEL[u.ti]) o.ti = u.ti; if (u.so === 'tope') o.so = u.so; if (TIPOS_CER[u.cx]) o.cx = u.cx; if (TOR_VIG[u.d]) o.d = +u.d; if (CLASE_VIG[u.cl]) o.cl = u.cl; for (const k of ['rg', 'rc']) if (u[k] === 0 || u[k] === 1) o[k] = u[k];
  for (const [k, [a, b]] of Object.entries(RANGO_CEL)) if (Number.isFinite(u[k]) && u[k] >= a && u[k] <= b && (k !== 'nf' || Number.isInteger(u[k]))) o[k] = u[k]; return Object.keys(o).length ? o : null;
}

/* ---------- Geometría ---------- */
function familiaCel(sec) {
  const D = sec.doble && sec.doble.disp; if (FAM_TUBO.includes(sec.tipo)) return sec.tipo === 'CHS' ? 'CHS' : 'RHS'; if (FAM_I.includes(sec.tipo)) return D ? '' : 'I';
  if (sec.tipo === 'L') return !D ? 'L' : D === 'espalda' || D === 'espaldaC' ? '2L' : ''; if (FAM_U.includes(sec.tipo)) return !D ? 'U' : D === 'espalda' ? '2U' : ''; return sec.tipo === 'T' && !D ? 'T' : '';
}
/* Una barra vista en el plano del nudo. u: dirección en que se aleja; n: perpendicular; [lo, hi]: sus bordes según n; h: canto en el plano; B: ancho fuera de él;
   cb: distancia de su eje a la espalda (la cara que se apoya en la cartela) y sb: lado de yc hacia el que queda el perfil; gir: 0 con el canto en el plano, 1 girada 90°, 2 en ángulo */
function miembroCel(m, q, t, s, yc) {
  const { b, e, lado, d } = q, p = propiedades(b.sec), D = datosAcero(b.sec), k = familiaCel(b.sec), gir = k === 'CHS' || Math.abs(V.dot(e.y, yc)) > 0.98 ? 0 : Math.abs(V.dot(e.z, yc)) > 0.98 ? 1 : 2, u = [V.dot(d, t), V.dot(d, s)], n = [-u[1], u[0]];
  const ez = gir === 1 ? e.y : e.z, ep = gir === 1 ? e.z : e.y, sg = Math.sign(V.dot(ez, t) * n[0] + V.dot(ez, s) * n[1]) || 1, [a0, a1] = gir === 1 ? [p.y0, p.y1] : [p.z0, p.z1], [c0, c1] = gir === 1 ? [p.z0, p.z1] : [p.y0, p.y1], lo = sg > 0 ? a0 : -a1, hi = sg > 0 ? a1 : -a0;
  return { b, lado, e, k, gir, u, n, lo, hi, h: hi - lo, B: c1 - c0, cb: -c0, sb: Math.sign(V.dot(ep, yc)) || 1, sin: Math.abs(u[1]), cot: u[0] / Math.max(1e-9, Math.abs(u[1])), cara: Math.sign(u[1]) || 1, d: D, q: D.q, A: D.A, fy: D.fy, fu: D.fu, t: k === 'I' ? D.q.tf : k === 'U' || k === '2U' ? D.q.tw : D.q.t, W: gir === 1 ? D.Welz : D.Wely, Wp: gir === 1 ? D.Wplz : D.Wply, L: m.largo(b) * 1000, art: !!(lado ? b.rj : b.ri), nombre: 'B' + m.pieza(b.id).id };
}
/* Por qué no se puede resolver de cada forma ('' si se puede) */
function porDirecta(J) {
  const c = J.cor[0]; if (!['CHS', 'RHS', 'I'].includes(c.k)) return 'el cordón no es un tubo ni un perfil en I simple'; if (c.gir === 2) return 'el cordón está girado respecto al plano de la cercha'; if (c.k === 'I' && c.gir) return 'el alma del cordón no está en el plano de la cercha';
  for (const v of J.br) {
    if (!['CHS', 'RHS'].includes(v.k) && !(v.k === 'I' && c.k === 'I')) return v.k === 'I' ? `${v.nombre} es un perfil en I y el cordón un tubo` : `${v.nombre} no es un tubo${c.k === 'I' ? ' ni un perfil en I simple' : ''}`; if (v.gir === 2) return `${v.nombre} está girada respecto al plano de la cercha`; if (v.k === 'I' && v.gir) return `el alma de ${v.nombre} no está en el plano de la cercha`;
    if (c.k === 'CHS' && v.k !== 'CHS') return 'sobre un cordón redondo solo se comprueban barras redondas'; if (v.B > c.B + 0.1) return `${v.nombre} es más ancha que el cordón`;
  } return '';
}
const valeCartela = (v, que) => v.k === 'T' ? `${que} es una T, que solo se comprueba como cordón` : !['L', '2L', 'U', '2U', 'CHS', 'RHS'].includes(v.k) ? `${que} no es un tubo, ni un angular o UPN simple o doble espalda con espalda` : v.gir === 2 || (v.gir && ['2L', 'U', '2U'].includes(v.k)) ? `la espalda de ${que} no queda en el plano de la cercha: gírala 90°` : '';
function porCartela(J) {
  const c = J.cor[0]; for (const v of J.br) { const p = valeCartela(v, v.nombre); if (p) return p; } if (J.suelto) return valeCartela(c, 'el cordón, que hace un quiebro en el nudo,');
  if (!c.k) return 'el perfil del cordón no admite una cartela centrada'; if (c.gir === 2 || (c.gir && ['2L', 'U', '2U', 'T', 'I'].includes(c.k))) return 'el cordón está girado respecto al plano de la cercha';
  if (J.quebrado && J.br.some(v => v.cara !== Math.sign(J.cor[0].u[1] + J.cor[1].u[1]))) return 'hay barras por el lado de fuera del quiebro del cordón';
  return !['L', '2L', 'U', '2U'].includes(c.k) && new Set(J.br.map(v => v.cara)).size > 1 ? 'llegan barras por las dos caras del cordón' : '';
}
/* Nudos de cercha que se pueden comprobar, y los que no, con el motivo: {lista: [J], otras: [{n, por, bs}]} */
function nudosCelosia(m) {
  const k = 'nudosCelosia'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const C = candidatosCelosia(m); if (!C.lista.length && !C.otras.length) return C; const U = new Map(nudosUnion(m).lista.map(J => [J.id, new Set(todasUnion(J).map(v => v.b.id))]));
  const enPilar = J => J.col && U.has(J.id) && J.cor.some(v => U.get(J.id).has(v.b.id)); // el cordón ya se comprueba como viga unida al pilar
  const R = { lista: C.lista.filter(J => !enPilar(J)), otras: C.otras.map(o => ({ ...o, bs: o.bs.filter(b => !(U.has(o.n) && U.get(o.n).has(b))) })).filter(o => o.bs.length) };
  for (const J of C.lista) if (enPilar(J)) { const bs = [...J.cor, ...J.br].map(v => v.b.id).filter(b => !U.get(J.id).has(b)); if (bs.length) R.otras.push({ n: J.id, bs, por: 'el cordón llega rígido al pilar y se comprueba como unión viga-pilar, sin contar las demás barras. Si la cercha solo descansa en el pilar, articula ahí el extremo del cordón y el nudo se comprobará como los demás' }); }
  if (m._memo) m._memo.set(k, R); return R;
}
/* Todos los nudos de cercha, aunque también sean una unión viga-pilar. col: la cercha descansa ahí sobre un pilar */
function candidatosCelosia(m) {
  const kk = 'celosia'; if (m._memo && m._memo.has(kk)) return m._memo.get(kk); const EN = encuentros(m), lista = [], otras = [], HO = new Set(arranquesHormigon(m).map(q => q.n)), R = { lista, otras }; if (m._memo) m._memo.set(kk, R); if (!EN.cercha.size) return R;
  const pil = tramosPilar(m), en = new Map(), iguales = (a, b) => JSON.stringify(a.b.sec) === JSON.stringify(b.b.sec);
  for (const b of m.barras) { if (m.largo(b) < TOL) continue; const e = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro); for (const [id, lado, d] of [[b.i, 0, e.x], [b.j, 1, V.mul(e.x, -1)]]) { if (!en.has(id)) en.set(id, []); en.get(id).push({ b, e, lado, d, tir: esTirante(b.sec) }); } }
  const cer = q => !q.tir && EN.cercha.has(q.b.pz) && !pil.has(q.b.id), dentro = b => m.pieza(b.id).bs.every(q => [q.i, q.j].every(i => en.get(i).some(cer)));
  // el montante que queda encima de un pilar cuenta como cercha, no como pilar
  const montante = q => !q.tir && pil.has(q.b.id) && dentro(q.b) && ((q.b.ri && q.b.rj) || en.get(q.b.i).concat(en.get(q.b.j)).some(r => cer(r) && iguales(r, q)) || !en.get(q.b.i).concat(en.get(q.b.j)).some(r => r.b.pz !== q.b.pz && pil.has(r.b.id)));
  for (const [id, l] of en) {
    const T0 = l.filter(q => cer(q) || montante(q)), info = EN.nudos.get(id), col = l.filter(q => pil.has(q.b.id) && !montante(q)), alPilar = !!info && info.modo !== 'ejes' && !info.cab && col.some(q => info.pasa.includes(q.b.id)); if (!T0.some(cer) || (T0.length < 2 && !alPilar)) continue; const fuera = por => otras.push({ n: id, por, bs: T0.map(q => q.b.id) }); if (HO.has(id)) { otras.push({ n: id, hor: true, por: POR_HOR, bs: T0.map(q => q.b.id) }); continue; } if (T0.some(q => q.b.sec.mat !== 'acero')) { fuera('hay barras que no son de acero'); continue; }
    const plano = P => { let r = null; P.forEach((a, i) => P.slice(i + 1).forEach(b => { const c = V.cross(a.d, b.d); if (V.len(c) < 0.05) return; const N = V.norm(c), n = T0.filter(q => Math.abs(V.dot(q.d, N)) < 0.05).length; if (!r || n > r.n) r = { N, n }; })); return r; }, pl0 = plano(T0), pl = pl0 || (alPilar ? plano([...T0, col[0]]) : null); if (!pl) continue;
    const N = pl.N, T = T0.filter(q => Math.abs(V.dot(q.d, N)) < 0.05); if (Math.abs(N[2]) > 0.9) continue; let porCol = '';
    if (alPilar && !l.some(q => q.tir && Math.abs(V.dot(q.d, N)) < 0.05)) { const L = nudoLateral(m, id, T, T0, col, N, info, l.filter(q => !T.includes(q)).map(q => q.b)); if (typeof L !== 'string') { lista.push(L); continue; } porCol = L; } if (!pl0) continue;
    if (col.some(q => q.d[2] > 0.8)) { fuera(`se unen a un pilar que sigue hacia arriba${porCol ? ', y ' + porCol : ''}`); continue; } if (l.some(q => q.tir && Math.abs(V.dot(q.d, N)) < 0.05)) { fuera('hay diagonales de tirante, que se verán con los cruces'); continue; }
    let h = V.norm(V.cross([0, 0, 1], N)); if (h[0] < -1e-6 || (Math.abs(h[0]) <= 1e-6 && h[1] < 0)) h = V.mul(h, -1); let up = V.cross(N, h); if (up[2] < 0) up = V.mul(up, -1); const yc = V.cross(h, up);
    // cordón: la línea recta que pasa; si no, dos barras iguales que hacen un quiebro; si no, la barra continua más horizontal, que acaba en el nudo
    const pasa = info ? info.pasa : [], art = q => q.lado ? q.b.rj : q.b.ri, par = []; T.forEach((a, i) => T.slice(i + 1).forEach(b => { const c = V.dot(a.d, b.d); if (c < -0.5 && (!art(a) && !art(b) || a.b.pz === b.b.pz || (info && info.cab && c < -0.9995)) && iguales(a, b)) par.push({ l: [a, b], c, r: c < -0.9995 ? 1 : 0, p: [a, b].every(q => pasa.includes(q.b.id)) ? 1 : 0 }); }));
    par.sort((a, b) => b.r - a.r || b.p - a.p || (a.r ? Math.abs(b.l[0].d[2]) < Math.abs(a.l[0].d[2]) ? 1 : -1 : a.c - b.c)); const rig = T.filter(q => !art(q)), solo = q => [Math.abs(V.dot(q.d, h)), propiedades(q.b.sec).A], P = par.length ? par[0].l : [(rig.length ? rig : T).reduce((a, b) => { const x = solo(a), y = solo(b); return y[0] > x[0] + 1e-6 || (y[0] > x[0] - 1e-6 && y[1] > x[1] + 1) ? b : a; })];
    const val = d => { const a = V.dot(d, h); return Math.abs(a) > 1e-3 ? a : V.dot(d, up); }; P.sort((a, b) => val(a.d) - val(b.d)); let t = P.length > 1 ? V.norm(V.sub(P[1].d, P[0].d)) : P[0].d; if (val(t) < 0) t = V.mul(t, -1); const th = [V.dot(t, h), V.dot(t, up)], s = V.add(V.mul(h, -th[1]), V.mul(up, th[0])), mi = q => miembroCel(m, q, t, s, yc);
    const br = T.filter(q => !P.includes(q)).map(mi); if (!br.length) continue; if (br.every(v => !v.art && v.sin > 0.98) && br.every(v => { const o = v.b.i === id ? v.b.j : v.b.i; return !en.get(o).some(q => cer(q) && Math.abs(V.dot(q.d, v.lado ? v.e.x : V.mul(v.e.x, -1))) > 0.1 && Math.abs(V.dot(q.d, v.e.x)) < 0.98); })) { fuera('los montantes son rígidos y no hay diagonales (Vierendeel)'); continue; }
    const J = { cel: true, id, O: m.pos(id), t, s, h, up, yc, zc: h, fr: 1, th, cor: P.map(mi), br: br.sort((a, b) => a.cot - b.cot), col: col.length > 0, suelta: col.length > 0 && col.every(art), apoyo: col.length > 0 || !!m.nudo(id).ap[2], fin: P.length === 1, quiebro: P.length > 1 ? Math.acos(Math.min(1, -V.dot(P[0].d, P[1].d))) * 180 / Math.PI : 0, otro: T.length < T0.length, ver: l.filter(q => !T.includes(q)).map(q => q.b), nom: P.map(q => 'B' + m.pieza(q.b.id).id) }; J.suelto = J.quiebro > 5 && ['L', '2L', 'U', '2U'].includes(J.cor[0].k); J.quebrado = J.quiebro > 5 && !J.suelto; /* con angulares y UPN, las dos mitades del cordón van sueltas a la cartela; los demás se unen a tope y la cartela va debajo */ J.nom = [...new Set(J.nom)].join(' y ');
    J.pd = porDirecta(J); J.pc = porCartela(J); const tubos = [J.cor[0], ...J.br].every(v => ['CHS', 'RHS', 'I'].includes(v.k)); if (J.pd && J.pc) { fuera(tubos ? J.pd : J.pc); continue; }
    J.agudo = J.br.some(v => v.k !== 'I' && v.sin < Math.sin(29.5 * Math.PI / 180)); J.auto = !J.pd && (!J.agudo || J.pc) ? 'dir' : J.pc ? 'dir' : 'car';
    if (info && info.cab) { const q = col.find(q => q.b.id === info.cab.col), C = q && (q.lado ? q.b.rj : q.b.ri) === 2 ? `el pilar ${POR_DESL}` : q && J.cor.some(v => v.b.id === info.cab.cor) ? datosCabeza(m, J, q) : 'el cordón que apoya en él no es el del nudo'; if (typeof C === 'string') porCol = C; else J.cab = C; } if (J.col && !J.cab) J.porCol = porCol || 'el nudo está puesto sin recortar'; lista.push(J);
  } for (const [id, info] of EN.nudos) if (info.cab && ![...lista.map(J => J.id), ...otras.map(o => o.n)].includes(id)) otras.push({ n: id, por: 'la cercha apoya en la cabeza del pilar, pero sus barras no forman ahí un nudo que se pueda comprobar', bs: info.pasa }); return R;
}
const nombreCorto = sec => nombreSeccion(sec).split(' · ')[0]; // sin la disposición de los dobles
/* De los ejes del nudo a los del dibujo (horizontal, vertical) y al espacio, en metros */
const aPlano = (J, [x, y]) => [x * J.th[0] - y * J.th[1], x * J.th[1] + y * J.th[0]], aEspacio = (J, [x, y], z = 0) => V.add(J.O, V.add(V.add(V.mul(J.t, x / 1000), V.mul(J.s, y / 1000)), V.mul(J.yc, z / 1000)));
const firmaCelosia = J => { const v = q => [q.b.sec, q.gir]; return JSON.stringify([Math.round(J.quiebro), J.fin, v(J.cor[0]), J.lat ? J.lados.map(L => Math.min(999, L.finC).toFixed(0)).sort() : J.cab ? [J.cab.b.sec, J.cab.gir] : 0, J.br.map(q => J.lat ? [...v(q), Math.round(q.cot * 50)] : [...v(q), Math.round(Math.abs(q.cot) * 50), q.lo.toFixed(0)]).map(q => JSON.stringify(q)).sort()]); }; // iguales aunque uno sea el simétrico del otro
/* Axiles de las barras y del cordón en todas las ELU; en el cordón, también el flector en el plano de la cercha */
const esfuerzosCelosia = (J, R) => J.lat ? esfuerzosLateral(J, R) : R.casos.filter(c => c.tipo === 'ELU').map(c => { const f = v => { const q = _alNudo(R, v.b, v.lado, c, 0); return { N: q.N, M: v.k === 'CHS' ? Math.hypot(q.My, q.Mz) : Math.abs(v.gir === 1 ? q.Mz : q.My) }; }; const z = { nombre: c.nombre, br: J.br.map(v => f(v).N), cor: J.cor.map(f) }; if (J.cab) { z.cab = esfuerzosCabeza(J, R, c); const q = J.cor[0], n = Math.min(1, Math.max(0, ...z.cor.map(k => (-k.N / q.A + k.M / q.W) / q.fy))); z.cab.forEach(x => { x.nc = n; }); } return z; });

/* ---------- Barras soldadas directamente al cordón ---------- */
const fyCel = f => f > 355 ? 0.9 * f : f; // 7.1.1(4)
/* Caras del cordón que miran a un lado f: una, o las dos mitades si hace un quiebro. nu: su perpendicular; e: su distancia al nudo */
const carasCordon = (J, f) => J.lat ? [{ nu: [0, f], e: J.ec }] : J.cor.length > 1 && J.quiebro > 0.5 ? J.cor.map(q => { const s = Math.sign(q.n[1] * f) || 1; return { nu: [s * q.n[0], s * q.n[1]], e: s > 0 ? q.hi : -q.lo }; }) : [{ nu: [0, f], e: J.cor[0].u[0] * f > 0 ? J.cor[0].hi : -J.cor[0].lo }];
/* Distancia, a lo largo de la barra, desde el cruce de ejes hasta la cara del cordón, a w de su eje y a z del plano. En un cordón redondo la cara baja hacia los lados */
const hastaCordon = (J, v, ex, w, z = 0) => Math.max(...carasCordon(J, v.cara).map(k => ((J.cor[0].k === 'CHS' ? Math.sqrt(Math.max(0, k.e * k.e - z * z)) : k.e) + ex * Math.abs(k.nu[1]) - w * (v.n[0] * k.nu[0] + v.n[1] * k.nu[1])) / Math.max(0.08, v.u[0] * k.nu[0] + v.u[1] * k.nu[1])));
/* Huella de cada barra en la cara del cordón y separación o solape entre las contiguas. ex: excentricidad, + si los ejes se cruzan más allá del eje del cordón */
function geoDirecta(J, ex) {
  const c = J.cor[0], H = J.br.map(v => { const [a, b] = [v.lo, v.hi].map(w => hastaCordon(J, v, ex, w) * v.u[0] + w * v.n[0]).sort((p, q) => p - q); return { x: (a + b) / 2, p: b - a, x0: a, x1: b }; }), pares = [];
  for (const f of [1, -1]) { const L = J.br.map((v, i) => i).filter(i => J.br[i].cara === f).sort((a, b) => H[a].x - H[b].x); for (let k = 1; k < L.length; k++) {
    const [i, j] = [L[k - 1], L[k]], a = J.br[i], b = J.br[j], g = H[j].x0 - H[i].x1, r = a.B - b.B || a.t * a.fy - b.t * b.fy || b.sin - a.sin || j - i, [pas, mon] = r >= 0 ? [i, j] : [j, i]; // pas: la que llega entera; mon: la que se monta sobre ella
    pares.push({ i, j, cara: f, g, pas, mon, lam: Math.max(0, -g / H[mon].p * 100), be: (a.B + b.B + a.h + b.h) / (4 * c.B) });
  } } return { H, pares };
}
/* Motivo por el que una separación no vale, o '' */
function malPar(J, q) {
  const c = J.cor[0], a = J.br[q.i], b = J.br[q.j], n = `${a.nombre} y ${b.nombre}`, m = J.br[q.mon], p = J.br[q.pas];
  if (q.g >= 0) { if (q.g < a.t + b.t - 0.05) return `${n} quedan a ${_fx(q.g, 0)} mm, y para soldarlas hacen falta ${_fx(a.t + b.t, 0)} mm`; if (c.k === 'RHS' && q.g / c.B < 0.5 * (1 - q.be) - 1e-3) return `${n} quedan a ${_fx(q.g, 0)} mm, y sobre este cordón hacen falta ${_fx(0.5 * (1 - q.be) * c.B, 0)} mm`; return ''; }
  if (a.k === 'I' || b.k === 'I') return `${n} se pisan ${_fx(-q.g, 0)} mm, y los perfiles en I no se pueden montar uno sobre otro`; if (q.lam < 24.95) return `${n} se pisan solo un ${_fx(q.lam, 0)} %, y hace falta un 25 % o separarlas`; if (q.lam > 100.05) return `${m.nombre} queda montada por completo sobre ${p.nombre}`; if (m.B / p.B < 0.75 - 1e-3) return `${m.nombre} es demasiado estrecha para montarla sobre ${p.nombre}`; return '';
}
/* Límites de aplicación de las tablas 7.1, 7.8 y 7.20: textos de los que no se cumplen */
function rangoDirecta(J, G, tr) {
  const c = J.cor[0], L = [], f = (x, d = 1) => _fx(x, d), q = c.q, cls = v => claseAcero(v.d, v.A * v.fy).cl, X = new Set(J.br.map(v => v.cara)).size > 1; if (c.k !== 'I' && c.t > 25) L.push('el cordón tiene más de 25 mm de pared');
  for (const v of [c, ...J.br]) if (v.k !== 'I' && v.t < 2.5) L.push(`${v === c ? 'el cordón' : v.nombre} tiene la pared de ${f(v.t)} mm, y el mínimo son 2,5`);
  if (c.k === 'CHS') { const r = c.h / c.t, mx = X ? 40 : 50; if (r < 10 || r > mx) L.push(`d/t del cordón = ${f(r)}, fuera de 10 a ${mx}`); if (cls(c) > 2) L.push('el cordón es de clase 3 o 4'); }
  if (c.k === 'RHS') { if (c.B / c.t > 35 || c.h / c.t > 35) L.push(`b/t o h/t del cordón = ${f(Math.max(c.B, c.h) / c.t)} > 35`); if (c.h / c.B < 0.5 || c.h / c.B > 2) L.push(`h/b del cordón = ${f(c.h / c.B, 2)}, fuera de 0,5 a 2`); if (cls(c) > 2) L.push('el cordón es de clase 3 o 4'); }
  if (c.k === 'I') { const dw = q.h - 2 * q.tf - 2 * q.r; if (dw > 400) L.push(`el alma del cordón mide ${f(dw, 0)} mm entre acuerdos, más de 400`); if (dw / q.tw > 38 * c.d.eps) L.push('el alma del cordón es de clase 3 o 4 a compresión'); }
  J.br.forEach((v, i) => {
    const n = v.nombre, be = v.B / c.B, mont = G.pares.some(p => p.g < 0 && (p.i === i || p.j === i)), k = !mont && G.pares.some(p => p.g >= 0 && (p.i === i || p.j === i)); if (v.sin < Math.sin((v.k === 'I' ? 9.5 : 29.5) * Math.PI / 180)) L.push(`${n} forma ${f(Math.asin(v.sin) * 180 / Math.PI, 0)}° con el cordón, menos de ${v.k === 'I' ? 10 : 30}°`);
    if (v.k === 'I') { if (cls(v) > 3) L.push(`${n} es de clase 4 a compresión`); return; } if (tr[i] && cls(v) > 2) L.push(`${n} es de clase 3 o 4 a compresión`);
    if (v.k === 'CHS') { const r = v.h / v.t; if (r > 50 || (c.k === 'CHS' && r < 10)) L.push(`d/t de ${n} = ${f(r)}, fuera de ${c.k === 'CHS' ? '10 a ' : ''}50`); if (c.k === 'CHS' && be < 0.2) L.push(`${n} es muy estrecha para el cordón (d/d0 = ${f(be, 2)} < 0,2)`); if (c.k === 'RHS' && (be < 0.4 || be > 0.8)) L.push(`d/b0 de ${n} = ${f(be, 2)}, fuera de 0,4 a 0,8`); }
    else { if (Math.max(v.B, v.h) / v.t > 35) L.push(`b/t o h/t de ${n} = ${f(Math.max(v.B, v.h) / v.t)} > 35`); if (v.h / v.B < 0.5 || v.h / v.B > 2) L.push(`h/b de ${n} = ${f(v.h / v.B, 2)}, fuera de 0,5 a 2`); if (c.k === 'RHS') { const mn = k ? Math.max(0.35, 0.1 + 0.01 * c.B / c.t) : 0.25; if (be < mn - 1e-3) L.push(`${n} es muy estrecha para el cordón (b/b0 = ${f(be, 2)} < ${f(mn, 2)})`); } }
  }); return L;
}
/* 5.1.5(5): dentro de estos límites el momento de la excentricidad no afecta al nudo. En un cordón en I se admite algo más, porque el cordón se comprueba entero con ese momento */
const limExc = c => [-0.55 * c.h, (c.k === 'I' ? 0.55 : 0.25) * c.h];
const _alfaCorte = (g, t) => Math.sqrt(1 / (1 + 4 * g * g / (3 * t * t)));
function evaluarDirecta(J, D, Fz) {
  const { pon, fin, avisos } = _listaCel(), c = J.cor[0], q = c.q, G = D.G, f0 = fyCel(c.fy), t0 = c.k === 'I' ? q.tf : c.t, ga = c.B / (2 * t0), ex = D.ex, tr = J.br.map((_, i) => Fz.some(z => z.br[i] < -1)), cir = v => v.k === 'CHS' && c.k === 'RHS' ? Math.PI / 4 : 1, N = J.br.map(v => v.nombre), fyi = J.br.map(v => fyCel(v.fy));
  const malos = G.pares.map(p => malPar(J, p)).filter(Boolean), lim = limExc(c), L = rangoDirecta(J, G, tr); if (ex < lim[0] - 0.5 || ex > lim[1] + 0.5) malos.push(`la excentricidad de ${_fx(ex, 0)} mm se sale de los límites, de ${_fx(lim[0], 0)} a ${_fx(lim[1], 0)} mm`);
  pon('hue', 'Cordón', 'Separación entre barras', 'EN 1993-1-8 7.1.2 y 5.1.5', malos.length ? 9.99 : 0, () => malos.length ? malos.join('; ') : G.pares.length ? G.pares.map(p => `${N[p.i]} y ${N[p.j]}: ${p.g >= 0 ? `${_fx(p.g, 0)} mm libres` : `${N[p.mon]} montada un ${_fx(p.lam, 0)} % sobre ${N[p.pas]}`}`).join('; ') : 'una sola barra', '', '');
  pon('ran', 'Cordón', 'Límites de aplicación', `EN 1993-1-8 tabla ${c.k === 'CHS' ? '7.1' : c.k === 'RHS' ? '7.8' : '7.20'}`, L.length ? 9.99 : 0, () => L.length ? L.join('; ') : 'proporciones, clases y ángulos dentro de lo que admiten las fórmulas', '', 'cord');
  // datos que no dependen de la combinación
  const A0 = c.A, W0 = c.W, bep = J.br.map(v => Math.min(v.B, 10 * t0 / c.B * v.B)), bef = J.br.map((v, i) => Math.min(v.B, 10 * t0 / c.B * (f0 * t0) / (fyi[i] * v.t) * v.B)), caras = [1, -1].map(f => J.br.map((v, i) => i).filter(i => J.br[i].cara === f)).filter(l => l.length), hs = (v, i) => Math.sqrt(1 / v.sin) * 3.46 * (c.h / t0 - 2) / (Math.PI * Math.sqrt(E_AC / f0));
  const parDe = i => G.pares.filter(p => p.i === i || p.j === i), wR = D.G.pares.map(p => c.k === 'RHS' && p.g / c.B > 1.5 * (1 - p.be) && p.g > J.br[p.i].t + J.br[p.j].t), bIr = J.br.map((v, i) => { if (v.k !== 'I') return 0; const p = v.q; return Math.min(q.tw + 2 * q.r + 7 * Math.min(1, q.tf / p.tf * f0 / fyi[i]) * q.tf, p.b, q.b); });
  const Avw = g => c.k === 'RHS' ? (2 * c.h + _alfaCorte(g, t0) * c.B) * t0 : A0 - (2 - _alfaCorte(g, t0)) * q.b * q.tf + (q.tw + 2 * q.r) * q.tf, sinA = c.k === 'RHS' ? 2 * c.h * t0 : A0 - 2 * q.b * q.tf + (q.tw + 2 * q.r) * q.tf;
  if (ex) avisos.add(`Los ejes de las barras se cruzan a ${_fx(Math.abs(ex), 0)} mm del eje del cordón, ${ex > 0 ? 'más allá de él' : 'antes de llegar a él'}: así ${G.pares.some(p => p.g < 0) ? 'se montan lo necesario' : 'queda sitio entre ellas'}. El momento que provoca se cuenta en el cordón.`);
  for (const z of Fz) {
    const Ne = z.br, dN = J.br.reduce((s, v, i) => s + Ne[i] * v.u[0], 0), Me = Math.abs(ex * dN) * (J.fin ? 1 : 0.5), sg = z.cor.map(k => (-k.N / A0 + (k.M + Me) / W0) / f0), n = Math.max(...sg), np = J.fin ? (z.cor[0].M + Me) / W0 / f0 : Math.min(...z.cor.map(k => -k.N)) / A0 / f0 + Math.max(...z.cor.map(k => k.M + Me)) / W0 / f0;
    const kn = be => n > 0 ? Math.max(0.01, Math.min(1, 1.3 - 0.4 * n / be)) : 1, kp = np > 0 ? Math.max(0.01, 1 - 0.3 * np * (1 + np)) : 1, S = caras.map(l => { const P = l.map(i => Ne[i] * J.br[i].sin), T = P.reduce((s, x) => s + Math.max(0, x), 0), K = P.reduce((s, x) => s + Math.max(0, -x), 0); return { l, P, T, K, net: T - K }; }), X = S.length > 1 ? S[0].net * S[1].net > 0 ? Math.min(Math.abs(S[0].net), Math.abs(S[1].net)) : 0 : J.apoyo ? Math.abs(S[0].net) : 0; // el apoyo aprieta el cordón por la cara de enfrente
    if (ex) { const k = z.cor.reduce((a, b) => { const v = x => Math.abs(x.N) / (A0 * c.fy) + (x.M + Me) / (c.Wp * c.fy); return v(b) > v(a) ? b : a; }), e = (Math.abs(k.N) / (A0 * c.fy) + (k.M + Me) / (c.Wp * c.fy)) * GM0_AC; pon('cex', 'Cordón', 'Cordón con la excentricidad del nudo', 'EN 1993-1-8 5.1.5(5)', e, () => `N = ${_ekN(k.N)} y M = ${_ekNm(k.M)} + ${_ekNm(Me)} por la excentricidad`, z.nombre, 'cord'); }
    for (const { l, P, T, K, net } of S) {
      const pk = Math.min(T, K), pares = G.pares.filter(p => l.includes(p.i)), solape = pares.some(p => p.g < 0), lejos = pares.some(p => wR[G.pares.indexOf(p)]), parte = l.map((i, a) => { const own = P[a] > 0 ? T : K, opp = P[a] > 0 ? K : T, k = lejos || own < 1 ? 0 : Math.min(1, opp / own), x = Math.abs(net) > 1 ? (1 - k) * Math.min(1, X / Math.abs(net)) : 0; return { k, x, y: 1 - k - x }; });
      // cara o sección del cordón: componentes perpendiculares equilibradas entre barras (K) más las que no (T, Y o X)
      if (c.k !== 'I') {
        const bm = l.reduce((s, i) => s + J.br[i].B + J.br[i].h, 0) / (2 * l.length * c.B), cm = l.reduce((s, i) => s + cir(J.br[i]), 0) / l.length; let RK;
        if (c.k === 'CHS') { const g = Math.max(...pares.map(p => p.g), -1e9), kg = ga ** 0.2 * (1 + 0.024 * ga ** 1.2 / (1 + Math.exp(Math.min(50, 0.5 * g / t0 - 1.33)))), comp = l.filter((i, a) => P[a] < 0), d1 = l.length > 2 ? bm * c.B : comp.length ? J.br[comp[0]].B : J.br[l[0]].B; RK = kg * kp * f0 * t0 * t0 * (1.8 + 10.2 * d1 / c.B) / GM5_AC; }
        else RK = 8.9 * kn(bm) * f0 * t0 * t0 * Math.sqrt(ga) * bm * cm / GM5_AC;
        const RY = (i, x) => { // resistencia perpendicular de una sola barra: en T o Y, o en X
          const v = J.br[i], be = v.B / c.B, si = v.sin, fc = cir(v); if (c.k === 'CHS') return (x ? 5.2 / (1 - 0.81 * be) : ga ** 0.2 * (2.8 + 14.2 * be * be)) * kp * f0 * t0 * t0 / GM5_AC;
          const cara = b => kn(b) * f0 * t0 * t0 / (1 - b) * (2 * v.h / c.B / si + 4 * Math.sqrt(1 - b)) * fc / GM5_AC, ch = chiAc(hs(v), 'c'), fb = Ne[i] > 0 ? f0 : x ? 0.8 * ch * f0 * si : ch * f0, lado = kn(1) * fb * t0 * (2 * v.h / si + 10 * t0) * fc / GM5_AC; return be <= 0.85 ? cara(be) : cara(0.85) + (lado - cara(0.85)) * (be - 0.85) / 0.15;
        };
        const ry = l.map((i, a) => { const r = Math.abs(P[a]), p = parte[a]; return (p.y > 1e-6 ? r * p.y / RY(i, false) : 0) + (p.x > 1e-6 ? r * p.x / RY(i, true) : 0); }), suel = lejos ? Math.max(...ry) : ry.reduce((a, b) => a + b, 0), eK = !lejos && !(solape && c.k === 'RHS') ? pk / RK : 0, be = Math.max(...l.map(i => J.br[i].B / c.B)), nom = l.map(i => N[i]).join(', ').replace(/, ([^,]*)$/, ' y $1');
        pon('cara', 'Cordón', c.k === 'CHS' ? 'Plastificación del cordón' : be > 0.85 && eK < suel ? 'Cara y paredes laterales del cordón' : 'Cara del cordón', `EN 1993-1-8 tabla ${c.k === 'CHS' ? '7.2' : eK < suel ? '7.11' : '7.12'}`, eK + suel, () => `${nom}: ${[eK > 1e-4 ? `${_ekN(pk)} perpendiculares al cordón que se equilibran entre ellas, de ${_ekN(RK)} (${_fx(eK * 100, 0)} %)` : '', suel > 1e-4 ? `${_ekN(lejos ? Math.max(...P.map(Math.abs)) : Math.abs(net))} que ${lejos ? 'lleva cada una por su cuenta, por estar muy separadas' : 'recibe solo el cordón'} (${_fx(suel * 100, 0)} %)` : ''].filter(Boolean).join(' y ') || 'sin carga'}; ${c.k === 'CHS' ? `kp = ${_fx(kp, 2)}` : `kn = ${_fx(kn(bm), 2)}`}`, z.nombre, 'cord');
      }
      l.forEach((i, a) => {
        const v = J.br[i], be = v.B / c.B, si = v.sin, Na = Math.abs(Ne[i]), fc = cir(v), p = parte[a], zo = 'bar' + i, com = z.nombre, n = N[i]; if (Na < 1) return;
        const mezcla = (RK, RY) => Na * (p.k / RK + (1 - p.k) / RY), txt = e => `${n}: ${_ekN(Na)} de ${_ekN(Na / Math.max(e, 1e-9))}`;
        if (c.k === 'CHS') { if (v.B <= c.B - 2 * t0) { const R = f0 / Math.sqrt(3) * t0 * Math.PI * v.B * (1 + si) / (2 * si * si) / GM5_AC; pon('punz', 'Cordón', 'Punzonamiento del cordón', 'EN 1993-1-8 tabla 7.2', Na / R, () => txt(Na / R), com, zo); } }
        else if (c.k === 'RHS') {
          const libre = !parDe(i).some(q => q.g < 0); if (libre) {
            const w = f0 * t0 / Math.sqrt(3) / si * fc / GM5_AC, tp = be <= 1 - 1 / ga + 1e-9, e = mezcla(tp ? w * (2 * v.h / si + v.B + bep[i]) : Infinity, tp && be >= 0.85 ? w * (2 * v.h / si + 2 * bep[i]) : Infinity); if (e > 0) pon('punz', 'Cordón', 'Punzonamiento del cordón', 'EN 1993-1-8 tablas 7.11 y 7.12', e, () => txt(e), com, zo);
            const r = fyi[i] * v.t * fc / GM5_AC, e2 = mezcla(r * (2 * v.h - 4 * v.t + v.B + bef[i]), be >= 0.85 ? r * (2 * v.h - 4 * v.t + 2 * bef[i]) : Infinity); if (e2 > 0) pon('efic', 'Barras', 'Ancho eficaz de la barra', 'EN 1993-1-8 tablas 7.11 y 7.12', e2, () => `${txt(e2)}, con ${_fx(bef[i], 0)} de ${_fx(v.B, 0)} mm eficaces`, com, zo);
          }
        } else {
          const bw = Math.min(v.h / si + 5 * (q.tf + q.r), 2 * v.t + 10 * (q.tf + q.r)), R = f0 * q.tw * bw / si / GM5_AC; pon('alma', 'Cordón', 'Alma del cordón', 'EN 1993-1-8 tabla 7.21', Na / R, () => `${txt(Na / R)}, en ${_fx(bw, 0)} mm de alma`, com, zo);
          if (v.k === 'I') { const s = v.q, k = bIr[i], Rb = fyi[i] * (2 * s.tf * k + (s.h - 2 * s.tf) * s.tw) / GM5_AC; pon('efic', 'Barras', 'Ancho eficaz de la barra', 'EN 1993-1-8 4.10 y tabla 7.21, por analogía', Na / Rb, () => `${txt(Na / Rb)}, con ${_fx(k, 0)} de ${_fx(s.b, 0)} mm eficaces en cada ala`, com, zo); }
          else if (!parDe(i).some(q => q.g < 0)) { const g = parDe(i), exento = g.length && p.k > 0.8 && g.every(w => { const o = J.br[w.i === i ? w.j : w.i], b = (v.B + o.B) / (2 * c.B); return w.g / q.tf <= 20 - 28 * b && b <= 1 - 0.03 * ga && v.B / o.B >= 0.75 && v.B / o.B <= 1.33; }); if (!exento) { const pe = Math.min(q.tw + 2 * q.r + 7 * q.tf * f0 / fyi[i], v.k === 'CHS' ? Math.PI * (v.h - v.t) / 2 : v.B + v.h - 2 * v.t), Rb = 2 * fyi[i] * v.t * pe / GM5_AC; pon('efic', 'Barras', 'Ancho eficaz de la barra', 'EN 1993-1-8 tabla 7.21', Na / Rb, () => `${txt(Na / Rb)}, con ${_fx(2 * pe, 0)} mm de perímetro eficaz`, com, zo); } }
        }
      });
      // el cordón en la separación entre dos barras: cortante, y axil con ese cortante
      if (c.k !== 'CHS') pares.forEach(p => {
        if (p.g < 0 || Math.min(Math.abs(Ne[p.i]), Math.abs(Ne[p.j])) < 1 || Ne[p.i] * Ne[p.j] > 0) return; const izq = l.filter(i => G.H[i].x <= G.H[p.i].x + 1e-6), der = l.filter(i => !izq.includes(i)), sP = L => Math.abs(L.reduce((s, i) => s + P[l.indexOf(i)], 0)), Vg = Math.max(sP(izq), sP(der)), red = [p.i, p.j].some(i => J.br[i].k !== 'RHS'), Av = red ? sinA : Avw(p.g), Vp = f0 * Av / Math.sqrt(3), e = Vg / (Vp / GM5_AC);
        pon('cort', 'Cordón', 'Cordón a cortante entre las barras', `EN 1993-1-8 tabla ${c.k === 'I' ? '7.21' : '7.12'}`, e, () => `V = ${_ekN(Vg)} ≤ ${_ekN(Vp / GM5_AC)} entre ${N[p.i]} y ${N[p.j]}`, z.nombre, 'cord');
        const Ng = Math.max(...(J.fin ? [[J.cor[0].u[0] > 0 ? der : izq, 0]] : [[izq, 0], [der, 1]]).map(([L, k]) => { const s = J.cor[k].u[0]; return Math.abs(z.cor[k].N + s * L.reduce((x, i) => x + Ne[i] * J.br[i].u[0], 0)); })), rv = Math.sqrt(Math.max(0, 1 - Math.min(1, e * GM0_AC / GM5_AC) ** 2)), R0 = ((A0 - Av) * f0 + Av * f0 * rv) / GM5_AC; pon('ngap', 'Cordón', 'Cordón a axil y cortante entre las barras', `EN 1993-1-8 tabla ${c.k === 'I' ? '7.21' : '7.12'}`, Ng / Math.max(1, R0), () => `N = ${_ekN(Ng)} ≤ ${_ekN(R0)}`, z.nombre, 'cord');
      });
      // una barra montada sobre otra
      if (c.k !== 'CHS') pares.forEach(p => {
        if (p.g >= 0) return; const v = J.br[p.mon], w = J.br[p.pas], fi = fyi[p.mon], fj = fyi[p.pas], co = v.k === 'CHS' ? Math.PI / 4 : 1, b0 = c.k === 'I' ? Math.min(v.B, q.tw + 2 * q.r + 7 * q.tf * f0 / fi) : bef[p.mon], bo = Math.min(v.B, 10 * w.t / w.B * (fj * w.t) / (fi * v.t) * v.B), la = p.lam, R = fi * v.t * ((la < 80 ? b0 : v.B) + bo + (la < 50 ? 2 * v.h * la / 50 : 2 * v.h) - 4 * v.t) * co / GM5_AC, Rj = R * w.A * fj / (v.A * fi), a = Math.abs(Ne[p.mon]) / R, b = Math.abs(Ne[p.pas]) / Rj;
        pon('mont', 'Barras', 'Barras montadas una sobre otra', `EN 1993-1-8 tabla ${c.k === 'I' ? '7.21' : '7.10'}`, Math.max(a, b), () => a >= b ? `${v.nombre}: ${_ekN(Math.abs(Ne[p.mon]))} ≤ ${_ekN(R)}, montada un ${_fx(la, 0)} %` : `${w.nombre}: ${_ekN(Math.abs(Ne[p.pas]))} ≤ ${_ekN(Rj)}`, z.nombre, 'bar' + (a >= b ? p.mon : p.pas));
      });
    }
  }
  G.pares.forEach(p => { if (p.g < 0 && p.lam > 60.5) avisos.add(`${N[p.mon]} va montada más de un 60 % sobre ${N[p.pas]}: suelda también la parte de ${N[p.pas]} que queda tapada, o habría que comprobar el conjunto a cortante contra el cordón (7.1.2(6)).`); });
  J.br.forEach(v => { if (v.k === 'I' && v.sin < Math.sin(59.5 * Math.PI / 180) && !D.so) avisos.add(`${v.nombre} llega con menos de 60°: en el lado del ángulo cerrado el cordón cuenta como penetración parcial (4.3.2.1(3)). Bisela esa ala${v.sin < 0.5 ? ' y suéldala a tope' : ''}.`); });
  if (!D.so) J.br.forEach((v, i) => pon('sold', 'Soldaduras', 'Cordón que resiste tanto como la barra', 'EN 1993-1-8 7.3.1(4)', D.areq[i] / D.ag[i], () => `${v.nombre}: garganta ${_fx(D.ag[i], 1)} mm ≥ ${_fx(D.areq[i], 1)} mm en todo su contorno`, '', 'sol' + i));
  J.br.forEach((v, i) => { if (v.k === 'I' && bIr[i] < v.fy / v.fu * v.q.b - 0.05) pon('bmin', 'Barras', 'Ancho eficaz mínimo sin rigidizar el cordón', 'EN 1993-1-8 4.10(3)', v.fy / v.fu * v.q.b / bIr[i], () => `${v.nombre}: ${_fx(bIr[i], 0)} mm ≥ ${_fx(v.fy / v.fu * v.q.b, 0)} mm`, '', 'bar' + i); });
  if (J.quiebro > 0.5) avisos.add(`El cordón hace un quiebro de ${_fx(J.quiebro, 0)}°: une sus dos mitades a tope con penetración completa. Las barras se comprueban como si llegaran a un cordón recto.`); _avisosCel(J, D, avisos); return fin();
}
/* Lista de comprobaciones de un nudo, con la peor combinación de cada una */
function _listaCel(req = []) {
  const Q = new Map(), zonas = {}, avisos = new Set(), REQ = new Set([...req, 'hue', 'ran', 'sold', 'bmin', 'csep', 'cgar', 'clon', 'cimp']);
  const pon = (id, grupo, nombre, ref, eta, val, comb, zona) => { if (!(eta <= 9.99)) eta = 9.99; const req = REQ.has(id); if (zona && (!req || eta > 1.0001) && !(zonas[zona] >= eta)) zonas[zona] = eta; const a = Q.get(id); if (!a || eta > a.eta) Q.set(id, { id, grupo, nombre, ref, eta, val: val(), comb, req }); };
  const fin = () => { const comp = [...Q.values()], w = comp.filter(c => !c.req || c.eta > 1.0001).reduce((a, b) => !a || b.eta > a.eta ? b : a, null); return { comp, manda: w, eta: w ? w.eta : 0, cumple: comp.every(c => c.eta <= 1.0001), zonas, avisos: [...avisos] }; }; return { pon, fin, avisos, Q };
}
/* Lo que el cordón sigue más allá del nudo cuando acaba en él, para que la unión le quepa entera */
function vueloCel(J, D) { if (J.lat) return J.fin ? J.finC : 0; if (!J.fin) return 0; const f = Math.sign(J.cor[0].u[0]), G = D.G, sobre = J.cab ? J.cab.fin : 0 /* ya llega al borde del pilar */; return Math.max(sobre, D.ti === 'car' ? J.suelto ? 0 : Math.max(0, f > 0 ? -G.x0 : G.x1) : Math.max(0, ...G.H.map(h => 10 + (f > 0 ? -h.x0 : h.x1)))); }
function _avisosCel(J, D, avisos) {
  if (J.fin && !J.lat) { const w = vueloCel(J, D), v = J.cab && w < J.cab.fin + 1 ? 0 : Math.ceil(w / 5) * 5, tubo = ['CHS', 'RHS'].includes(J.cor[0].k); if (v || tubo || !J.cab) avisos.add(`El cordón ${J.nom} termina en este nudo${v ? `: prolóngalo ${v} mm más allá de su eje para que quepa la unión${tubo ? ', y cierra su extremo con una tapa' : ''}` : tubo ? ': cierra su extremo con una tapa' : ''}.`); } if (J.apoyo && !J.conCab) avisos.add(J.porCol ? `Aquí apoya la cercha, y su unión con el pilar no se comprueba: ${J.porCol}.` : 'Aquí apoya la cercha. La unión con su apoyo no se comprueba.'); if (J.otro) avisos.add('Llegan también barras de otra cercha en otro plano, que aquí no se cuentan.');
  if (J.lat) { if (J.br.some(v => !v.art)) avisos.add('Alguna barra llega rígida al pilar: su unión lleva también ese momento. Si la cercha solo descansa en él, articula ahí el extremo de la barra.'); } else if (J.br.some(v => !v.art)) avisos.add('Alguna barra está unida rígidamente en el modelo. Se comprueba solo con su axil: los momentos secundarios se pueden despreciar en cerchas trianguladas con barras esbeltas (5.1.5).');
}
/* Excentricidades que se prueban: primero las que dejan separación, de menor a mayor, y luego las que montan una barra sobre otra */
function candidatasEx(J) {
  if (new Set(J.br.map(v => v.cara)).size > 1) return [0]; const h = J.cor[0].h, L = [0], paso = h > 250 ? 10 : 5; for (let e = paso; e <= 0.55 * h + 0.01; e += paso) { if (e <= limExc(J.cor[0])[1] + 0.01) L.push(e); L.push(-e); }
  const v = L.map(ex => ({ ex, G: geoDirecta(J, ex) })).filter(({ G }) => G.pares.every(p => !malPar(J, p))), g = v.filter(({ G }) => G.pares.every(p => p.g >= 0)); return [...g, ...v.filter(q => !g.includes(q) && q.G.pares.every(p => p.lam <= 60)), ...v.filter(q => q.G.pares.some(p => p.lam > 60))].map(q => q.ex);
}
function dimensionarDirecta(J, Fz, u) {
  const c = J.cor[0], D0 = { ti: 'dir', so: u.so || '' }; D0.areq = J.br.map(v => { const fw = _debil({ fu: v.fu, bw: aceroPl(v.b.sec.grado, v.t).bw }, { fu: c.fu, bw: aceroPl(c.b.sec.grado, c.t).bw }).fw; return (v.k === 'I' ? 0.5 : 1) * Math.SQRT2 * v.fy * v.t / (GM0_AC * fw); }); D0.ag = J.br.map((v, i) => D0.so ? 0 : u.ag || Math.max(3, _mm5(D0.areq[i])));
  const L = Number.isFinite(u.ex) ? [u.ex] : candidatasEx(J); if (!L.length) L.push(0); let mejor = null; for (const ex of L) { const D = { ...D0, ex, G: geoDirecta(J, ex) }, e = evaluarDirecta(J, D, Fz); if (e.cumple) return { J, D, ...e }; if (!mejor || e.eta < mejor.e.eta - 1e-6) mejor = { D, e }; } return { J, D: mejor.D, ...mejor.e };
}

/* ---------- Nudos con cartela ---------- */
const _cruz2 = (a, b) => a[0] * b[1] - a[1] * b[0], DOBLE_CEL = ['2L', '2U'];
function envolvente(P) {
  // redondeados: dos puntos en la misma vertical tienen que ordenarse por su altura, no por el último decimal
  const L = P.map(p => p.map(v => Math.round(v * 1e6) / 1e6)).sort((a, b) => a[0] - b[0] || a[1] - b[1]), m = l => { const o = []; for (const p of l) { while (o.length > 1 && _cruz2([o[o.length - 1][0] - o[o.length - 2][0], o[o.length - 1][1] - o[o.length - 2][1]], [p[0] - o[o.length - 1][0], p[1] - o[o.length - 1][1]]) <= 1e-6) o.pop(); o.push(p); } o.pop(); return o; }; return [...m(L), ...m(L.reverse())];
}
/* Distancia entre dos polígonos convexos (negativa si se pisan), por ejes separadores */
function separacion(P, Q) {
  let r = -Infinity; for (const [A, B] of [[P, Q], [Q, P]]) A.forEach((a, i) => { const b = A[(i + 1) % A.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-9) return; let n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; const g = [A.reduce((s, p) => s + p[0], 0) / A.length, A.reduce((s, p) => s + p[1], 0) / A.length]; if (n[0] * (g[0] - a[0]) + n[1] * (g[1] - a[1]) > 0) n = [-n[0], -n[1]]; r = Math.max(r, Math.min(...B.map(p => n[0] * (p[0] - a[0]) + n[1] * (p[1] - a[1])))); }); return r;
}
/* Del punto p, en la dirección d, hasta salir del polígono convexo P */
function hastaBorde(P, p, d) { let r = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], e = [b[0] - a[0], b[1] - a[1]], k = _cruz2(d, e); if (Math.abs(k) < 1e-9) return; const w = [a[0] - p[0], a[1] - p[1]], s = _cruz2(w, e) / k, v = _cruz2(w, d) / k; if (v >= -1e-6 && v <= 1 + 1e-6) r = Math.max(r, s); }); return r; }
/* Colocación: cada barra se aparta del cordón y de las demás, y la cartela las envuelve. L: solape de cada barra, lg: largo pedido */
function geoCartela(J, L, tp, lg = 0) {
  const hc = HOLG_CEL[0] + (J.fondo || 0), hb = HOLG_CEL[1], c = J.cor[0], todas = J.suelto ? [...J.cor, ...J.br] : J.br, cy = J.lat ? [-J.ec, J.ec] : c.u[0] > 0 ? [c.lo, c.hi] : [-c.hi, -c.lo], solapa = !J.suelto && ['L', '2L', 'U', '2U'].includes(c.k), pt = (v, s, w) => [s * v.u[0] + w * v.n[0], s * v.u[1] + w * v.n[1]], G = { cy, solapa, B: [], todas };
  // caras del cordón que mira cada barra: con un quiebro, las dos mitades a la vez
  const caras2 = f => J.suelto ? [] : carasCordon(J, f), yBorde = (f, x) => f * Math.max(...caras2(f).map(k => (k.e - k.nu[0] * x) / Math.abs(k.nu[1])));
  const orden = todas.map((v, i) => i).sort((a, b) => (J.suelto && (b < 2) - (a < 2)) || todas[b].sin - todas[a].sin || a - b), puestas = [];
  for (const i of orden) {
    const v = todas[i], K = caras2(v.cara).map(k => ({ ...k, un: Math.max(0.08, v.u[0] * k.nu[0] + v.u[1] * k.nu[1]) })), borde = w => J.suelto ? hc / 2 : Math.max(0, ...K.map(k => (k.e + hc - w * (v.n[0] * k.nu[0] + v.n[1] * k.nu[1])) / k.un)), sesgo = !J.suelto && v.sin < 0.5; let s = Math.max(borde(v.lo), borde(v.hi));
    const rec = m => { const a = sesgo ? borde(v.lo) + s - Math.max(borde(v.lo), borde(v.hi)) : s, b = sesgo ? borde(v.hi) + s - Math.max(borde(v.lo), borde(v.hi)) : s; return [pt(v, a, v.lo - m), pt(v, s + L[i], v.lo - m), pt(v, s + L[i], v.hi + m), pt(v, b, v.hi + m)]; };
    for (let k = 0; k < 1500 && puestas.some(q => separacion(q, rec(0)) < hb); k++) s += 2; puestas.push(rec(0)); G.B[i] = { v, s, L: L[i], pol: rec(0), marg: rec(10), sesgo, K };
  }
  const P = G.B.flatMap(q => q.marg); if (!J.suelto) {
    // base sobre el cordón: lo que ocupan las barras en su arranque, y al menos lo que pide la soldadura. Si el cordón acaba aquí, no lo sobrepasa
    let xs = G.B.flatMap(q => [q.marg[0][0], q.marg[3][0], 0]), x0 = Math.min(...xs), x1 = Math.max(...xs); const f = J.fin ? Math.sign(c.u[0]) : 0; if (J.nap) { x0 = Math.min(x0, J.nap[0]); x1 = Math.max(x1, J.nap[1]); } G.vuelo = J.lat ? J.finC : Math.max(50, c.h / 2, J.nap && f ? -f * J.nap[f > 0 ? 0 : 1] : 0); if (f > 0) x0 = Math.max(x0, -G.vuelo); if (f < 0) x1 = Math.min(x1, G.vuelo);
    const falta = Math.max(0, Math.max(lg, J.lmin || 0) - (x1 - x0)); if (falta) { if (f > 0) x1 += falta; else if (f < 0) x0 -= falta; else { x0 -= falta / 2; x1 += falta / 2; } } G.x0 = x0; G.x1 = x1; G.lg = x1 - x0; G.xc = (x0 + x1) / 2; const caras = [...new Set(J.br.map(v => v.cara))];
    G.yb = solapa ? [caras.includes(1) ? cy[0] - (caras.length > 1 ? 0 : 10) : cy[0], caras.includes(-1) ? cy[1] + (caras.length > 1 ? 0 : 10) : cy[1]] : [yBorde(caras[0], x0), yBorde(caras[0], x1)]; if (solapa) { for (const x of [x0, x1]) for (const y of G.yb) P.push([x, y]); if (J.nap) P.push([x0, cy[0] - J.nap[2]], [x1, cy[0] - J.nap[2]]); /* baja hasta la chapa en que apoya */ } else { G.borde = (J.quebrado && x0 < -1 && x1 > 1 ? [x0, 0, x1] : [x0, x1]).map(x => [x, yBorde(caras[0], x)]); P.push(...G.borde); }
  }
  G.pol = envolvente(P); if (!J.suelto && !solapa) { const K = caras2(J.br[0].cara); G.pol = envolvente(G.pol.filter(p => K.every(k => p[0] * k.nu[0] + p[1] * k.nu[1] >= k.e - 0.01))); }
  // fuera del plano: la cartela, centrada con perfiles dobles, tubos y cordones en I o en T; con perfiles simples, contra la espalda del cordón
  const sim = v => v.k === 'L' || v.k === 'U', r = !J.suelto ? c : todas.find(sim) || c; G.yg = sim(r) && !todas.some(v => DOBLE_CEL.includes(v.k)) ? -r.sb * (r.cb + tp / 2) : 0; G.des = [...todas, ...(J.suelto ? [] : J.cor)].map(v => sim(v) ? G.yg + v.sb * (tp / 2 + v.cb) : G.yg); if (!J.suelto && sim(c)) G.des = G.des.map((x, i) => i < todas.length ? x : 0); return G;
}
function medidasCartela2(J, Fz, u, gen, tp, fl, fg) {
  const c = J.cor[0], ac = gen.ac || c.b.sec.grado, S = aceroPl(ac, tp), todas = J.suelto ? [...J.cor, ...J.br] : J.br, Nx = todas.map((v, i) => Math.max(0, ...Fz.map(z => Math.abs(J.suelto ? i < 2 ? z.cor[i].N : z.br[i - 2] : z.br[i])))), D = { ti: 'car', tp, ac, S, todas, u };
  D.b = todas.map((v, i) => { const fw = _debil({ fu: v.fu, bw: aceroPl(v.b.sec.grado, v.t).bw }, S).fw, mx = Math.max(3, Math.floor(1.4 * Math.min(v.t, tp)) / 2), nh = ['L', 'U'].includes(v.k) ? 1 : 2, F = Nx[i] / nh * Math.max(v.hi, -v.lo) / v.h, pide = a => F / (a * fw / Math.sqrt(3)) + 2 * a; let a = u.ag || Math.min(mx, 5); if (!u.ag && pide(a) > Math.max(2 * v.h, 150)) a = mx; return { fw, nh, mx, a, L: u.ls || multiplo(Math.max(v.h, 40, 6 * a, pide(a)) * fl, 10) }; });
  D.G = geoCartela(J, D.b.map(q => q.L), tp); if (!J.suelto) { D.G = geoCartela(J, D.b.map(q => q.L), tp, u.lg || multiplo(D.G.lg * fg, 10)); D.lg = D.G.lg; const tc = c.k === 'T' || c.k === 'I' ? c.d.tw : c.t; D.fwc = _debil({ fu: c.fu, bw: aceroPl(c.b.sec.grado, c.t).bw }, S).fw; D.mxc = Math.max(3, Math.floor(1.4 * Math.min(tp, J.te ? J.te.tp : c.k === 'I' && !J.alma ? c.q.tf : tc)) / 2); D.alma = c.k === 'T' && Math.sign(V.dot(c.e.z, J.s)) !== J.br[0].cara; D.acf = u.ac || 0; } return D;
}
function evaluarCartela(J, D, Fz) {
  const { pon, fin, avisos } = _listaCel(), c = J.cor[0], G = D.G, tp = D.tp, fp = D.S.fy, f0 = fp / GM0_AC, i0 = tp / Math.sqrt(12), T30 = Math.tan(Math.PI / 6), dob = [...D.todas, ...(J.suelto ? [] : J.cor)].filter(v => DOBLE_CEL.includes(v.k));
  if (dob.length) { const sp = [...new Set(dob.map(v => v.b.sec.doble.sep || 0))], mal = sp.filter(s => s < tp - 0.05 || s > tp + 2.05); pon('csep', 'Cartela', 'La cartela cabe entre los perfiles dobles', 'Constructivo', mal.length ? 9.99 : 0, () => mal.length ? `los perfiles están a ${mal.map(s => _fx(s, 1)).join(' y ')} mm y la cartela es de ${_fx(tp, 1)} mm: ponles esa separación en su sección` : `${sp.map(s => _fx(s, 1)).join(' y ')} mm entre perfiles, cartela de ${_fx(tp, 1)} mm`, '', 'cart'); }
  const datos = D.todas.map((v, i) => { // sección eficaz de la cartela en el arranque de cada barra
    const g = G.B[i], p0 = [g.s * v.u[0], g.s * v.u[1]], a = Math.min(v.hi + g.L * T30, hastaBorde(G.pol, p0, v.n)), b = Math.min(-v.lo + g.L * T30, hastaBorde(G.pol, p0, [-v.n[0], -v.n[1]])), be = a + b, l = w => J.suelto ? g.s : Math.max(0, Math.min(...g.K.map(k => g.sesgo ? (HOLG_CEL[0] + (J.fondo || 0)) / k.un : ((p0[0] + w * v.n[0]) * k.nu[0] + (p0[1] + w * v.n[1]) * k.nu[1] - k.e) / k.un))), Lc = (l(0) + l(a) + l(-b)) / 3, x = chiAc(1.2 * Lc / i0 / (Math.PI * Math.sqrt(E_AC / fp)), 'c'); return { a, b, be, Lc, NR: be * tp * f0, x, Nb: x * be * tp * fp / GM1_AC };
  }); D.wh = datos;
  const angular = (v, N, z, zo) => { // 4.13: el angular se cuenta como centrado si, unido por el ala menor, se le resta lo que sobra de la mayor
    if (v.k !== 'L' && v.k !== '2L') return; const o = v.gir === 1 || (v.k === '2L' && v.b.sec.doble.disp === 'espaldaC') ? [v.q.b, v.q.h] : [v.q.h, v.q.b], Na = Math.abs(N); if (o[0] > o[1] - 0.1 || Na < 1) return;
    const Ae = (v.k === '2L' ? 2 : 1) * (2 * o[0] - v.q.t) * v.q.t, NR = Ae * v.fy / GM0_AC; pon('cang', 'Barras', 'Angular soldado por el ala menor', 'EN 1993-1-8 4.13', Na / NR, () => `${v.nombre}: ${_ekN(Na)} ≤ ${_ekN(NR)}, con un área eficaz de ${_fx(Ae / 100, 1)} cm²`, z.nombre, zo);
  };
  D.todas.forEach((v, i) => {
    const w = D.b[i], g = datos[i], n = v.nombre, zo = 'bar' + i, L = w.L, lef = Math.max(1, L - 2 * w.a) * Math.min(1, 1.2 - 0.2 * L / (150 * w.a)), pe = Math.max(v.hi, -v.lo) / v.h;
    if (w.a > Math.max(3, 0.7 * Math.min(v.t, tp)) + 0.05) pon('cgar', 'Soldaduras', 'Garganta máxima', 'CTE DB SE-A 8.6.2', w.a / (0.7 * Math.min(v.t, tp)), () => `${n}: ${_fx(w.a, 1)} mm ≤ 0,7·t = ${_fx(0.7 * Math.min(v.t, tp), 1)} mm`, '', 'sol' + i); pon('clon', 'Soldaduras', 'Solape mínimo de las barras', 'EN 1993-1-8 4.5.1(2)', Math.max(v.h, 30, 6 * w.a) / L, () => `${n}: ${_fx(L, 0)} mm ≥ su ancho, ${_fx(v.h, 0)} mm`, '', 'sol' + i);
    for (const z of Fz) {
      const N = J.suelto ? i < 2 ? z.cor[i].N : z.br[i - 2] : z.br[i], x = z.vm ? z.vm[i] : null, Mx = x ? Math.abs(x.M - x.V * (G.B[i].s + L / 2)) : 0 /* junto al pilar cuentan también el cortante y el momento de la barra */, Na = Math.abs(N) + (x ? 6 * Mx / g.be : 0); if (Na < 1) continue; const F = x ? (Math.hypot(N, x.V) * pe + Mx / v.h) / w.nh : Na / w.nh * pe, R = w.a * lef * w.fw / Math.sqrt(3);
      pon('csol', 'Soldaduras', 'Barras a la cartela', 'EN 1993-1-8 4.5.3.3', F / R, () => `${n}: ${_ekN(F)} en el cordón más cargado${Math.abs(v.hi + v.lo) > 1 ? ', el del vértice,' : ''} de ${_fx(L, 0)} mm y garganta ${_fx(w.a, 1)} ≤ ${_ekN(R)}`, z.nombre, 'sol' + i);
      pon('cwhi', 'Cartela', 'Cartela en el arranque de las barras', 'Ancho eficaz de Whitmore', Na / g.NR, () => `${n}: ${_ekN(Na)} ≤ ${_ekN(g.NR)}, con ${_fx(g.be, 0)} × ${_fx(tp, 1)} mm`, z.nombre, 'cart'); if (N < 0) pon('cpan', 'Cartela', 'Pandeo de la cartela', 'EN 1993-1-1 6.3.1, con el método de Thornton', Na / g.Nb, () => `${n}: ${_ekN(Na)} ≤ ${_ekN(g.Nb)}, con ${_fx(g.Lc, 0)} mm libres hasta ${J.suelto ? 'el nudo' : J.lat ? 'el pilar' : 'el cordón'} (χ = ${_fx(g.x, 2)})`, z.nombre, 'cart');
      angular(v, N, z, zo);
      if (v.k === 'U') { const e = v.cb + tp / 2, Wb = v.d.Iz / v.cb, Wl = v.d.Iz / (v.B - v.cb), si = Na / v.A * Math.max(1 + v.A * e / Wb, Math.abs(1 - v.A * e / Wl)); pon('cexc', 'Barras', 'Excentricidad de la barra respecto a la cartela', 'EN 1993-1-1 6.2.1', si / v.fy * GM0_AC, () => `${n}: el eje de la UPN queda a ${_fx(e, 0)} mm de la cartela; σ = ${_fx(si, 0)} ≤ ${_fx(v.fy / GM0_AC, 0)} MPa`, z.nombre, zo); }
      if ((v.k === 'CHS' || v.k === 'RHS') && N > 0) { const xb = v.k === 'CHS' ? v.h / Math.PI : (v.B ** 2 + 2 * v.B * v.h) / (4 * (v.B + v.h)), U = v.k === 'CHS' && L >= 1.3 * v.h ? 1 : Math.max(0.1, 1 - xb / L), An = v.A - 2 * v.t * (tp + 2), NR = 0.9 * U * An * v.fu / GM2_AC; pon('cran', 'Barras', 'Tubo en el fondo de la ranura', 'EN 1993-1-1 6.2.3, y U de AISC 360 tabla D3.1', N / NR, () => `${n}: ${_ekN(N)} ≤ ${_ekN(NR)}, con ${_fx(An / 100, 1)} cm² netos y U = ${_fx(U, 2)}`, z.nombre, zo); }
    }
  });
  if (J.lat) baseLateral(J, D, Fz, pon, avisos); else if (!J.suelto) {
    const Lg = G.lg, [y0, y1] = G.cy, dos = DOBLE_CEL.includes(c.k) ? 2 : 1, caras = [...new Set(J.br.map(v => v.cara))], ym = G.solapa ? 0 : J.quebrado ? (G.yb[0] + G.yb[1]) / 4 + (J.br[0].cara > 0 ? y1 : y0) / 2 : G.yb[0], ys = G.solapa ? [y0, y1] : [ym, ym], /* con un quiebro, la soldadura se toma recta a su altura media */ yG = (ys[0] + ys[1]) / 2, dy = (ys[1] - ys[0]) / 2, nl = G.solapa ? 2 * dos : 2, Lt = nl * Lg, Ip = nl * (Lg ** 3 / 12 + Lg * dy * dy);
    const suma = (z, f) => J.br.reduce((s, v, i) => !f || v.cara === f ? [s[0] + z.br[i] * v.u[0], s[1] + z.br[i] * v.u[1]] : s, [0, 0]), qmax = R => { const M = -G.xc * R[1] + yG * R[0]; return Math.max(...[-1, 1].flatMap(a => [-1, 1].map(b => Math.hypot(R[0] / Lt - M * b * dy / Ip, R[1] / Lt + M * a * Lg / 2 / Ip)))); };
    const q = Math.max(0, ...Fz.map(z => qmax(suma(z)))), fv = D.fwc / Math.sqrt(3); D.acc = D.alma ? 0 : D.acf || Math.min(D.mxc, Math.max(3, _mm5(q / fv))); if (D.acc > D.mxc + 0.05) pon('cgar', 'Soldaduras', 'Garganta máxima', 'CTE DB SE-A 8.6.2', D.acc / D.mxc, () => `cartela al cordón: ${_fx(D.acc, 1)} mm ≤ ${_fx(D.mxc, 1)} mm`, '', 'solc');
    for (const z of Fz) {
      const R = suma(z), qm = qmax(R); if (!D.alma) pon('ccor', 'Soldaduras', 'Cartela al cordón', 'EN 1993-1-8 4.5.3.3', qm / (D.acc * fv), () => `garganta ${_fx(D.acc, 1)} mm, ${nl} cordones de ${_fx(Lg, 0)} mm: ${_ekN(Math.abs(R[0]))} a lo largo del cordón y ${_ekN(Math.abs(R[1]))} perpendiculares`, z.nombre, 'solc');
      for (const f of caras) { const r = suma(z, f), y = f > 0 ? y1 : y0, M = Math.abs(-G.xc * r[1] + y * r[0]), t = D.alma ? Math.min(tp, c.d.tw) : tp, fl = D.alma ? Math.min(f0, c.fy / GM0_AC) : f0, s = Math.abs(r[1]) / (Lg * t) + 6 * M / (Lg * Lg * t), ta = Math.abs(r[0]) / (Lg * t), e = Math.sqrt(s * s + 3 * ta * ta) / fl; pon('csec', 'Cartela', D.alma ? 'Cartela y alma del cordón, en su unión' : 'Cartela junto al cordón', 'EN 1993-1-1 6.2.1(5)', e, () => `σ = ${_fx(s, 0)} y τ = ${_fx(ta, 0)} MPa en ${_fx(Lg, 0)} × ${_fx(t, 1)} mm`, z.nombre, 'cart');
        if (c.k === 'CHS' || c.k === 'RHS') {
          const fc = fyCel(c.fy), n = Math.max(...z.cor.map(k => (-k.N / c.A + k.M / c.W) / fc)), np = (J.fin ? 0 : Math.min(...z.cor.map(k => -k.N)) / c.A / fc) + Math.max(...z.cor.map(k => k.M)) / c.W / fc, t0 = c.t; let NR, MR; if (c.k === 'CHS') { const kp = np > 0 ? Math.max(0.01, 1 - 0.3 * np * (1 + np)) : 1; NR = 5 * kp * fc * t0 * t0 * (1 + 0.25 * Math.min(4, Lg / c.B)) / GM5_AC; MR = Lg * NR; } else { const be = tp / c.B, km = n > 0 ? Math.max(0.01, Math.min(1, 1.3 - 0.4 * n / be)) : 1, et = Lg / c.B; NR = km * fc * t0 * t0 * (2 * et + 4 * Math.sqrt(1 - be)) / GM5_AC; MR = km * fc * t0 * t0 * Lg * (1 / (2 * et) + 2 / Math.sqrt(1 - be) + et / (1 - be)) / GM5_AC; }
          pon('cpar', 'Cordón', 'Pared del tubo bajo la cartela', `EN 1993-1-8 tabla ${c.k === 'CHS' ? '7.3' : '7.13 y, por analogía, 7.14'}`, Math.abs(r[1]) / NR + M / MR, () => `${_ekN(Math.abs(r[1]))} de ${_ekN(NR)} y ${_ekNm(M)} de ${_ekNm(MR)}`, z.nombre, 'cord'); pon('cpun', 'Cordón', 'Punzonamiento del tubo por la cartela', 'EN 1993-1-8 tabla 7.3', s * tp / (2 * t0 * fc / Math.sqrt(3) / GM5_AC), () => `${_fx(s * tp, 0)} N/mm ≤ ${_fx(2 * t0 * fc / Math.sqrt(3), 0)} N/mm`, z.nombre, 'cord');
        }
        if (c.k === 'I') { const k = c.q, Lb = Lg + 5 * (k.tf + k.r), s2 = (Math.abs(r[1]) / Lb + 6 * M / (Lb * Lb)) / k.tw; pon('calc', 'Cordón', 'Alma del cordón bajo la cartela', 'EN 1993-1-8 6.2.6.2', s2 / c.fy * GM0_AC, () => `σ = ${_fx(s2, 0)} ≤ ${_fx(c.fy / GM0_AC, 0)} MPa`, z.nombre, 'cord'); }
      }
      if (J.fin) angular(c, z.cor[0].N, z, 'cord'); if (c.k === 'U' || (c.k === 'L' && !J.fin)) { const e = c.cb + tp / 2, Me = Math.abs(R[0]) * e * (J.fin ? 1 : 0.5), Wz = c.gir === 1 ? c.d.Wely : c.d.Welz, k = z.cor.reduce((a, b) => Math.abs(b.N) > Math.abs(a.N) ? b : a), si = Math.abs(k.N) / c.A + Me / Wz; pon('ccex', 'Cordón', 'Cordón doblado hacia el lado de la cartela', 'EN 1993-1-1 6.2.1', si / c.fy * GM0_AC, () => `la cartela queda a ${_fx(e, 0)} mm de su eje: N = ${_ekN(k.N)} y M = ${_ekNm(Me)}`, z.nombre, 'cord'); }
    }
    if (J.quebrado) avisos.add(`El cordón hace un quiebro de ${_fx(J.quiebro, 0)}°: une sus dos mitades a tope con penetración completa. La cartela se corta siguiendo ese ángulo.`);
    if (D.alma) avisos.add('La cartela prolonga el alma de la T: suéldala a tope con penetración completa.');
  } else if (J.suelto) avisos.add(`El cordón hace un quiebro de ${_fx(J.quiebro, 0)}°: sus dos mitades se sueldan a la cartela como las demás barras.`);
  const lados = [...D.todas, ...(J.suelto ? [] : J.cor)].filter(v => v.k === 'L' || v.k === 'U'); if (new Set(lados.map(v => v.sb)).size > 1) { const n = s => lados.filter(v => v.sb === s), p = n(1).length < n(-1).length ? n(1) : n(-1); avisos.add(`${[...new Set(p.map(v => v.nombre))].join(' y ')} ${p.length > 1 ? 'quedan' : 'queda'} al otro lado de la cartela que las demás barras. Si las quieres todas por el mismo lado, gírala 180°.`); }
  if (D.todas.some(v => v.k === 'L') || (!J.suelto && c.k === 'L')) avisos.add('Los angulares simples quedan a un lado de la cartela. Esa excentricidad se tiene en cuenta al comprobar cada barra, en su ficha de perfiles de acero.'); if (D.todas.some(v => v.k === 'CHS' || v.k === 'RHS')) avisos.add('Los tubos llevan una ranura para encajar en la cartela, con cuatro cordones cada uno. Cierra sus extremos.'); _avisosCel(J, D, avisos); return fin();
}
/* La más sencilla que cumple. Si no la hay por poco, se prueban también, con cada grosor, solapes y cartelas más largos: arreglan un tubo flojo en su ranura, una pared o un pandeo */
function dimensionarCartela(J, Fz, u, gen) {
  const r = cartelaSencilla(J, Fz, u, gen), otra = ['cran', 'cexc', 'ccex', 'cpar', 'cpun', 'cpan', 'cwhi', 'csec', 'csol', 'ccor', 'calc', 'cala', 'ccrt'], mal = e => e.comp.filter(q => q.eta > 1.0001); if (r.cumple || !mal(r).every(q => otra.includes(q.id) && q.eta < 1.3)) return r;
  const TP = grosoresCartela(J, u), prueba = (tp, fl, fg) => { const D = medidasCartela2(J, Fz, u, gen, tp, fl, fg); return { J, D, duro: r.duro, ...evaluarCartela(J, D, Fz) }; }, FL = u.ls ? [1] : [1, 1.3, 1.6, 2], x = prueba(TP[0], FL[FL.length - 1], 1); if (mal(x).some(q => ['cran', 'cexc', 'ccex'].includes(q.id))) return r; /* ni con la más fina y el solape más largo */
  for (const fg of u.lg || J.suelto || J.te ? [1] : [1, 1.25, 1.5, 2, 2.5, 3]) for (const fl of FL) for (const tp of TP) { const y = prueba(tp, fl, fg); if (y.cumple) return y; } return r;
}
const grosoresCartela = (J, u) => { const seps = [...J.br, ...J.cor].filter(v => DOBLE_CEL.includes(v.k)).map(v => v.b.sec.doble.sep || 0).filter(s => s >= 4), tmin = Math.max(6, Math.min(12, ...J.br.map(v => v.t))); return u.tp ? [u.tp] : seps.length ? [Math.min(...seps)] : ESP_UNI.filter(t => t >= tmin - 1e-9); };
function cartelaSencilla(J, Fz, u, gen) {
  const TP = grosoresCartela(J, u), propio = new Set(['csep', 'cang', 'cexc', 'cran', 'ccex', 'lhue', 'lnm', 'lco', 'lap', 'lin']), delPilar = ['calc', 'cala', 'ccrt', 'cpar'], duro = J.duro || new Set(), crece = ['cwhi', 'cpan', 'csec'], rojo = q => q.eta > 1.0001 && !propio.has(q.id), suma = l => l.reduce((s, q) => Math.max(s, q.eta) + 1e-3 * q.eta, 1.0001); let mejor = null, F = duro; // propio: no depende de la cartela. delPilar: lo arregla una cartela más larga, no más gruesa. duro: lo que ya se sabe que ninguna cartela arregla
  const da = () => ({ J, D: mejor.D, duro: F, ...mejor.e }), GF = u.lg || J.suelto || J.lmin /* el largo ya viene dado */ ? [[1]] : [[1, 1.25, 1.5], [2, 2.5, 3]];
  for (const FG of GF) { F = new Set(duro); const van = new Map(); let desde = 0; /* F: además, la garganta máxima y la soldadura de las barras, si llevan tres gruesos seguidos sin mejorar: las limita la barra. Lo demás se sigue arreglando. desde: lo que resiste la chapa crece, como mucho, con el cubo de su grosor; los que no pueden llegar no se prueban */
    for (const tp of TP) { if (tp < desde && tp !== TP[TP.length - 1]) continue; let sigue = true, solo = !!J.lat; const min = new Map();
      for (const fl of u.ls ? [1] : [1, 1.3, 1.6, 2]) for (const fg of FG) { if (!sigue) break; const D = medidasCartela2(J, Fz, u, gen, tp, fl, fg), e = evaluarCartela(J, D, Fz); if (e.cumple) return { J, D, ...e }; const mal = e.comp.filter(rojo), p = suma(mal), M = mal.filter(q => !F.has(q.id)); if (!mejor || p < mejor.p - 1e-6) mejor = { D, e, p }; if (!M.length) sigue = false; else if (solo && M.some(q => !delPilar.includes(q.id))) solo = false; for (const q of e.comp) min.set(q.id, Math.min(q.eta, min.get(q.id) ?? 1e9)); }
      if (!sigue && (F.size === duro.size || FG === GF[GF.length - 1])) return da(); if (!sigue || solo) break;
      for (const [id, x] of min) { const a = van.get(id) || { x: 1e9, n: 0 }; van.set(id, { x, n: x > a.x - 1e-3 ? a.n + 1 : 0 }); if (x > 1.01 && x < 9.9) { if ((id === 'cgar' || id === 'csol') && van.get(id).n > 1) F.add(id); else if (crece.includes(id)) desde = Math.max(desde, tp * Math.cbrt(x) - 0.01); } } } }
  return da();
}
function dimensionarCelosia(J, Fz, u, gen) {
  u = u || {}; if (J.lat) return dimensionarLateral(J, Fz, u, gen); if (J.cab) return dimensionarCabeza(J, Fz, u, gen); const ti = u.ti && !(u.ti === 'dir' ? J.pd : J.pc) ? u.ti : J.auto, r = ti === 'dir' ? dimensionarDirecta(J, Fz, u) : dimensionarCartela(J, Fz, u, gen); if (!u.ti && ti === 'dir' && !r.cumple && !J.pc && Fz.length) { const x = dimensionarCartela(J, Fz, u, gen); r.conCartela = x.cumple; } return r;
}
function comprobarCelosia(m, R) { const { lista, otras } = nudosCelosia(m), gen = validarUni(m.uni); return { otras, lista: lista.map(J => ({ id: J.id, ...dimensionarCelosia(J, esfuerzosCelosia(J, R), m.nudo(J.id).cel, gen) })) }; }
/* Piezas del nudo recortadas para dibujarlas. o: punto del que sale su eje; ini(w, z): dónde empieza, a w de su eje y a z del plano; fin: dónde se corta el dibujo; des: distancia al plano */
function piezasCel(r) {
  if (r.lados) { const P = partesCel(r).map(q => [q, piezasCel(q)]); return { br: P.flatMap(([q, z], k) => z.br.map(x => ({ ...x, r: q, parte: k }))), cor: P[0][1].cor.map((c, i) => ({ ...c, s: Math.max(...P.map(([, z]) => z.cor[i].s)), fin: Math.max(...P.map(([, z]) => z.cor[i].fin)) })) }; }
  const { J, D } = r, car = D.ti === 'car', G = D.G, c = J.cor[0], L = car ? D.todas : J.br, suelto = car && J.suelto;
  const br = L.map((v, i) => {
    const o = car ? [0, 0] : [0, -v.cara * D.ex]; let ini, sobre = () => null; if (car) { const p = G.B[i].pol, a = p[0][0] * v.u[0] + p[0][1] * v.u[1], b = p[3][0] * v.u[0] + p[3][1] * v.u[1]; ini = w => a + (b - a) * (w - v.lo) / v.h; } else {
      const cor = (w, z) => hastaCordon(J, v, D.ex, w, z), en = G.pares.filter(p => p.g < 0 && p.mon === i).map(p => { const q = J.br[p.pas], k = q.n[0] * v.u[0] + q.n[1] * v.u[1], sg = Math.sign(k); return { q, sg, s: (w, z) => (Math.abs(z) > q.B / 2 ? -1e9 : q.k === 'CHS' ? Math.sqrt(Math.max(0, q.h * q.h / 4 - z * z)) : q.h / 2) / Math.abs(k) - w * (v.n[0] * q.n[0] + v.n[1] * q.n[1]) / k }; });
      ini = (w, z = 0) => Math.max(cor(w, z), ...en.map(e => e.s(w, z))); sobre = (w, z = 0) => en.find(e => e.s(w, z) > cor(w, z)) || null;
    } return { v, i, o, ini, sobre, s: car ? G.B[i].s + G.B[i].L : ini(0), fin: car ? G.B[i].s + G.B[i].L + Math.max(0.7 * G.B[i].L, 1.3 * v.h, 70) : ini(0) + Math.max(1.8 * v.h, 1.1 * c.h, 130), des: car ? G.des[i] : 0, zonas: ['bar' + i] };
  }), mx = Math.max(...br.map(z => z.fin)); br.forEach(z => { z.fin = Math.max(z.s + 5, Math.min(Math.max(z.fin, 0.7 * mx), 0.92 * z.v.L)); });
  const lado = f => car ? f > 0 ? G.x1 : -G.x0 : Math.max(...G.H.map(h => f > 0 ? h.x1 : -h.x0)); return { br, cor: suelto ? [] : J.cor.map((v, k) => { const s = Math.max(0, lado(Math.sign(v.u[0]))) / Math.abs(v.u[0]); return { v, i: k, o: [0, 0], ini: J.fin ? () => -vueloCel(J, D) : w => -w * v.n[0] / v.u[0], sobre: () => null, s, fin: Math.min(s + Math.max(0.7 * v.h, 90), Math.max(0.92 * v.L, s + 5)), des: car ? G.des[L.length + k] : 0, zonas: ['cord'] }; }) };
}
/* Cartela en el modelo general, como prisma {B, h} en metros */
const solidosCelosia = r => r.lados ? partesCel(r).flatMap(solidosCelosia) : r.D.ti === 'car' ? [{ B: r.D.G.pol.map(p => aEspacio(r.J, p, r.D.G.yg - r.D.tp / 2)), h: V.mul(r.J.yc, r.D.tp / 1000) }] : [];
