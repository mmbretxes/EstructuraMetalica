/* Uniones de vigas en I o en H al ala o al alma de un pilar en I o en H (EN 1993-1-8, método de los componentes; Código Estructural, Anejo 26): soldadas o, en las alas, atornilladas con una chapa de testa (testa.js).
   En la misma lista van las cumbreras y los empalmes de vigas (empalmes.js), con J.emp: una unión sin pilar.
   Cada ala de la viga lleva F = M/z ± N/2, con z entre ejes de alas; el alma lleva el cortante. Unidades: N, mm y MPa.
   Ejes del nudo: x según el alma del pilar (su eje z local), t hacia arriba por su eje, con origen en el nudo.
   J.vigas son las que llegan a las alas; J.alma, las perpendiculares, que llegan al alma; J.ver, las que solo se dibujan (articuladas o de otro perfil).
   n.uni guarda lo que fija el usuario en un nudo; lo que falta lo propone el programa */
'use strict';
const UNI_DEF = () => ({ tras: 1, ac: '', vig: 'sol', art: 'sol', rig: 'sol', emp: 'sol', cer: 'sol' }); // cer: cómo se unen las cerchas a los pilares en que apoyan; rig: cómo se unen las vigas rígidas a las alas del pilar; emp: las cumbreras y los empalmes; tras: 1 pórtico traslacional (rígida si S ≥ 25·EI/L), 0 arriostrado (8·EI/L); ac: acero de las chapas ('' el del pilar); vig: cómo se unen las viguetas a su jácena
const validarUni = u => ({ tras: u && u.tras === 0 ? 0 : 1, ac: u && ACERO_PLACA[u.ac] ? u.ac : '', vig: u && TIPOS_VIG[u.vig] ? u.vig : 'sol', art: u && TIPOS_VIG[u.art] ? u.art : 'sol', rig: u && TIPOS_RIG[u.rig] ? u.rig : 'sol', emp: u && TIPOS_RIG[u.emp] ? u.emp : 'sol', cer: u && TIPOS_CER[u.cer] ? u.cer : 'sol' });
const ESP_UNI = [6, 8, 10, 12, 15, 20, 25, 30, 40];
const RANGO_UNI = { tr: [5, 60], wt: [4, 40], dt: [5, 60], af: [3, 30], aw: [3, 30], ar: [3, 30], pf: [3, 30], pw: [3, 30], tm: [5, 60] };
/* rs, ri: chapas de continuidad arriba y abajo (0 o 1); wp: chapas de refuerzo del alma (0, 1 o 2); dg: rigidizador diagonal (0 o 1); rp: chapas en la viga, en la punta de la cartela (0 o 1); tr, wt, dt: sus grosores;
   sa: 'tope' si las alas van a tope con penetración completa; af, aw, ar: gargantas de las alas, del alma y de las chapas; pf, pw: de las alas y del alma de las vigas perpendiculares;
   ti: 'sol' o 'tes', soldada o con chapa de testa, y los datos de esa chapa (RANGO_TES); cm y tm: chapa intermedia de un empalme soldado (0 o 1) y su grosor */
function validarUnionNudo(u) {
  if (!u || typeof u !== 'object') return null; const o = {}; for (const k of ['rs', 'ri', 'dg', 'rp', 'cm']) if (u[k] === 0 || u[k] === 1) o[k] = u[k];
  if ([0, 1, 2].includes(u.wp)) o.wp = u.wp; if (u.sa === 'tope') o.sa = u.sa; for (const [k, [a, b]] of Object.entries(RANGO_UNI)) if (Number.isFinite(u[k]) && u[k] >= a && u[k] <= b) o[k] = u[k];
  validarTesta(u, o); return Object.keys(o).length ? o : null;
}

/* ---------- Geometría ---------- */
/* Una viga vista de frente en el nudo id: por dónde llega a una cara que está a x0 mm del eje. n: normal a esa cara; otro: a lo largo de ella; up: hacia arriba */
function caraViga(m, b, id, n, otro, up, x0) {
  const lado = b.i === id ? 0 : 1, f = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), v = V.mul(f.x, lado ? -1 : 1), s = Math.sign(V.dot(v, n)), co = Math.abs(V.dot(v, n)), o = V.mul(encuentros(m).desf.get(b.id) || [0, 0, 0], 1000), tan = V.dot(v, up) / co, te = V.dot(o, up) + (x0 - s * V.dot(o, n)) * tan, xo = V.dot(o, otro);
  const pol = geometriaSeccion(b.sec, 4).map(g => g.ext.map(([y, w]) => [xo + y * V.dot(f.y, otro) + w * V.dot(f.z, otro), te + (y * V.dot(f.y, up) + w * V.dot(f.z, up)) / co])), ts = pol.flat().map(q => q[1]); return { b, lado, enr: enraseDe(m, b), s, co, tan, te, xo, pol, sup: Math.max(...ts), inf: Math.min(...ts), zs: Math.sign(V.dot(f.z, up)), nombre: 'B' + m.pieza(b.id).id };
}
/* La misma, con lo que hace falta para calcularla */
function datosViga(m, w) { const d = datosAcero(w.b.sec), h = d.q.h / w.co, tf = d.q.tf / w.co; return { ...w, d, h, tf, tfi: tf, z: h - tf, sup: w.te + h / 2, inf: w.te - h / 2, inf0: w.te - h / 2, L: luzViga(m, w.b, w.lado) * 1000 }; }
/* Nudos con unión calculable y número de encuentros de acero de otro tipo: {lista: [J], otras: [{n, b, por}]} */
function nudosUnion(m) {
  const k = 'nudosUnion'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const EN = encuentros(m), lista = [], otras = [], HO = new Set(arranquesHormigon(m).map(q => q.n)), /* lo que llega a hormigón va aparte */ C = candidatosCelosia(m), cel = new Map([...C.lista.map(J => [J.id, { col: J.col && !J.suelta, bs: new Set([...J.cor, ...J.br].map(v => v.b.id)) }]), ...C.otras.map(o => [o.n, { col: true, bs: new Set(o.bs) }])]); // las barras de una cercha van aparte
  const VG = nudosViga(m); VG.hechas = new Set(VG.lista.flatMap(J => J.v.map(v => v.b.id + '/' + v.lado))); // las que llegan a otra viga se comprueban aparte, y las articuladas a un pilar también
  const AR = nudosArticulados(m);
  for (const [id, info] of EN.nudos) {
    const eje = b => ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), hacia = b => V.mul(eje(b).x, b.i === id ? 1 : -1), P = [...(info.cab ? [info.cab.col] : []), ...info.pasa, ...(info.inglete ? [info.inglete] : [])].map(q => m.barra(q)), cort = info.cortadas.map(([q, c]) => ({ b: m.barra(q), c })).filter(q => q.b.sec.mat === 'acero' && !(info.cab && info.cab.col === q.b.id));
    const ab = P.find(b => hacia(b)[2] < -0.8), ar = P.find(b => hacia(b)[2] > 0.8), base = ab || ar, vigas = [], alma = [], ver = [], ce = cel.get(id), fuera = (b, por) => { const k = b.id + '/' + (b.i === id ? 0 : 1); if ((!ce || !ce.bs.has(b.id)) && !AR.hechas.has(k)) otras.push({ n: id, b: b.id, ...(HO.has(id) ? { hor: true, por: POR_HOR } : { por: AR.por.get(k) || por }) }); };
    for (const i of info.cortas || []) if (m.barra(i).sec.mat === 'acero') fuera(m.barra(i), 'tiene ahí un tramo demasiado corto: la barra a la que llega ocupa casi la mitad, o más');
    if (info.modo === 'ejes') { const L = m.barras.filter(b => (b.i === id || b.j === id) && b.sec.mat === 'acero' && !esTirante(b.sec)); if (L.some(b => Math.abs(hacia(b)[2]) > 0.8)) L.filter(b => Math.abs(hacia(b)[2]) <= 0.8).forEach(b => fuera(b, 'llega a un nudo puesto sin recortar, y así no se comprueba')); continue; }
    if (ce && !ce.col) { cort.forEach(q => fuera(q.b, 'llega a un nudo de cercha')); continue; }
    if (info.cab) for (const q of cort.filter(q => info.cab.alto.includes(q.b.id) || EN.cercha.has(q.b.pz))) { fuera(q.b, info.cab.alto.includes(q.b.id) ? 'llega al cordón de la cercha, por encima de la cabeza del pilar' : 'llega al cordón de otra cercha, encima del pilar'); cort.splice(cort.indexOf(q), 1); }
    if (!base || base.sec.mat !== 'acero') { cort.forEach(q => { const k = q.b.id + '/' + (q.b.i === id ? 0 : 1); if (!VG.hechas.has(k)) fuera(q.b, base ? 'el pilar no es de acero' : VG.por.get(k) || 'no llega a un pilar'); }); continue; }
    if (!FAM_I.includes(base.sec.tipo) || base.sec.doble) { cort.forEach(q => fuera(q.b, 'el pilar no es un perfil en I o en H simple')); continue; }
    const e = eje(base), up = V.mul(e.x, Math.sign(e.x[2])), zc = e.z, d = datosAcero(base.sec), H = d.q.h, fr = Math.sign(V.dot(e.y, V.cross(zc, up))) || 1; // fr: lado del alma que se ve de frente en el alzado
    for (const { b, c } of cort) {
      const lado = b.i === id ? 0 : 1, f = eje(b), v = hacia(b), al = Math.abs(V.dot(v, e.y)) > 0.7, n = al ? e.y : zc, otro = al ? zc : e.y, s = Math.sign(V.dot(v, n)), co = Math.abs(V.dot(v, n)), recta = co >= 0.9659 && Math.abs(V.dot(v, otro)) <= 0.05;
      const por = (lado ? b.rj : b.ri) === 2 ? POR_DESL : (lado ? b.rj : b.ri) ? 'es articulada' : !FAM_I.includes(b.sec.tipo) || b.sec.doble ? 'la viga no es un perfil en I o en H simple' : Math.abs(v[2]) > 0.8 ? 'es un pilar' : !recta ? 'llega en ángulo' : Math.abs(V.dot(f.y, otro)) < 0.98 ? 'la viga está girada' : '', L = al ? alma : vigas, rep = L.some(w => w.s === s) ? 'hay dos vigas en la misma cara' : '';
      if (por || rep) fuera(b, por || rep); if (rep || (por && (!recta || Math.abs(v[2]) > 0.8))) continue;
      // nivel de su eje en la cara del ala o del alma, y su sección vista de frente: [[x, t]]
      const w = { ...caraViga(m, b, id, n, otro, up, (al ? d.q.tw : H) / 2), al, cara: c, dentro: al && c * 1000 < d.q.b / 4, por }; if (por) { ver.push(w); continue; }
      L.push(datosViga(m, w)); if (!al && cartelaDe(b, lado)) ponerCartela(m, L[L.length - 1], cartelaDe(b, lado));
    }
    if (!vigas.length && !alma.length) continue;
    // otro: de dónde a dónde llega, según zc, el tramo de arriba si es de otro perfil. El pilar en cada punto x del alma: altura a la que acaba (fin), o Infinity si sigue igual hacia arriba; a la que empieza (ini), o -Infinity si viene de abajo; y hasta la que su cara es plana (cara), que con el pilar quebrado es el corte entre los dos tramos
    const O = m.pos(id), sigue = ab && ar && (info.inglete || JSON.stringify([ab.sec, ab.giro]) === JSON.stringify([ar.sec, ar.giro])), corte = b => { const q = corteDe(m, b, b.i === id ? 0 : 1); return x => q && Math.abs(V.dot(q.n, up)) > 0.1 ? -V.dot(q.n, V.sub(V.add(O, V.mul(zc, x / 1000)), q.p)) / V.dot(q.n, up) * 1000 - (info.cab ? info.cab.baja : 0) : 0; };
    const fin = !ar ? corte(ab) : sigue || !ab ? () => Infinity : () => (info.empalme || 0) * 1000, ini = ab ? () => -Infinity : corte(ar), cara = info.inglete && ab && ar ? corte(ab) : fin;
    const dq = info.inglete && ab && ar ? hacia(ar) : null, bies = dq && ((v, ts) => huecoQuiebro(dq, V.mul(v.al ? e.y : zc, v.s), up, v.al ? zc : e.y, (v.al ? d.q.tw : H) / 2, ts)); if (dq) for (const v of [...vigas, ...alma]) Object.assign(v, bies(v, [v.inf, v.sup]));
    lista.push({ id, bajoCercha: !!info.cab, base, d, ab, ar, up, zc, yc: e.y, O, fin, ini, cara, bies, tapa: !ar, cambia: !!(ab && ar && !sigue), otro: ab && ar && !sigue && (f => (x => [Math.min(...x), Math.max(...x)])(geometriaSeccion(ar.sec, 4).flatMap(g => g.ext.map(([y, w]) => y * V.dot(f.y, zc) + w * V.dot(f.z, zc)))))(eje(ar)), fr, vigas: vigas.sort((a, b) => a.s - b.s), alma: alma.sort((a, b) => a.s - b.s), ver, nombre: m.nombreBarra(base.id) });
  }
  const E = nudosEmpalme(m), R = { lista: [...lista, ...E.lista], otras: [...otras, ...E.otras] }; if (m._memo) m._memo.set(k, R); return R;
}
const todasUnion = J => [...J.vigas, ...J.alma];
/* Tracción (+) o compresión (−) en el ala de arriba y en la de abajo. El axil va en el eje de la viga, que con cartela no queda en medio de las dos */
const fuerzasAlas = (v, f) => { const a = (v.te - v.inf - v.tfi / 2) / v.z; return [f.M / v.z + f.N * a, -f.M / v.z + f.N * (1 - a)]; };
/* Uniones iguales: mismos perfiles, niveles e inclinación, sin importar el lado */
const firmaViga = v => JSON.stringify([v.b.sec, Math.round(v.sup), Math.round(v.inf0), Math.round(v.tan * 100)]), firmaUnion = J => JSON.stringify([J.emp || 0, J.base.sec, !!J.ab, J.tapa, J.cambia, !!J.bies, ...[J.vigas, J.alma].map(l => l.map(firmaViga).sort())]); // sin contar las cartelas

/* Pilar que cambia de dirección en el nudo: lo que la cara del tramo de arriba, con dirección d, se mete (+) o se separa (−) de la de abajo, y lo que se va de lado, en mm, en las alturas ts.
   s: hacia la viga; yc: a través; x0: de la cara al eje. En la cara que se aleja, la de abajo sigue un poco por encima del nudo, hasta el corte entre los dos tramos */
function huecoQuiebro(d, s, up, yc, x0, ts) {
  const n = V.norm(V.sub(s, V.mul(d, V.dot(s, d)))), l = ts.map(t => t <= 0 ? [0, 0] : [(x => V.dot(up, n) > 0 ? Math.min(0, x) : x)((x0 - t * V.dot(up, n)) / V.dot(s, n) - x0), Math.abs(t * V.dot(d, yc) / V.dot(d, up))]); return { bies: l.map(q => q[0]).reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a), lad: Math.max(...l.map(q => q[1])) };
}
const avisoBies = (nj, v, que = 'cortarlo') => `${nj} cambia de dirección a la altura de ${v.nombre}: ${[Math.abs(v.bies) > 3 ? `su cara ${v.bies > 0 ? 'se mete' : 'se separa'} ${_fx(Math.abs(v.bies), 0)} mm respecto a un extremo recto, y hay que ${que} al bies` : '', v.lad > 3 ? `se va ${_fx(v.lad, 0)} mm de lado` : ''].filter(Boolean).join('; ')}.${v.enr === 'sup' ? '' : ' Se evita enrasando la viga por su cara superior.'}`;

/* ---------- Esfuerzos ---------- */
/* Fuerza F y momento Mo que la barra hace sobre el nudo, en N y N·mm, y sus esfuerzos, en la sección a «cara» metros del nudo */
function _alNudo(R, b, lado, c, cara) {
  if (!R._deB) R._deB = new Map(R.P.E.map(e => [e.b.id, e])); const e = R._deB.get(b.id), x = Math.max(0, Math.min(e.L, lado ? e.L - (cara - e.br[1]) : cara - e.br[0])), S = esfuerzosEn(e, c.F[e.k], _cargasCaso(e, c), x), k = lado ? -1e3 : 1e3;
  const g = (a, f) => [0, 1, 2].map(i => f * (S[a] * e.R[0][i] + S[a + 1] * e.R[1][i] + S[a + 2] * e.R[2][i])); return { F: g(0, k), Mo: g(3, k * 1e3), z: e.R[2], N: S[0] * 1e3, T: S[3] * 1e6, My: S[4] * 1e6, Mz: S[5] * 1e6 };
}
/* Todas las ELU: N (a tracción) y V perpendicular y paralelo al pilar; Mc, momento del pilar, positivo si tracciona su ala del lado de zc; M positivo si tracciona el ala de arriba; hu y hl, empujes horizontales de los pilares sobre el nudo. En w, hu2 y hl2, lo mismo para las vigas perpendiculares */
const esfuerzosUnion = (J, R) => R.casos.filter(c => c.tipo === 'ELU').map(c => {
  const p = [J.ar, J.ab].map(b => b ? _alNudo(R, b, b.i === J.id ? 0 : 1, c, 0) : null);
  const h = (i, n) => p[i] ? V.dot(p[i].F, n) : 0, viga = n => v => { const q = _alNudo(R, v.b, v.lado, c, v.cara); return { N: V.dot(q.F, n) * v.s, V: V.dot(q.F, J.up), M: q.My * v.zs, Mz: q.Mz, ...(v.ca ? { pt: esfuerzoA(R, v.b, v.lado, c, v.cara + v.ca.L / 1000) } : {}) }; }; // pt: en la punta de la cartela
  return { nombre: c.nombre, hu: h(0, J.zc), hl: h(1, J.zc), hu2: h(0, J.yc), hl2: h(1, J.yc), pil: p.filter(Boolean).map(q => ({ N: q.N, M: q.My, Mc: q.My * V.dot(q.z, J.zc) })), v: J.vigas.map(viga(J.zc)), w: J.alma.map(viga(J.yc)) };
});

/* ---------- Cortante del alma ---------- */
/* Cortante del alma del pilar a varias alturas, [[t, V]], sin contar el del propio pilar. T: fuerzas de las alas de las vigas vs. Cada una entra en el alma en la altura que ocupa al abrirse a 45° por el ala del pilar y su acuerdo.
   Entre las alas de abajo de dos vigas de distinto canto, el alma lleva entera la de la más alta (EN 1993-1-8 5.3(10)) */
function franjasUnion(J, vs, T) {
  const c = 2 * (J.d.q.tf + J.d.q.r), L = vs.flatMap((v, i) => [[v.sup - v.tf / 2, v.tf], [v.inf + v.tfi / 2, v.tfi]].map(([t, e], a) => ({ t, b: Math.min(v.z, e + c), F: v.s * T[i][a] }))), me = vs.map(v => (v.sup + v.inf) / 2), ba = L.reduce((x, y) => y.t < x.t ? y : x), al = L.reduce((x, y) => y.t > x.t ? y : x), lo = Math.min(ba.t + ba.b / 2, ...me), hi = Math.max(al.t - al.b / 2, ...me), tot = L.reduce((s, x) => s + x.F, 0); // en la altura que ocupan la primera y la última, el cortante pasa al del pilar
  return [lo, hi, ...me, ...L.flatMap(x => [x.t - x.b / 2, x.t + x.b / 2])].filter(t => t >= lo && t <= hi).map(t => [t, L.reduce((s, x) => s + x.F * Math.max(0, Math.min(1, 0.5 + (x.t - t) / x.b)), 0) - tot / 2]);
}
/* El mayor, contando y sin contar el cortante del pilar. Sin contarlo, para que también se cumpla Mj,Ed ≤ Mj,Rd (6.23) */
function cortePanel(J, vs, T, hu, hl) { const k = J.ab ? (hu - hl) / 2 : hu + vs.reduce((s, v, i) => s + v.s * (T[i][0] + T[i][1]), 0) / 2; return Math.max(...franjasUnion(J, vs, T).map(([, V]) => Math.max(Math.abs(V), Math.abs(V + k)))); }
/* β de la viga i en la mitad de arriba y en la de abajo de su altura: el cortante del alma entre la fuerza de sus alas, hasta 2. Con cantos iguales, el de EN 1993-1-8 5.3(9): |1 − M2/M1| */
function betaUnion(J, c, i) {
  if (J.emp) return [0, 0]; if (!c.bt) { const vs = J.vigas, X = vs.map((v, k) => c.v[k].M / v.z), F = vs.length > 1 && franjasUnion(J, vs, X.map(x => [x, -x])); c.bt = vs.map((v, k) => !F ? [1, 1] : Math.abs(c.v[k].M) <= 1 ? [2, 2] : [0, 1].map(a => Math.min(2, Math.max(...F.filter(([t]) => (a ? -1 : 1) * (t - (v.sup + v.inf) / 2) >= -1e-6).map(([, V]) => Math.abs(V))) / Math.abs(X[k])))); }
  return c.bt[i];
}

/* ---------- Componentes ---------- */
/* Grosor del alma del pilar a tracción con su refuerzo soldado en ángulo (EN 1993-1-8 6.2.6.3(8)): solo cuenta hasta S355 */
const almaTraccion = (J, D) => J.d.q.tw * (D.wp && ['S235', 'S275', 'S355'].includes(J.base.sec.grado) ? 1.4 : 1);
/* Tracción del ala del pilar en el lado de la viga i, por el axil y el flector del pilar */
const alaTraccion = (J, c, i) => { const q = J.d.q; return Math.max(0, ...c.pil.map(p => J.vigas[i].s * p.Mc / (q.h - q.tf) + p.N * q.b * q.tf / J.d.A)); };
/* Reducción por interacción con el cortante del panel (tabla 6.3) */
function omegaUnion(be, r) { const w1 = 1 / Math.sqrt(1 + 1.3 * r * r), w2 = 1 / Math.sqrt(1 + 5.2 * r * r); return be <= 0.5 ? 1 : be < 1 ? w1 + 2 * (1 - be) * (1 - w1) : be < 2 ? w1 + (be - 1) * (w2 - w1) : w2; }
const _mm5 = v => Math.ceil(v * 2 - 1e-9) / 2, _debil = (a, b) => ({ fw: Math.min(a.fu / a.bw, b.fu / b.bw) / GM2_AC });
/* Garganta de dos cordones en ángulo con la resistencia de la chapa, de grosor t */
const gargantaPlena = (t, a, fw, k = 1) => Math.min(Math.max(3, _mm5(k * t * a.fy / GM0_AC / (Math.SQRT2 * fw))), Math.max(3, Math.floor(1.4 * t) / 2));
/* Cordones de una viga contra una cara de acero «cara»: gargantas de las alas (af arriba, afi abajo), del alma (aw) y de la punta de la cartela (apu), con sus largos. sa: alas a tope. fs1 y fs: lo que pide de más el cordón del ala de arriba y del de abajo por llegar inclinada; obl(tan): lo mismo en un empalme, donde las alas pueden ir más inclinadas */
function soldaViga(v, cara, u, sa, obl) {
  const p = v.d.q, a = aceroPl(v.b.sec.grado, p.tf), fw = _debil(a, cara).fw, lf = 2 * p.b - p.tw - 2 * p.r, lw = p.h - 2 * p.tf - 2 * p.r, k = v.ca, f1 = obl ? obl(v.tan) : 1, plena = (b, tf, fy, l, fs) => Math.min(Math.max(3, _mm5(Math.SQRT2 * fs * b * tf * fy / GM0_AC / (fw * l))), Math.max(3, Math.floor(1.4 * tf) / 2));
  const w = { fw, lf, lw, af: sa ? 0 : u.af || plena(p.b, p.tf, a.fy, lf, f1), aw: u.aw || Math.max(3, _mm5(p.tw * a.fy / GM0_AC / (Math.SQRT2 * fw))), fs1: f1, fs: f1, lfi: lf }; w.afi = w.af; if (!k) return w; // con cartela, su ala llega inclinada: el cordón lleva también la componente vertical
  const t = k.tani - v.tan; w.fs = obl ? obl(k.tani) : Math.sqrt((1 - t) ** 2 + 3 * (1 + t) ** 2) / 2; w.lfi = 2 * k.b - k.tw; w.fwc = _debil(a, a).fw; w.lw = lw + Math.max(0, k.h - v.tfi); w.aw = u.aw || Math.max(w.aw, _mm5(k.tw * k.fy / GM0_AC / (Math.SQRT2 * fw)));
  const r = fs => plena(k.b, k.tf, k.fy, w.lfi, fs); w.afi = sa ? 0 : u.af || r(w.fs); w.apu = u.af || r(obl ? Math.sqrt((1 - k.tan) ** 2 + 3 * (1 + k.tan) ** 2) / 2 : w.fs); return w; // apu: en la punta, siempre en ángulo
}
/* Medidas de las chapas y soldaduras con lo elegido (c) y lo que fija el usuario (u) */
function medidasUnion(J, c, u, gen) {
  const q = J.d.q, ac = gen.ac || J.base.sec.grado, tfb = Math.max(...todasUnion(J).map(v => Math.max(v.d.q.tf, v.ca ? v.ca.tf : 0))), bst = Math.floor((q.b - q.tw) / 2), cl = Math.ceil((q.r + 2) / 5) * 5, bn = bst - cl, bs = q.h - 2 * q.tf - 2 * q.r, eps = Math.sqrt(235 / aceroPl(ac, 10).fy), esp = min => ESP_UNI.find(t => t >= min - 1e-9) || 40;
  const D = { ...c, dg: J.vigas.length ? c.dg : 0, rp: u.rp ?? null, ac, bst, cl, bn, bs, hw: q.h - 2 * q.tf, tr: u.tr || c.tr || esp(Math.max(tfb, bst / (14 * eps))), wt: u.wt || esp(Math.max(q.tw, bs / (40 * eps))), dt: u.dt || c.dt || esp(bst / (14 * eps)), sa: u.sa || '' };
  const S = aceroPl(ac, Math.max(D.tr, D.dt)), pil = { fu: J.d.fu, bw: aceroPl(J.base.sec.grado, q.tf).bw }; D.S = S; D.eps = eps; D.te = null; D.fwr = _debil(S, pil).fw; D.ar = u.ar || gargantaPlena(D.tr, S, D.fwr); D.ad = gargantaPlena(D.dt, S, D.fwr, Math.sqrt(1.5));
  const cara = J.vigas.length && tipoRig(u, gen) === 'tes' ? S : pil; // a lo que se sueldan las vigas: el ala del pilar o su chapa de testa
  D.v = J.vigas.map(v => soldaViga(v, cara, u, D.sa));
  // perpendiculares: bu, ancho de ala que cabe entre los radios del pilar; las alas van en ángulo contra el alma o, si hay chapa a su altura, a tope contra su borde
  D.w = J.alma.map(v => { const p = v.d.q, a = aceroPl(v.b.sec.grado, p.tf), fw = _debil(a, pil).fw, x = D.hw / 2 - q.r, bu = Math.max(10, Math.min(x, v.xo + p.b / 2) - Math.max(-x, v.xo - p.b / 2)), lf = Math.max(10, 2 * bu - p.tw - 2 * p.r), lw = p.h - 2 * p.tf - 2 * p.r, gm = 0.7 * Math.min(p.tf, q.tw); return { fw, bu, lf, lw, gm, af: u.pf || Math.max(3, Math.min(_mm5(Math.SQRT2 * bu * p.tf * a.fy / GM0_AC / (fw * lf)), Math.floor(2 * gm) / 2)), aw: u.pw || Math.max(3, _mm5(p.tw * a.fy / GM0_AC / (Math.SQRT2 * fw))) }; });
  return D;
}
const REQ_UNI = new Set(['beff', 'solp', 'esbr', 'espw', 'esbw', 'esbd', 'gmax', 'pgmax', 'cang', 'cala', 'calm', 'cesb', 'tgeo', 'cara', 'cmed']); // requisitos de medida: se cumplen o no, pero no cuentan como aprovechamiento
/* Apunta en Q lo peor de cada comprobación, y en zonas, lo peor de cada pieza, para darle color */
const apuntaUnion = (Q, zonas) => (id, grupo, nombre, ref, eta, val, comb, zona) => { if (!(eta <= 9.99)) eta = 9.99; const req = REQ_UNI.has(id); if (zona && (!req || eta > 1.0001) && !(zonas[zona] >= eta)) zonas[zona] = eta; const a = Q.get(id); if (!a || eta > a.eta) Q.set(id, { id, grupo, nombre, ref, eta, val: val(), comb, req }); };
const cierraUnion = Q => { const comp = [...Q.values()], w = comp.filter(c => !c.req || c.eta > 1.0001).reduce((a, b) => !a || b.eta > a.eta ? b : a, null); return { comp, manda: w, eta: w ? w.eta : 0, cumple: comp.every(c => c.eta <= 1.0001) }; };
/* Lo que resiste la viga junto a la unión: Mc, su momento; Rf, cada ala sola; Rfb, ala y alma comprimidas (6.2.6.7). Cada ala, con su grosor, su acero y su soldadura: la de abajo, con cartela, es la de la cartela */
function alasViga(v, w, entera) {
  const p = v.d.q, fb = v.d.fy, cl = claseAcero(v.d, 0).cl, ca = v.ca, Mc = ca ? Math.min(...[true, false].map(x => { const g = seccionCartela(v.d, ca, 0, x); return g ? g.W * g.f0 : (cl <= 2 ? v.d.Wply : v.d.Wely) * fb / GM0_AC; })) : (cl <= 2 ? v.d.Wply : v.d.Wely) * fb / GM0_AC, Rf = [p.b * p.tf * fb / GM0_AC * v.co, ca ? ca.b * ca.tf * ca.fy / GM0_AC / Math.hypot(1, ca.tani) : p.b * p.tf * fb / GM0_AC * v.co];
  const alma = p.h + (ca ? ca.h : 0) > 600 && !entera; return { p, w, Mc, Rf, Rfb: Rf.map(R => alma ? Math.min(Mc / v.z, R / 0.8) : Mc / v.z), tp: [p.tf, ca ? ca.tf : p.tf], fa: [fb, ca ? ca.fy : fb], wa: [w.af, w.afi], wl: [w.lf, w.lfi], fs: [w.fs1, w.fs], tv: [v.tf, v.tfi] }; // con más de 600 mm, contando la cartela, el alma no aporta más del 20 % (6.2.6.7(1)). entera: la viga sigue, soldada a tope, y no hay unión que limitar
}
/* Cordones del alma de la viga: el cortante y lo que no llevan las alas, sobra, o la tracción de los tornillos por milímetro, tira. No reciben más que lo que da el alma en su límite elástico; si la viga no puede, lo dice su comprobación */
function cordonAlma(v, g, f, Tb, sobra, tira, pon, comb, zona) {
  const w = g.w, Va = v.ca ? Math.max(Math.abs(f.V), Math.abs(f.V - Tb * (v.ca.tani - v.tan))) : Math.abs(f.V), ta = Va / (2 * w.aw * w.lw), so = Math.max(sobra * v.z / (2 * w.aw * w.lw ** 2 / 6), (tira || 0) / (2 * w.aw)); pon('solv', 'Soldaduras', 'Alma de la viga', 'EN 1993-1-8 4.5.3', Math.min(Math.sqrt(2 * so * so + 3 * ta * ta), Math.max(g.p.tw, v.ca ? v.ca.tw : 0) * v.d.fy / GM0_AC / (Math.SQRT2 * w.aw)) / w.fw, () => `garganta ${_fx(w.aw, 1)} mm: V = ${_ekN(Va)} en 2 cordones de ${_fx(w.lw, 0)} mm${so > 0.5 ? tira !== null ? ', más la tracción de los tornillos' : ', más el flector que no cabe en las alas' : ''} (${v.nombre})`, comb, zona);
}
/* Resistencia y rigidez de la unión con unas chapas. Fz: esfuerzos de todas las ELU */
function evaluarUnion(J, D, Fz, gen) {
  if (J.emp) return evaluarEmpalme(J, D, Fz, gen); const { d } = J, q = d.q, fy = d.fy, tw = q.tw, tf = q.tf, dc = D.bs, S = D.S, Q = new Map(), zonas = {}, avisos = new Set(), mz = new Set(), f0 = fy / GM0_AC, rst = [D.rs, D.ri]; if (D.te) for (const P of D.te) { P.act = new Map(); P.mal = new Map(); P.peor = null; } // act: lo que llega a llevar cada fila; mal: compresión máxima que admite lo demás, en los casos en que no cumple
  const pon = apuntaUnion(Q, zonas);
  // alma del pilar a cortante (6.2.6.1), con el refuerzo del alma, las chapas y la diagonal
  const Av = d.Avz + (D.wp ? D.bs * tw : 0), zp = Math.max(0, ...J.vigas.map(v => v.z)), Mf = 0.25 * q.b * tf * tf * f0, Ms = 0.25 * (2 * D.bst + tw) * D.tr ** 2 * S.fy / GM0_AC, Vw = 0.9 * fy * Av / (Math.sqrt(3) * GM0_AC), Va = zp && D.rs && D.ri ? Math.min(4 * Mf, 2 * Mf + 2 * Ms) / zp : 0, cd = D.hw / Math.hypot(D.hw, zp), Vd = D.dg ? 2 * D.bn * D.dt * S.fy / GM0_AC * cd : 0, VR = Vw + Va + Vd;
  if (dc / tw > 69 * d.eps) avisos.add('El alma del pilar es muy esbelta (d/tw > 69·ε): habría que comprobar su abolladura por cortante.');
  const tc = tw * [1, 1.5, 2][D.wp], tt = almaTraccion(J, D), Rst = 2 * Math.min(D.bn, 1e9) * D.tr * S.fy / GM0_AC;
  // chapa comprimida con el alma, como un puntal en cruz (EN 1993-1-5 9.4)
  const Acr = 2 * D.bst * D.tr + (30 * d.eps * tw + D.tr) * tw, Icr = D.tr * (2 * D.bst + tw) ** 3 / 12, Nb = chiAc(Math.sqrt(Acr * fy / eulerAc(Icr, 0.75 * D.hw)), 'c') * Acr * Math.min(fy, S.fy) / GM1_AC;
  const G = J.vigas.map((v, i) => { // datos de cada viga que no dependen de la combinación
    const g = alasViga(v, D.v[i]), { p, tp, fa, wa, tv } = g, te = D.te && D.te[i];
    const alas = [[0, v.sup - v.tf / 2], [1, v.inf + v.tfi / 2]].map(([a, t]) => { const k = Math.min(1, tf / tp[a] * fy / fa[a]), medio = (tv[a] + 2 * Math.SQRT2 * wa[a] + 5 * (tf + q.r) + (te ? repartoChapa(te, a, wa[a]) : 0)) / 2, li = [J.fin(v.s * q.h / 2) - t, t - J.ini(v.s * q.h / 2)], corto = Math.min(...li) < medio, be = li.reduce((s, l) => s + Math.min(medio, Math.max(l, tv[a] / 2)), 0), bf = Math.min(tw + 2 * q.r + (corto && !rst[a] ? 3.5 : 7) * k * tf, p.b, q.b); return { t, be, bf, corto }; });
    return { ...g, te, alas, min: v.d.fy / v.d.fu * p.b, peor: null };
  });
  const alma = (be, bt, t, kw) => { const om = omegaUnion(bt, be * t / Av), l = 0.932 * Math.sqrt(be * dc * fy / (E_AC * t * t)), ro = l <= 0.72 ? 1 : (l - 0.2) / (l * l); return { om, ro, R: om * kw * be * t * f0, Rp: om * kw * ro * be * t * fy / GM1_AC }; };
  const resiste = (g, a, bt, kw, comp) => { const A = g.alas[a], w = alma(A.be, bt, comp ? tc : tt, comp ? kw : 1), sin = comp ? Math.min(w.R, w.Rp) : w.R; return { ...w, sin, con: rst[a] ? Math.max(sin, comp ? Math.min(w.R + Rst, Nb) : w.R + Rst) : sin }; };
  J.vigas.forEach((v, i) => { if (!v.ca) return; comprobarCartela(v, i, D.v[i], D.rp, Fz, pon); if (v.ca.corta) avisos.add(`La cartela de ${v.nombre} ${textoCorta(v.ca)}.`); });
  for (const v of todasUnion(J)) if (Math.abs(v.bies || 0) > 3 || v.lad > 3) avisos.add(avisoBies(J.nombre, v));
  const perp = perpUnion(J, D, gen, pon, avisos, mz, Rst);
  for (const c of Fz) {
    const prin = [null, null], rep = D.te && c.v.map((f, i) => repartoTesta(J, D, i, D.te[i], f, betaUnion(J, c, i))), T = c.v.map((f, i) => rep ? rep[i].T : fuerzasAlas(J.vigas[i], f)), Vp = !J.vigas.length ? 0 : rep ? cortePanel(J, J.vigas, T, c.hu, c.hl) : c.Vp !== undefined ? c.Vp : c.Vp = cortePanel(J, J.vigas, T, c.hu, c.hl), pide = (i, a, C) => { const P = D.te[i], x = P.mal.get(c.v[i]) || { bt: betaUnion(J, c, i), lim: [1e18, 1e18] }; x.lim[a] = Math.min(x.lim[a], C); P.mal.set(c.v[i], x); };
    if (rep && Vp > 1.0001 * VR) { const i = T.length > 1 && Math.abs(T[1][0] - T[1][1]) > Math.abs(T[0][0] - T[0][1]) ? 1 : 0, a = rep[i].a; if (a === 0 || a === 1) pide(i, a, -T[i][1 - a] - 1.001 * (Vp - VR)); }
    if (J.vigas.length) pon('panel', 'Pilar', 'Alma a cortante', 'EN 1993-1-8 6.2.6.1', Vp / VR, () => `${_ekN(Vp)} ≤ ${_ekN(VR)}${Va || Vd ? ` (alma ${_ekN(Vw)}${Va ? `, marco de chapas ${_ekN(Va)}` : ''}${Vd ? `, diagonal ${_ekN(Vd)}` : ''})` : ''}`, c.nombre, 'panel');
    const sc = Math.max(0, ...c.pil.map(p => -p.N / d.A + Math.abs(p.M) * dc / 2 / d.Iy)), kw = sc > 0.7 * fy ? Math.max(0.1, 1.7 - sc / fy) : 1;
    J.vigas.forEach((v, i) => {
      const g = G[i], f = c.v[i], bt = betaUnion(J, c, i), n = v.nombre, P = g.te; if (!g.peor || Math.abs(f.M) > Math.abs(g.peor.f.M)) g.peor = { c, f, bt, kw }; let sobra = 0;
      if (Math.abs(f.Mz) > 0.05 * v.d.Wplz * v.d.fy) mz.add(n);
      [0, 1].forEach(a => {
        const F = T[i][a], N = Math.abs(F), A = g.alas[a], lu = a ? 'inferior' : 'superior', zo = (a ? 'inf' : 'sup') + i; if (N < 1) return; const comp = F < 0, r = resiste(g, a, bt[a], kw, comp), ch = rst[a]; if (P && comp && rep[i].a === 1 - a && N > 1.0001 * Math.min(r.con, g.Rfb[a])) pide(i, 1 - a, Math.min(r.con, g.Rfb[a]));
        if (comp || !P) pon(comp ? 'comp' : 'trac', 'Pilar', comp ? 'Alma a compresión' : 'Alma a tracción', comp ? 'EN 1993-1-8 6.2.6.2' : 'EN 1993-1-8 6.2.6.3', N / r.con, () => `${_ekN(N)} ≤ ${_ekN(r.con)} (ala ${lu} de ${n}; ${ch ? 'con la chapa de continuidad' : 'sin chapa'}; beff = ${_fx(A.be, 0)} mm, ω = ${_fx(r.om, 2)}${comp ? `, ρ = ${_fx(r.ro, 2)}` : ''})`, c.nombre, 'alma-' + zo);
        if (!comp && !ch && !P) { const R = A.bf * g.tp[a] * g.fa[a] / GM0_AC * v.co; pon('flex', 'Pilar', 'Ala a flexión', 'EN 1993-1-8 6.2.6.4.3', N / R, () => `${_ekN(N)} ≤ ${_ekN(R)} (ala ${lu} de ${n}, con ancho eficaz ${_fx(A.bf, 0)} de ${_fx(g.p.b, 0)} mm)`, c.nombre, 'ala-' + zo); if (N > 0.02 * g.Rf[a]) pon('beff', 'Pilar', 'Ancho eficaz mínimo sin chapas', 'EN 1993-1-8 4.10(3)', g.min / A.bf, () => `beff = ${_fx(A.bf, 0)} mm ≥ fy/fu·b = ${_fx(g.min, 0)} mm en el ala ${lu} de ${n}; si no, el pilar necesita chapa de continuidad${A.corto ? '. En el extremo del pilar se cuenta la mitad del reparto' : ''}`, c.nombre, 'ala-' + zo); }
        if (comp || (ch && !P)) pon('viga', 'Viga', 'Ala y alma de la viga', 'EN 1993-1-8 6.2.6.7', N / g.Rfb[a], () => `${_ekN(N)} ≤ Mc,Rd/z = ${_ekN(g.Rfb[a])} (${n}${v.ca ? ', con su cartela' : ''})`, c.nombre, 'viga-' + zo);
        const enAla = Math.min(P && !comp ? cercaTesta(v, rep[i], a) : N, g.Rf[a]), af = g.wa[a], lf = g.wl[a]; if (comp || !P) sobra = Math.max(sobra, N - enAla);
        if (!D.sa) { const L = P ? Math.max(10, lf - 2 * Math.max(0, (a && v.ca ? v.ca.b : g.p.b) - P.b)) : ch ? lf : Math.min(lf, 2 * A.bf); pon('sola', 'Soldaduras', 'Alas de la viga', 'EN 1993-1-8 4.5.3', Math.SQRT2 * g.fs[a] * enAla / (af * L) / g.w.fw, () => `garganta ${_fx(af, 1)} mm: ${_ekN(enAla)} en ${_fx(L, 0)} mm de cordón (ala ${lu} de ${n}${a && v.ca ? ', la de su cartela' : ''})`, c.nombre, 'sol-' + zo); if (!ch && !P) pon('solp', 'Soldaduras', 'Alas de la viga: resistencia completa', 'EN 1993-1-8 4.10(5)', Math.SQRT2 * g.fs[a] * g.p.b * g.tp[a] * g.fa[a] / GM0_AC / (af * lf) / g.w.fw, () => `sin chapa de continuidad, el cordón tiene que resistir tanto como el ala entera; garganta ${_fx(af, 1)} mm (${n})`, c.nombre); }
        if (ch) {
          const parte = j => rep && T[j][a] > 0 ? chapaTraccion(J, D, j, D.te[j], rep[j], a, betaUnion(J, c, j)[a]) : T[j][a] * Rst / (Rst + r.R), F1 = Math.abs(parte(i)), k = J.vigas.length > 1 && Math.abs(G[1 - i].alas[a].t - A.t) < D.tr, H = Math.abs(F1 - (k ? parte(1 - i) * Math.sign(F) : 0)), L = D.hw - 2 * D.cl; prin[a] = { F1: Math.max(F1, prin[a] ? prin[a].F1 : 0), H: Math.max(H, prin[a] ? prin[a].H : 0) };
          if (P && !comp) pon('trig', 'Refuerzos', 'Chapas de continuidad a tracción', 'SCI P398, paso 6A', F1 / Rst, () => `${_ekN(F1)} ≤ ${_ekN(Rst)} en la pareja de chapas junto al ala ${lu} de ${n}`, c.nombre, 'cont-' + a);
          pon('solr', 'Refuerzos', 'Soldadura de las chapas al ala del pilar', 'EN 1993-1-8 4.5.3', Math.SQRT2 * F1 / (4 * D.ar * D.bn) / D.fwr, () => `garganta ${_fx(D.ar, 1)} mm: ${_ekN(F1)} en 4 cordones de ${_fx(D.bn, 0)} mm`, c.nombre, 'cont-' + a); pon('solw', 'Refuerzos', 'Soldadura de las chapas al alma del pilar', 'EN 1993-1-8 4.5.3', Math.sqrt(3) * H / (4 * D.ar * L) / D.fwr, () => `garganta ${_fx(D.ar, 1)} mm: ${_ekN(H)} en 4 cordones de ${_fx(L, 0)} mm`, c.nombre, 'cont-' + a);
        }
      });
      cordonAlma(v, g, f, T[i][1], sobra, P ? almaTesta(rep[i]) : null, pon, c.nombre, 'solv' + i);
      if (P) comprobarTesta(J, D, i, P, rep[i], f, c, bt, pon, zonas);
    });
    // ala del pilar con los agujeros (EN 1993-1-1 6.2.5(4))
    if (rep) D.te.forEach((P, i) => { const Ft = alaTraccion(J, c, i), R = 0.9 * (q.b - 2 * P.d0) * tf * d.fu / GM2_AC; if (Ft > 1) pon('pnet', 'Pilar', 'Ala a tracción, con los agujeros', 'EN 1993-1-1 6.2.5', Ft / R, () => `${_ekN(Ft)} ≤ ${_ekN(R)}, descontando dos agujeros de ${_fx(P.d0, 0)} mm (lado de ${J.vigas[i].nombre})`, c.nombre, 'pnet' + i); });
    perp.paso(c, prin, sc);
  }
  if (D.te) J.vigas.forEach((v, i) => geometriaTesta(J, D, i, D.te[i], pon, avisos));
  for (const v of todasUnion(J)) { const x = v.al ? 0 : v.s * q.h / 2, b = J.ini(x) - v.inf, s = v.sup - J.fin(x), f = Math.max(b, s); if (f > 2) { const t = `${v.nombre} queda ${_fx(Math.min(f, v.sup - v.inf), 0)} mm por ${b > s ? 'debajo de donde empieza' : 'encima de donde acaba'} el pilar, y ahí no hay a qué unirla`; pon('cara', 'Pilar', 'Viga a la altura del pilar', 'geometría', 9, () => t, ''); avisos.add(J.bajoCercha && s >= b ? `${t}: el pilar se corta para que la cercha apoye sobre su cabeza. Une la viga a un nudo más abajo, articúlala, o lleva la cercha al costado del pilar.` : `${t}. Enrásala por su cara ${b > s ? 'inferior' : 'superior'}.`); } }
  if ([J.ab, J.ar].some(b => b && (b.i === J.id ? b.ri : b.rj))) avisos.add('El pilar está articulado en este nudo, y una unión rígida no gira. Si las vigas pasan por encima del pilar, cambia el encuentro del nudo a «Pasa la viga».');
  // medidas de lo que se pone
  const geo = (id, nombre, ref, eta, val, zona) => pon(id, 'Refuerzos', nombre, ref, eta, () => val, '', zona), le = 14 * D.eps;
  if (D.rs || D.ri) geo('esbr', 'Esbeltez de las chapas de continuidad', 'EN 1993-1-1 tabla 5.2', D.bst / D.tr / le, `${D.bst}/${_fx(D.tr, 0)} = ${_fx(D.bst / D.tr, 1)} ≤ 14·ε = ${_fx(le, 1)}`);
  if (D.wp) { geo('espw', 'Grosor de la chapa de refuerzo del alma', 'EN 1993-1-8 6.2.6.1(10)', tw / D.wt, `${_fx(D.wt, 0)} mm ≥ alma del pilar = ${_fx(tw, 1)} mm`); geo('esbw', 'Esbeltez de la chapa de refuerzo del alma', 'EN 1993-1-8 6.2.6.1(13)', D.bs / D.wt / (40 * D.eps), `${_fx(D.bs, 0)}/${_fx(D.wt, 0)} = ${_fx(D.bs / D.wt, 1)} ≤ 40·ε = ${_fx(40 * D.eps, 1)}`); D.awp = _mm5(D.wt / Math.SQRT2); D.lsw = Math.max(...todasUnion(J).map(v => v.z)) + Math.max(50, ...G.flatMap(g => g.alas.map(a => a.be))); }
  if (D.dg) { geo('esbd', 'Esbeltez del rigidizador diagonal', 'EN 1993-1-1 tabla 5.2', D.bst / D.dt / le, `${D.bst}/${_fx(D.dt, 0)} = ${_fx(D.bst / D.dt, 1)} ≤ 14·ε = ${_fx(le, 1)}`); if (!D.rs || !D.ri) avisos.add('El rigidizador diagonal necesita las dos chapas de continuidad para recoger su fuerza en las esquinas.'); if (J.vigas.length > 1) avisos.add('Con vigas a los dos lados, la diagonal solo trabaja en un sentido del giro sin estorbar a las chapas: revisa que quepa.'); }
  if (!D.sa) J.vigas.forEach((v, i) => { for (const [a, g] of [[D.v[i].af, v.d.q.tf], [D.v[i].afi, v.ca ? v.ca.tf : v.d.q.tf]]) { const x = 0.7 * Math.min(g, D.te ? D.te[i].tp : tf); if (a > x + 0.05) pon('gmax', 'Soldaduras', 'Garganta máxima en las alas', 'CTE DB SE-A 8.6.2', a / x, () => `${_fx(a, 1)} mm ≤ 0,7·t = ${_fx(x, 1)} mm (${v.nombre}): usa soldadura a tope`, ''); } });
  perp.medidas(); if (mz.size) avisos.add(`${[...mz].join(', ').replace(/, ([^,]*)$/, ' y $1')} ${mz.size > 1 ? 'traen' : 'trae'} también flexión lateral (Mz), que aquí no se comprueba.`);
  if (J.vigas.length > 1) for (const [a, k] of [['sup', D.rs], ['inf', D.ri]]) { const x = Math.abs(J.vigas[0][a] - J.vigas[1][a]); if (k && x > D.tr && x < 60) avisos.add(`Las alas ${a === 'sup' ? 'superiores' : 'inferiores'} de las dos vigas quedan a ${_fx(x, 0)} mm: no hay sitio para soldar dos chapas tan juntas.`); }
  // momento resistente y rigidez inicial (6.2.7 y 6.3), con el axil y el sentido del caso de mayor momento
  const vigas = J.vigas.map((v, i) => {
    const g = G[i], p = g.peor || { f: { M: 1, N: 0 }, bt: J.vigas.length > 1 ? [0, 0] : [1, 1], kw: 1 }, bm = Math.max(...p.bt), t = p.f.M >= 0 ? 0 : 1, com = 1 - t, r1 = resiste(g, t, p.bt[t], 1, false), r2 = resiste(g, com, p.bt[com], p.kw, true), l = [['alma del pilar a cortante', bm > 1e-3 ? VR / bm : Infinity], ['alma del pilar a tracción', r1.con], ['alma del pilar a compresión', r2.con], ['viga', Math.min(...g.Rfb)], ...(rst[t] ? [] : [['ala del pilar a flexión', g.alas[t].bf * g.tp[t] * g.fa[t] / GM0_AC * v.co]])].reduce((a, b) => b[1] < a[1] ? b : a);
    const k1 = D.dg || bm < 1e-3 ? Infinity : 0.38 * Av / (bm * v.z), k2 = rst[com] ? Infinity : 0.7 * g.alas[com].be * tc / dc, k3 = rst[t] ? Infinity : 0.7 * g.alas[t].be * tt / dc, fl = 1 / k1 + 1 / k2 + 1 / k3, Si = fl > 1e-9 ? E_AC * v.z ** 2 / fl : Infinity, EIL = E_AC * v.d.Iy / v.L, kb = gen.tras ? 25 : 8;
    const x = g.te ? rigidezTesta(J, D, i, g.te, p.f, p.bt[t], [['alma del pilar a cortante', bm > 1e-3 ? VR / bm - p.f.N / 2 : Infinity], ['alma del pilar a compresión', r2.con], ['viga', g.Rfb[com]]], D.dg || bm < 1e-3 ? Infinity : 0.38 * Av / bm, k2) : { MRd: l[1] * v.z, manda: l[0], k: [k1, k2, k3], Si };
    return { b: v.b.id, nombre: v.nombre, M: p.f.M, N: p.f.N, comb: p.c ? p.c.nombre : '', ...x, Mpl: g.Mc, bt: bm, lim: kb * EIL, art: 0.5 * EIL, clase: x.Si >= kb * EIL ? 'rígida' : x.Si <= 0.5 * EIL ? 'articulada' : 'semirrígida' };
  }).concat(perp.vigas());
  return { ...cierraUnion(Q), zonas, vigas, avisos: [...avisos], VR, Vw, Va, Vd, Rfb: G.map(g => g.Rfb) };
}

/* Vigas perpendiculares, rígidas al alma del pilar. Sin chapas a su altura, cada ala tira del alma o la empuja fuera de su plano, como en la cara de un tubo
   (EN 1993-1-8 tabla 7.13, por analogía, con el alma sujeta por las alas del pilar); con chapas, estas y el alma forman una viga corta entre las dos alas del pilar.
   La parte que se equilibra con la viga de enfrente pasa recta de una a otra */
function perpUnion(J, D, gen, pon, avisos, mz, Rst) {
  const { d } = J, q = d.q, fy = d.fy, tw = q.tw, hw = D.hw, fS = D.S.fy / GM0_AC, rst = [D.rs, D.ri], niv = nivelesUnion(J, D), cen = n => n.t - n.tan * q.h / 2, bd = 2 * D.bst + tw, Vpl = 2 * D.bn * D.tr * fS / Math.sqrt(3), Mpl = bd * bd * D.tr / 4 * fS, VA = 0.9 * d.Avy * fy / (Math.sqrt(3) * GM0_AC), kch = 1 / (hw ** 3 / (4 * D.tr * bd ** 3) + 0.78 * hw / (bd * D.tr)), LU = ['superior', 'inferior'], ZO = ['sup', 'inf'];
  const G = J.alma.map((v, i) => {
    const p = v.d.q, w = D.w[i], fb = v.d.fy, Mc = (claseAcero(v.d, 0).cl <= 2 ? v.d.Wply : v.d.Wely) * fb / GM0_AC, be = Math.min(0.85, w.bu / hw), k = Math.min(1, 10 * tw / hw), bef = Math.min(1, 10 * tw / hw * fy * tw / (fb * p.tf)) * w.bu, L = hw - 1.5 * q.r, bL = Math.min(0.9, w.bu / L), th = (35 - 10 * bL) * Math.PI / 180;
    return { p, w, fb, Mc, Rf: p.b * p.tf * fb / GM0_AC * v.co, Rfb: Mc / (p.h - p.tf) * v.co, be, bef, brazo: Math.max(0, hw / 4 - Math.min(p.b, hw) / 8), Rc: fy * tw * tw * (2 + 2.8 * be) / Math.sqrt(1 - 0.9 * be) / GM0_AC, Rp: fy * tw / Math.sqrt(3) * 2 * (p.tf + k * w.bu) / GM0_AC, Re: bef * p.tf * fb / GM0_AC, Ru: w.bu * p.tf * fb / GM0_AC,
      kc: 16 * tw ** 3 / (L * L) * (p.tf / L + (1 - bL) * Math.tan(th)) / ((1 - bL) ** 3 + 10.4 * (1.5 - 1.63 * bL) * (tw / L) ** 2), // rigidez del alma doblada (Neves y Simões da Silva)
      t: [v.sup - v.tf / 2, v.inf + v.tf / 2], peor: null };
  });
  // cerca del final o del arranque del pilar, el alma no tiene continuidad por ese lado: de la mitad, en el borde, a todo a partir de 0,7·hw
  for (const g of G) g.fin = g.t.map(t => 0.5 + 0.5 * Math.min(1, Math.max(0, Math.min(J.fin(0) - t, t - J.ini(0)) / (0.7 * hw))));
  const kn = (g, sc) => Math.max(0.1, Math.min(1, 1.3 - 0.4 * sc / fy / g.be)), enfr = (i, a) => { const g = G[i], o = G[1 - i]; return o && Math.abs(g.t[a] - o.t[a]) < Math.max(g.p.tf, o.p.tf) ? 1 - i : -1; }, Rch = g => 1 / Math.hypot(g.brazo / Mpl, 0.5 / Vpl);
  const paso = (c, prin, sc) => {
    if (!G.length) return; const T = c.w.map((f, i) => { const z = J.alma[i].z; return [f.M / z + f.N / 2, -f.M / z + f.N / 2]; }), Vp = cortePanel(J, J.alma, T, c.hu2, c.hl2);
    pon('ppan', 'Pilar', 'Alas a cortante, por la viga perpendicular', 'EN 1993-1-8 6.2.6.1', Vp / VA, () => `${_ekN(Vp)} ≤ ${_ekN(VA)}`, c.nombre, 'ppan');
    J.alma.forEach((v, i) => {
      const g = G[i], w = g.w, f = c.w[i], o = c.w[1 - i], n = v.nombre, bt = o ? (Math.abs(f.M) > 1 ? Math.min(2, Math.abs(1 - o.M / f.M)) : 2) : 1; if (!g.peor || Math.abs(f.M) > Math.abs(g.peor.f.M)) g.peor = { c, f, bt, sc }; let sobra = 0;
      if (Math.abs(f.Mz) > 0.05 * v.d.Wplz * v.d.fy) mz.add(n);
      [0, 1].forEach(a => {
        const F = T[i][a], N = Math.abs(F), k = enfr(i, a), F2 = k < 0 ? 0 : T[k][a], net = Math.abs(F - F2), bal = F * F2 > 0 ? Math.min(N, Math.abs(F2)) : 0, zo = ZO[a] + i; sobra = Math.max(sobra, N - g.Rf); if (N < 1 && net < 1) return;
        pon('pviga', 'Viga', 'Ala y alma de la viga perpendicular', 'EN 1993-1-8 6.2.6.7', N / g.Rfb, () => `${_ekN(N)} ≤ Mc,Rd/z = ${_ekN(g.Rfb)} (${n})`, c.nombre, 'pala-' + zo);
        if (!rst[a]) {
          const R = g.fin[a] * Math.min(kn(g, sc) * g.Rc, g.Rp), e1 = net / R, e2 = (N - bal) / g.Re + bal / g.Ru, L = Math.min(w.lf, 2 * g.bef), fA = Math.min(N, g.Rf), eS = Math.SQRT2 * ((N - bal) / L + bal / w.lf) / w.af / w.fw;
          pon('pcar', 'Pilar', 'Alma doblada por la viga perpendicular', 'EN 1993-1-8 tabla 7.13, por analogía', Math.max(e1, e2), () => e1 >= e2 ? `${_ekN(net)} ≤ ${_ekN(R)} (ala ${LU[a]} de ${n}, sin chapa a su altura${g.fin[a] < 1 ? ' y con el alma libre por un lado' : ''})` : `${_ekN(N)} en el ala ${LU[a]} de ${n}, con ancho eficaz ${_fx(g.bef, 0)} de ${_fx(g.p.b, 0)} mm por no haber chapa a su altura`, c.nombre, 'pcar-' + zo);
          pon('psol', 'Soldaduras', 'Alas de la viga perpendicular al alma del pilar', 'EN 1993-1-8 4.5.3 y 7.3.1', eS, () => `garganta ${_fx(w.af, 1)} mm: ${_ekN(N)} en el ala ${LU[a]} de ${n}${bal > 1 ? `, ${_ekN(bal)} equilibrados con la de enfrente` : ''}; cordón eficaz ${_fx(L, 0)} mm`, c.nombre, 'pala-' + zo);
        } else {
          const al = prin[a] && niv.some(x => x.a === a && !x.p && Math.abs(cen(x) - g.t[a]) < D.tr) ? prin[a] : { F1: 0, H: 0 }, x = al.F1 / Rst + net * g.brazo / Mpl, y = net / 2 / Vpl, lo = N / (Math.min(g.p.b, hw) * D.tr * fS), Lw = hw - 2 * D.cl, X = Math.abs(F + F2) / 2, s1 = al.F1 / (4 * D.ar * D.bn), s2 = net / (8 * D.ar * D.bn), s3 = X / (2 * D.ar * Lw), s4 = al.H / (4 * D.ar * Lw);
          pon('pcha', 'Refuerzos', 'Chapas, con la viga perpendicular', 'EN 1993-1-1 6.2.1(5)', Math.max(lo, Math.hypot(x, y)), () => lo > Math.hypot(x, y) ? `${_ekN(N)} en el borde de la chapa de ${_fx(D.tr, 0)} mm, soldada al ala ${LU[a]} de ${n}` : `${_ekN(net)} del ala ${LU[a]} de ${n} repartidos entre las dos alas del pilar por la chapa de ${_fx(D.tr, 0)} mm: flexión y axil ${_fx(x * 100, 0)} %, cortante ${_fx(y * 100, 0)} %`, c.nombre, 'cont-' + a);
          pon('solr', 'Refuerzos', 'Soldadura de las chapas al ala del pilar', 'EN 1993-1-8 4.5.3', Math.sqrt(2 * s1 * s1 + 3 * s2 * s2) / D.fwr, () => `garganta ${_fx(D.ar, 1)} mm: ${_ekN(net)} de ${n}${al.F1 ? ` y ${_ekN(al.F1)} de la otra dirección` : ''}, en cordones de ${_fx(D.bn, 0)} mm`, c.nombre, 'cont-' + a);
          pon('solw', 'Refuerzos', 'Soldadura de las chapas al alma del pilar', 'EN 1993-1-8 4.5.3', Math.sqrt(2 * s3 * s3 + 3 * s4 * s4) / D.fwr, () => `garganta ${_fx(D.ar, 1)} mm: ${_ekN(X)} que cruzan el alma por ${n}${al.H ? ` y ${_ekN(al.H)} de la otra dirección` : ''}, en cordones de ${_fx(Lw, 0)} mm`, c.nombre, 'cont-' + a);
        }
      });
      const ta = Math.abs(f.V) / (2 * w.aw * w.lw), so = Math.max(0, sobra) * v.z / (2 * w.aw * w.lw ** 2 / 6); pon('psolv', 'Soldaduras', 'Alma de la viga perpendicular al alma del pilar', 'EN 1993-1-8 4.5.3', Math.min(Math.sqrt(2 * so * so + 3 * ta * ta), g.p.tw * g.fb / GM0_AC / (Math.SQRT2 * w.aw)) / w.fw, () => `garganta ${_fx(w.aw, 1)} mm: V = ${_ekN(Math.abs(f.V))} en 2 cordones de ${_fx(w.lw, 0)} mm${so > 0.5 ? ', más el flector que no cabe en las alas' : ''} (${n})`, c.nombre, 'psolv' + i);
    });
  };
  const medidas = () => J.alma.forEach((v, i) => {
    const g = G[i], w = g.w, n = v.nombre; if (!(D.rs && D.ri)) { if (w.af > Math.max(3, w.gm) + 0.05) pon('pgmax', 'Soldaduras', 'Garganta máxima en la viga perpendicular', 'CTE DB SE-A 8.6.2', w.af / w.gm, () => `${_fx(w.af, 1)} mm ≤ 0,7·t = ${_fx(w.gm, 1)} mm, por el ala de ${n} o el alma del pilar`, ''); if (!v.dentro) avisos.add(`${n} no cabe entera entre las alas del pilar: donde no haya chapa a su altura, hay que recortar su ala a ${_fx(w.bu, 0)} mm para llegar al alma.`); }
    [0, 1].forEach(a => { if (!rst[a]) return; const l = Math.min(...niv.filter(x => x.a === a).map(x => Math.abs(cen(x) - g.t[a]))), x = l + g.p.tf / 2 - D.tr / 2; if (x > 1.5) avisos.add(`El ala ${LU[a]} de ${n} sobresale ${_fx(x, 0)} mm de la chapa a la que se suelda: hace falta una chapa más gruesa o igualar los niveles.`); });
    if (niv.some(x => cen(x) < v.sup - v.tf - D.tr / 2 && cen(x) > v.inf + v.tf + D.tr / 2)) avisos.add(`Una de las chapas queda a media altura de ${n}: en ese lado se pone en dos mitades, soldadas a su alma.`);
    if (D.wp > 1 || (D.wp && v.s > 0)) avisos.add(`${n} se suelda sobre la chapa de refuerzo del alma: hay que descontar su grosor al cortarla.`); if (D.dg) avisos.add(`El rigidizador diagonal choca con ${n}, que llega al alma del pilar.`);
  });
  if (J.alma.length && !(D.rs && D.ri)) { const l = [...new Set(J.alma.map(v => v.nombre))]; avisos.add(`${l.join(' y ')} ${l.length > 1 ? 'llegan empotradas' : 'llega empotrada'} al alma del pilar sin chapa ${D.rs ? 'abajo' : D.ri ? 'arriba' : 'arriba ni abajo'}: el alma trabaja doblándose y se comprueba por analogía con la cara de un tubo. Lo recomendable es poner las dos.`); }
  if (J.alma.length) niv.forEach((x, i) => niv.slice(i + 1).forEach(y => { const l = Math.abs(cen(x) - cen(y)); if (l > 1 && l < 60 && (x.p || y.p)) avisos.add(`Quedan dos chapas a ${_fx(l, 0)} mm, por el distinto nivel de las vigas: no hay sitio para soldarlas.`); }));
  const vigas = () => J.alma.map((v, i) => {
    const g = G[i], p = g.peor || { f: { M: 1, N: 0 }, bt: J.alma.length > 1 ? 0 : 1, sc: 0 }, bt = Math.max(p.bt, 1e-9), u = Math.min(1, bt), l = [['las alas del pilar a cortante', VA / bt], ['la viga', g.Rfb], ...[0, 1].flatMap(a => rst[a] ? [['las chapas', Rch(g) / bt]] : [['el alma del pilar, que se dobla', Math.min(g.fin[a] * Math.min(kn(g, p.sc) * g.Rc, g.Rp) / bt, 1 / (u / g.Re + (1 - u) / g.Ru))]])].reduce((a, b) => b[1] < a[1] ? b : a);
    const k = [0.38 * d.Avy / v.z, ...[0, 1].map(a => rst[a] ? kch : g.fin[a] * g.kc)].map(x => p.bt < 1e-3 ? Infinity : x / bt), fl = k.reduce((s, x) => s + 1 / x, 0), Si = fl > 1e-9 ? E_AC * v.z ** 2 / fl : Infinity, EIL = E_AC * v.d.Iy / v.L, kb = gen.tras ? 25 : 8;
    return { b: v.b.id, nombre: v.nombre, perp: true, M: p.f.M, N: p.f.N, comb: p.c ? p.c.nombre : '', MRd: l[1] * v.z, manda: l[0], Mpl: g.Mc, bt: p.bt, k, Si, lim: kb * EIL, art: 0.5 * EIL, clase: Si >= kb * EIL ? 'rígida' : Si <= 0.5 * EIL ? 'articulada' : 'semirrígida' };
  });
  return { paso, medidas, vigas };
}

/* ---------- Dimensionado ---------- */
/* Prueba de menos a más refuerzo, respetando lo que ha fijado el usuario, y se queda con lo primero que cumple.
   Si falla algo que las chapas no arreglan (la viga o sus soldaduras), propone igualmente las que hacen falta para lo demás */
const OPC_UNI = [[0, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [1, 1, 0, 0], [1, 1, 1, 0], [1, 1, 2, 0], [1, 1, 0, 1], [1, 1, 2, 1]];
function dimensionarUnion(J, Fz, u, gen) {
  u = u || {}; if (J.emp) return dimensionarEmpalme(J, Fz, u, gen); let mejor = null; const ajeno = new Set(['viga', 'sola', 'solv', 'gmax', 'pviga', 'psolv', 'pgmax', 'ppan', 'cfin', 'cpun', 'cpts', 'csol', 'cang', 'cala', 'calm', 'cesb', 'tcor', 'tgeo', 'pnet']), chapas = new Set(['pcha', 'solr', 'solw', 'trig']), tes = J.vigas.length > 0 && tipoRig(u, gen) === 'tes', casos = tes ? J.vigas.map((_, i) => casosTesta(J, Fz, i)) : null, Fs = tes ? [...new Set(casos.flat().map(x => x.c))].filter(Boolean) : null, dmax = tes ? J.vigas.map((_, i) => (J.d.q.b - Math.max(0, ...Fz.map(c => alaTraccion(J, c, i))) * GM2_AC / (0.9 * J.d.q.tf * J.d.fu)) / 2) : null; // dmax: el mayor agujero que admite el ala del pilar
  let bien = null; const vistos = new Set();
  buscar: for (const [rs, ri, wp, dg] of OPC_UNI) { // soldada, se queda con la primera que cumple; con chapa de testa, con la más barata, porque unas chapas pueden ahorrar tornillos
    if (J.tapa && !rs) continue; // en la cabeza del pilar, siempre una tapa
    if (J.alma.length && !(rs && ri)) continue; // con vigas empotradas al alma, siempre chapas a la altura de sus dos alas
    const c = { rs: u.rs ?? rs, ri: u.ri ?? ri, wp: u.wp ?? wp, dg: u.dg ?? dg }, k = Object.values(c).join(); if (vistos.has(k)) continue; vistos.add(k);
    if ((J.alma.length || J.ver.some(v => v.al)) && dg && !u.dg) continue; // la diagonal ocuparía el sitio de la viga perpendicular
    let tr0 = 0, previa = null; for (const tr of (J.alma.length || tes) && (c.rs || c.ri) && !u.tr ? [0, ...ESP_UNI] : [0]) for (const dt of c.dg && !u.dt ? ESP_UNI : [0]) { if (tr && tr <= tr0) continue; const D = medidasUnion(J, { ...c, dt, tr }, u, gen); if (tes) D.dmax = dmax; if (!tr) tr0 = D.tr; // con vigas perpendiculares o con chapa de testa, chapas más gruesas si hacen falta
      if (dt && dt < D.bst / (14 * D.eps)) continue; const kr = tes ? costeRefuerzo(J, D) : 0; if (bien && kr >= bien.k) continue; const e = tes ? evaluarTesta(J, D, Fz, u, gen, casos, Fs, previa, bien ? bien.k - kr : undefined) : evaluarUnion(J, D, Fz, gen); if (!e) { tr0 = 99; break; } const p = Math.max(1.0001, ...e.comp.filter(q => !ajeno.has(q.id)).map(q => q.eta)); if (tes && !e.bien) previa = D.te; if (!mejor || p < mejor.p - 1e-9 || (p < mejor.p + 1e-9 && e.eta < mejor.e.eta - 1e-9)) mejor = { D, e, p }; if (e.nunca && p <= 1.0001) break buscar; if (e.cumple) { if (!tes) return { J, D, ...e }; const k = kr + D.te.reduce((s, P) => s + costeTesta(P), 0); if (!bien || k < bien.k) bien = { D, e, k }; tr0 = 99; break; } if (!e.comp.some(q => chapas.has(q.id) && q.eta > 1.0001)) tr0 = 99; if (dt && !e.comp.some(q => q.id === 'panel' && q.eta > 1.0001)) break; } // una diagonal más gruesa solo ayuda al panel
  }
  if (tes && !bien && !u.tc && !mejor.e.nunca && mejor.e.comp.some(q => /^(tfil|tcor|viga|comp|panel)$/.test(q.id) && q.eta > 1.0001)) { const r = dimensionarUnion(J, Fz, { ...u, tc: '10.9' }, gen); if (r.cumple || r.eta < mejor.e.eta - 1e-6) return r; } // si no basta con tornillos 8.8, 10.9
  if (bien) mejor = bien; else if (mejor.e.parte) mejor.e = evaluarUnion(J, mejor.D, Fz, gen); return { J, D: mejor.D, ...mejor.e };
}
function comprobarUniones(m, R) { const { lista, otras } = nudosUnion(m), gen = validarUni(m.uni), l = lista.map(J => ({ id: J.id, ...dimensionarUnion(J, esfuerzosUnion(J, R), m.nudo(J.id).uni, gen) })); momentosSemi(R, l); return { otras, lista: l }; }
/* Sin resultados, las de los nudos que no han cambiado no se vuelven a buscar: así se puede dibujar tras cada cambio */
let _unionesVistas = new Map();
const claveUnion = (J, u, gen) => JSON.stringify([u, gen, J.emp || 0, J.llegan || 0, J.nombre, J.base.sec, !!J.ab, !!J.ar, J.tapa, J.cambia, [J.ab, J.ar].map(b => b && (b.i === J.id ? b.ri : b.rj)), [-1, 0, 1].map(k => [J.fin, J.ini, J.cara].map(f => f(k * J.d.q.h / 2))), [...J.vigas, ...J.alma, ...J.ver].map(v => [v.al, v.nombre, v.b.sec, v.por, v.s, v.sup, v.inf, v.inf0, v.tan, v.co, v.xo, v.L, v.ca, v.bies, v.lad, v.enr])]);
/* Las mismas, guardadas mientras no cambie el modelo, y con su nudo: de. Sin R, solo sus medidas */
function unionesDe(m, R) {
  const k = R ? 'uni' : 'uni0', g = m._memo && m._memo.get(k); if (g && g.R === R) return g.v; let v; if (R) v = comprobarUniones(m, R); else { const { otras, lista } = nudosUnion(m), gen = validarUni(m.uni), antes = _unionesVistas; _unionesVistas = new Map(); v = { otras, lista: lista.map(J => { const u = m.nudo(J.id).uni, k = claveUnion(J, u, gen), r = antes.get(k) || dimensionarUnion(J, [], u, gen); _unionesVistas.set(k, r); return { id: J.id, ...r, J, sin: true }; }) }; }
  v.de = new Map(v.lista.map(r => [r.id, r])); if (m._memo) m._memo.set(k, { R, v }); return v;
}
/* Momento en cada extremo contando con lo que ceden, a la vez, todas las uniones que no llegan a rígidas. Cada una es un muelle S entre la viga y el
   nudo, que gira φ = M/S. Con g, el momento que da en un muelle el giro unidad de otro en la estructura completa: M = M0 + g·M/S. Así entra también lo que
   gira el pilar. S es la rigidez inicial hasta 2/3 de Mj,Rd; por encima, la mitad, o la tercera parte entre dos vigas (EN 1993-1-8 5.1.2 y tabla 5.2). Deja en cada viga Mr, el momento así reducido */
function momentosSemi(R, lista) {
  const deB = new Map(R.P.E.map(e => [e.b.id, e])), mu = lista.flatMap(r => r.vigas.filter(v => v.clase !== 'rígida' && v.comb).map(v => ({ v, e: deB.get(v.b), d: todasUnion(r.J).find(q => q.b.id === v.b).lado ? 10 : 4, S: v.Si * (r.J.emp ? 2 : 1) /* en un empalme, lo que cede se reparte entre las dos vigas */ / (Math.abs(v.M) > 2 / 3 * v.MRd ? r.J.emp ? 3 : 2 : 1) / 1e6 }))), n = mu.length, G = new Map();
  for (const nombre of new Set(mu.map(q => q.v.comb))) {
    const c = R.casos.find(q => q.nombre === nombre), k = [...c.activos].join(); if (!G.has(k)) { const U = mu.map(q => R.giro(q.e, q.d, c.activos)); G.set(k, mu.map(p => mu.map((q, j) => { const ul = movTramo(p.e, U[j]); let s = p.e === q.e ? -p.e.cd.K[p.d * 12 + q.d] : 0; for (let i = 0; i < 12; i++) s += p.e.cd.K[p.d * 12 + i] * ul[i]; return s; }))); }
    const g = G.get(k), M0 = mu.map(q => c.F[q.e.k][q.d]), A = mu.map((_, i) => [...mu.map((q, j) => (i === j ? 1 : 0) - g[i][j] / q.S), M0[i]]);
    for (let i = 0; i < n; i++) { let p = i; for (let q = i; q < n; q++) if (Math.abs(A[q][i]) > Math.abs(A[p][i])) p = q; [A[i], A[p]] = [A[p], A[i]]; for (let q = i + 1; q < n; q++) { const f = A[q][i] / A[i][i]; if (f) for (let j = i; j <= n; j++) A[q][j] -= f * A[i][j]; } }
    const x = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
    mu.forEach((q, i) => { if (q.v.comb === nombre) q.v.Mr = Math.abs(M0[i]) > 1e-6 ? q.v.M * x[i] / M0[i] : q.v.M; });
  }
}

/* ---------- Chapas en el espacio ---------- */
/* Alturas de las chapas de continuidad: [{t en la cara, s, tan, a}] sin repetir las que coinciden */
function nivelesUnion(J, D) { const l = [], h = J.d.q.h, rem = J.tapa ? (J.fin(h / 2) - J.fin(-h / 2)) / h : 0; // la tapa sigue el corte del pilar
  for (const [a, k] of [[0, D.rs], [1, D.ri]]) if (k) for (const v of J.vigas) { const t = a ? v.inf + v.tfi / 2 : v.sup - v.tf / 2; if (!l.some(q => q.a === a && Math.abs(q.t - t) < D.tr)) l.push({ a, t, s: v.s, tan: a ? 0 : v.s * rem }); }
  for (const [a, k] of [[0, D.rs], [1, D.ri]]) if (k) for (const v of J.alma) { const t = a ? v.inf + v.tf / 2 : v.sup - v.tf / 2; if (!l.some(q => q.a === a && Math.abs(q.t - q.tan * J.d.q.h / 2 - t) < D.tr)) l.push({ a, t, s: 1, tan: 0, p: true }); } return l; } // las perpendiculares, con su nivel en el eje del pilar
/* Extremos de la diagonal en el alma: del ala traccionada de la viga mayor a la comprimida, con el momento m */
function diagonalUnion(J, m = 1) { const v = J.vigas.reduce((a, b) => b.z > a.z ? b : a), x = J.d.q.h / 2 - J.d.q.tf, a = v.sup - v.tf / 2, b = v.inf + v.tfi / 2; return m >= 0 ? [[v.s * x, a], [-v.s * x, b]] : [[v.s * x, b], [-v.s * x, a]]; }
/* Prismas {o, a, b, c} en metros: esquina y tres aristas */
function solidosUnion(r) {
  const { J, D } = r, q = J.d.q, P = (x, t, y) => V.add(J.O, V.add(V.add(V.mul(J.zc, x / 1000), V.mul(J.up, t / 1000)), V.mul(J.yc, y / 1000))), L = [], pon = (p0, p1, e, y0, y1) => { const u = [p1[0] - p0[0], p1[1] - p0[1]], l = Math.hypot(...u), n = [-u[1] / l * e / 2, u[0] / l * e / 2], o = P(p0[0] - n[0], p0[1] - n[1], y0); L.push({ o, a: V.sub(P(p1[0] - n[0], p1[1] - n[1], y0), o), b: V.sub(P(p0[0] + n[0], p0[1] + n[1], y0), o), c: V.sub(P(p0[0] - n[0], p0[1] - n[1], y1), o) }); };
  const x = q.h / 2 - q.tf, w = q.tw / 2, dos = (a, b, e) => { pon(a, b, e, w, w + D.bst); pon(a, b, e, -w - D.bst, -w); };
  for (const n of nivelesUnion(J, D)) dos([n.s * x, n.t - n.tan * q.tf], [-n.s * x, n.t - n.tan * (q.tf + 2 * x)], D.tr); if (D.dg) dos(...diagonalUnion(J, r.vigas.filter(v => !v.perp).reduce((a, v) => Math.abs(v.M) > Math.abs(a) ? v.M : a, 0)), D.dt);
  if (D.wp) { const v = todasUnion(J).reduce((a, b) => b.z > a.z ? b : a), t = (v.sup + v.inf) / 2, h = Math.min(D.lsw / 2, J.fin(0) - t); for (const s of D.wp > 1 ? [1, -1] : [1]) pon([0, Math.max(t - D.lsw / 2, J.ini(0))], [0, t + h], D.bs, s * w, s * (w + D.wt)); }
  if (D.me) L.push(chapaMedia(r)); J.vigas.forEach((v, i) => { if (!v.ca || !D.v[i].rp) return; const c = contornoCartela(v, D.v[i].trp).ch, p = v.d.q, m = (a, b) => [v.s * (q.h / 2 + (a[0] + b[0]) / 2), (a[1] + b[1]) / 2]; for (const g of [1, -1]) pon(m(c[0], c[1]), m(c[2], c[3]), D.v[i].trp, v.xo + g * p.tw / 2, v.xo + g * p.b / 2); });
  return L;
}
