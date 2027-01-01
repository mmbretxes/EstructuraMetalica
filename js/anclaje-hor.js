/* Placas de anclaje del acero que llega a un elemento de hormigón: cabeza de pilar, cara de arriba, costado o punta de una viga, costado de un pilar y coronación, canto o cara de un muro.
   Es la misma comprobación que la placa de un pilar sobre su zapata (placas.js), hecha en el plano de la cara y con el hormigón que hay de verdad a su alrededor.
   Ejes de la placa: u y v en su plano, n hacia fuera del hormigón, con u × v = n. En una cara vertical u es horizontal y v va hacia arriba; en una horizontal, u es la dirección del elemento más próxima a X.
   N positivo si aprieta contra el hormigón. Unidades del cálculo: N y mm; posiciones en el espacio, en m */
'use strict';
const CERCO_HOR = 10, EC_HOR = 60; // CERCO_HOR: grueso supuesto de los cercos, que quedan por fuera de los pernos (mm); EC_HOR: de la cara a donde cae la carga en un apoyo que se separa de ella (mm)
const _matHor = { madera: 'de madera', aluminio: 'de aluminio' };

/* Hormigón que hay a lo largo de la barra q, medido desde el nudo inicial de su pieza y sobre su eje: [a, b] en m. Cuenta la prolongación en otras piezas iguales y alineadas; propia es solo la de esta */
function largoHormigon(m, so, p) {
  const z = m.pieza(so.id), e = ejesLocales(m.pos(z.i), m.pos(z.j), z.giro), T = trozosBarra(m, z), A = T[0].a, en = q => V.dot(V.sub(q, A), e.x), I = T.map(t => [en(t.a) + (t.ci ? t.ci.c : 0), en(t.b) - (t.cj ? t.cj.c : 0)]), s = en(p), cerca = ([a, b]) => Math.max(a - s, s - b), propia = I.reduce((x, y) => cerca(y) < cerca(x) ? y : x), r = [...propia];
  const sec = JSON.stringify(z.sec), otras = m.piezas().filter(q => q.pz !== z.pz && q.sec.mat === 'hormigon' && JSON.stringify(q.sec) === sec).map(q => ({ q, f: ejesLocales(m.pos(q.i), m.pos(q.j), q.giro) })).filter(({ q, f }) => Math.abs(V.dot(f.x, e.x)) > 0.99999 && Math.abs(V.dot(f.y, e.y)) > 0.9999 && V.len(V.cross(V.sub(V.add(m.pos(q.i), encuentros(m).desf.get(q.bs[0].id) || [0, 0, 0]), A), e.x)) < 0.002);
  for (let k = 0; k < otras.length; k++) for (const { q } of otras) for (const t of trozosBarra(m, q)) { const l = [en(t.a), en(t.b)].sort((a, b) => a - b), c = [t.ci ? t.ci.c : 0, t.cj ? t.cj.c : 0], inv = en(t.a) > en(t.b); l[0] += inv ? c[1] : c[0]; l[1] -= inv ? c[0] : c[1]; if (l[0] <= r[1] + 0.002 && l[1] > r[1]) r[1] = l[1]; if (l[1] >= r[0] - 0.002 && l[0] < r[0]) r[0] = l[0]; }
  return { z, e, A, r, propia };
}
/* Cara del hormigón so en el plano que pasa por p con normal n: { u, v, h (fondo, m), lim: {x0, x1, y0, y1} respecto a O (m), yMala }, o { por } */
function caraHormigon(m, so, p, n, O) {
  const H = largoHormigon(m, so, p), { e, A, r } = H, q = propiedades(H.z.sec), cir = H.z.sec.tipo !== 'rect' && !esPantalla(H.z.sec), k = [e.x, e.y, e.z].findIndex(w => Math.abs(V.dot(w, n)) > 0.9998); if (k < 0) return { por: 'la cara del hormigón no queda perpendicular a sus lados en ese punto' }; if (cir && k) return { por: 'llega al costado de un pilar redondo, y una placa plana no asienta en él' };
  const cua = Math.SQRT1_2 / 1000 / 2, Y = cir ? [-cua * q.b, cua * q.b] : [q.y0 / 1000, q.y1 / 1000], Z = cir ? [-cua * q.h, cua * q.h] : [q.z0 / 1000, q.z1 / 1000], ejes = [[e.x, r], [e.y, Y], [e.z, Z]], pl = ejes.filter((_, i) => i !== k); // de un pilar redondo, el cuadrado que cabe dentro
  let u, v; if (Math.abs(n[2]) > 0.7) { u = pl.map(a => a[0]).reduce((a, b) => Math.abs(b[0]) > Math.abs(a[0]) + 1e-6 ? b : a); if (u[0] < -1e-9 || (Math.abs(u[0]) < 1e-9 && u[1] < 0)) u = V.mul(u, -1); v = V.cross(n, u); } else { v = pl.map(a => a[0]).reduce((a, b) => Math.abs(b[2]) > Math.abs(a[2]) + 1e-6 ? b : a); if (v[2] < 0) v = V.mul(v, -1); u = V.cross(v, n); }
  const lado = w => { const [a, l] = pl.find(x => Math.abs(V.dot(x[0], w)) > 0.9), s = V.dot(a, w) > 0 ? 1 : -1, o = V.dot(V.sub(O, A), a); return l.map(x => s * (x - o)).sort((x, y) => x - y); }, X = lado(u), W = lado(v), L = ejes[k][1], h = k ? L[1] - L[0] : Math.max(0, V.dot(n, e.x) > 0 ? V.dot(V.sub(p, A), e.x) - r[0] : r[1] - V.dot(V.sub(p, A), e.x));
  let yMala = null; if (Math.abs(n[2]) <= 0.7) { // EN 1992-1-1 8.4.2: en lo alto de lo que se hormigona de una vez, los pernos tumbados se agarran peor
    const vert = pl.find(x => Math.abs(V.dot(x[0], v)) > 0.9)[0] === e.x, l = vert ? H.propia.map(x => (V.dot(e.x, v) > 0 ? 1 : -1) * (x - V.dot(V.sub(O, A), e.x))).sort((x, y) => x - y) : W, alto = l[1] - l[0]; if (alto > 0.25 + 1e-6) yMala = alto <= 0.6 + 1e-6 ? l[0] + 0.25 : l[1] - 0.3; }
  return { u, v, pri: Math.abs(V.dot(pl[0][0], u)) > 0.9, h, lim: { x0: X[0], x1: X[1], y0: W[0], y1: W[1] }, yMala, pz: H.z, cir };
}

/* Extremo de la barra de metal b en el nudo id que nace en hormigón: { b, lado, so, n, p (punto del plano), d (hacia fuera), C (donde el eje corta la cara), cara (m), cs } o { b, lado, por } */
function extremoHormigon(m, id, b) {
  const lado = b.i === id ? 0 : 1, E = encuentros(m), I = E.nudos.get(id), O = m.pos(id), z = m.pieza(b.id), x = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro).x, d = lado ? V.mul(x, -1) : x, no = por => ({ b, lado, por }), nom = `B${z.id}`;
  if (b.sec.mat !== 'acero') return no(`es ${_matHor[b.sec.mat] || 'de otro material'}, y su unión con el hormigón todavía no se calcula`);
  if (I && I.modo === 'ejes') return no('el nudo está puesto «sin recortar»: elige otro encuentro para que la barra acabe en la cara del hormigón');
  if (I && I.cortas.includes(b.id)) return no('es tan corta que casi toda queda dentro del hormigón');
  const q = corteDe(m, b, lado), otro = z.bs.find(t => t.id !== b.id && (t.i === id || t.j === id)); let so, n, p;
  if (q && q.so) { so = m.barra(q.so); n = q.n; p = q.p; if (so.sec.mat !== 'hormigon') return no(`se une a ${m.nombreBarra(so.id)}, que no es de hormigón`); }
  else { // continúa en línea a un elemento de hormigón que acaba ahí: la cara es la del extremo de este
    const h = m.barras.find(t => (t.i === id || t.j === id) && t.sec.mat === 'hormigon' && V.dot(V.norm(V.sub(m.pos(t.i === id ? t.j : t.i), O)), d) < -0.9995); if (!h || q || otro) return no('pasa por encima del hormigón sin acabar en él, y el apoyo de una viga que pasa todavía no se calcula. Si acaba en su cara, elige «General» en el encuentro de barras de ese nudo'); so = h; n = d; p = V.add(O, E.desf.get(h.id) || [0, 0, 0]); }
  if (otro) return no(`es una sola barra a los dos lados del hormigón, que no puede atravesar: sepárala en tramos en N${id} y cada lado llevará su placa`);
  const G = V.add(O, E.desf.get(b.id) || [0, 0, 0]), cs = V.dot(d, n); if (cs < 0.5) return no('llega casi pegada a la cara del hormigón: a más de 60° de su perpendicular'); const cara = V.dot(V.sub(p, G), n) / cs;
  return { b, lado, so, n, p, d, C: V.add(G, V.mul(d, cara)), cara, cs };
}

/* Contorno de la sección en el plano de la placa, en mm y respecto a O, siguiendo el eje de la barra: { ejes } si llega recta y centrada, o { pol, tes } */
function huellaHormigon(m, x, u, v, O) {
  const e = ejesLocales(m.pos(x.b.i), m.pos(x.b.j), x.b.giro), o = [u, v].map(a => V.dot(V.sub(x.C, O), a) * 1000), pl = w => { const q = V.sub(w, V.mul(e.x, V.dot(x.n, w) / V.dot(x.n, e.x))); return [V.dot(q, u), V.dot(q, v)]; }, a = pl(e.y), b = pl(e.z), g = P => P.map(([y, z]) => [o[0] + a[0] * y + b[0] * z, o[1] + a[1] * y + b[1] * z]);
  const recta = x.cs > 0.99999 && Math.hypot(...o) < 0.05, pol = geometriaSeccion(x.b.sec, 3).map(q => ({ ext: g(q.ext), hueco: q.hueco ? g(q.hueco) : null })), pf = (PERFILES[x.b.sec.tipo] || {})[x.b.sec.perfil] || {}, t = [pf.tw || pf.t || 10, pf.tf || pf.t || 10];
  return { sec: x.b.sec, ejes: [a, b], ...(recta ? {} : { pol, tes: [Math.min(...t), Math.max(...t)] }) };
}
/* Une las secciones de varias barras que comparten placa */
function _seccionJunta(L) {
  if (L.length === 1) { L[0].partes = [L[0]]; return L[0]; } const dist = (x, y) => Math.min(...L.map(s => s.dist(x, y))), c = L.map(s => s.caja);
  return { pol: L.flatMap(s => s.pol), seg: L.flatMap(s => s.seg), cord: L.flatMap(s => s.cord), I: L[0].I.map((_, k) => L.reduce((a, s) => a + s.I[k], 0)), dist, tmin: Math.min(...L.map(s => s.tmin)), tmax: Math.max(...L.map(s => s.tmax)), caja: [Math.min(...c.map(q => q[0])), Math.max(...c.map(q => q[1])), Math.min(...c.map(q => q[2])), Math.max(...c.map(q => q[3]))], grado: L[0].grado, mallas: new Map(), cartelas: new Map(), C: [], dueno: (x, y) => [dist(x, y), -1], partes: L };
}

/* Los datos fijados en una placa, tras girarla con f: van en los ejes de su cara, que se eligen igual que en caraHormigon. J.pri: su u era el primer eje del hormigón */
function girarPlaca(pl, f, J) {
  const U = f(J.u), W = f(J.v), n = f(J.n), [a, b] = J.pri ? [U, W] : [W, U]; let u, v;
  if (Math.abs(n[2]) > 0.7) { u = Math.abs(b[0]) > Math.abs(a[0]) + 1e-6 ? b : a; if (u[0] < -1e-9 || (Math.abs(u[0]) < 1e-9 && u[1] < 0)) u = V.mul(u, -1); v = V.cross(n, u); }
  else { v = Math.abs(b[2]) > Math.abs(a[2]) + 1e-6 ? b : a; if (v[2] < 0) v = V.mul(v, -1); u = V.cross(v, n); }
  const giro = Math.abs(V.dot(u, W)) > 0.7, o = { ...pl }, d = V.add(V.mul(U, pl.px || 0), V.mul(W, pl.py || 0)), pon = (k, x) => { delete o[k]; if (x !== undefined && x !== null) o[k] = x; };
  if (giro) for (const [a, b] of [['pa', 'pb'], ['ex', 'ey'], ['nx', 'ny']]) { pon(a, pl[b]); pon(b, pl[a]); } if (giro && (pl.cart === 'x' || pl.cart === 'y')) o.cart = pl.cart === 'x' ? 'y' : 'x';
  const x = [pl.px, pl.py].map(q => q !== undefined && q !== null); if (giro) x.reverse(); pon('px', x[0] ? _red(V.dot(d, u), 1e5) + 0 : null); pon('py', x[1] ? _red(V.dot(d, v), 1e5) + 0 : null); return o;
}

/* Lo que se sabe de la placa sin calcular: barras, cara, hormigón, huellas y cómo desliza. Los datos fijados son los de la primera barra que los tenga */
function prepararPlacaHor(m, id, t, g) {
  const L = [...g].sort((a, b) => m.pieza(a.b.id).id - m.pieza(b.b.id).id || a.b.id - b.b.id), a = L[0], O = a.C, F = caraHormigon(m, a.so, a.p, a.n, O), nom = x => m.nombreBarra(x.b.id), no = por => ({ id, por, L }); if (F.por) return no(F.por);
  const { u, v } = F, n = V.cross(u, v), lb = L.map(x => { const q = dirsDeslizante(m, x.b, x.lado); return { q, men: Math.abs(n[2]) <= 0.7 && q.some(w => Math.abs(V.dot(w, n)) > 0.02), x: q.some(w => Math.abs(V.dot(w, u)) > 0.02), y: q.some(w => Math.abs(V.dot(w, v)) > 0.02) }; }), k = lb.map(q => q.men ? 'm' : q.q.length === 1 && (q.x || q.y) ? 'd' + Math.round((Math.atan2(q.q[0][1], q.q[0][0]) / _rad + 360) % 180) % 180 : `${+q.x}${+q.y}`);
  if (new Set(k).size > 1) return no(`${L.map(nom).join(' y ')} comparten placa, y no todas se mueven igual: pon en sus extremos el mismo apoyo`);
  const hu = L.map(x => huellaHormigon(m, x, u, v, O)), S = _seccionJunta(L.map((x, i) => { const s = seccionPlaca(hu[i]); s.nom = nom(x); s.incl = x.cs < Math.cos(Math.PI / 6) - 1e-6; return s; })), c = S.caja.map(q => q / 1000), sec = F.pz.sec, h = horDe(sec);
  const pil = { x0: c[0], x1: c[1], y0: c[2], y1: c[3], w1: c[1] - c[0], w2: c[3] - c[2], placa: true, barra: m.pieza(a.b.id).id, sec: a.b.sec, ejes: hu[0].ejes, lisa: L.length > 1 || !!hu[0].pol }, lim = F.lim;
  const s = Math.max(lim.x0 - c[0], c[1] - lim.x1, lim.y0 - c[2], c[3] - lim.y1); if (s > 0.0005) return no(`${L.length > 1 ? 'las barras no caben' : 'el perfil no cabe'} en la cara ${F.cir ? 'del cuadrado que cabe dentro del pilar redondo' : 'del hormigón'}: ${L.length > 1 ? 'asoman' : 'asoma'} ${_fx(s * 1000, 0)} mm${L.some(x => x.cs < 0.95) ? '. Al llegar inclinada ocupa más: prueba con otro enrase, un perfil menor o un hormigón mayor' : ''}`);
  const rec = recNomHor(fckDe(sec), h) + CERCO_HOR, zap = { cara: true, x0: lim.x0 * 1000, x1: lim.x1 * 1000, y0: lim.y0 * 1000, y1: lim.y1 * 1000, h: F.h * 1000, fck: fckDe(sec), rec, sop: `${esPantalla(sec) ? 'el muro' : Math.abs(ejesLocales(m.pos(F.pz.i), m.pos(F.pz.j), 0).x[2]) > 0.7 ? 'el pilar' : 'la viga'} B${F.pz.id}`, bar: L.map(nom).join(' y '), hacia: haciaHor(u, v, n), ...(lb[0].men ? { men: true } : {}), ...(F.yMala === null ? {} : { yMala: F.yMala * 1000 }) };
  return { id, t, L, k: a.b.id + '/' + a.lado, O, u, v, n, pri: F.pri, S, pil, zap, lim, h: F.h, rec, men: lb[0].men, des: lb[0].men || !(lb[0].x || lb[0].y) ? null : lb[0].q, desliza: lb.some(q => q.q.length), so: F.pz, fyk: ACEROS_ARMAR[h.ac], pl: L.map(x => extremoDe(x.b, x.lado).pl).find(Boolean) || null, vert: Math.abs(n[2]) <= 0.7, baja: n[2] < -0.7, hu };
}
/* Cómo se dice hacia qué borde se va el cortante: [−u, +u, −v, +v] */
function haciaHor(u, v, n) {
  if (Math.abs(n[2]) <= 0.7) return ['hacia un lado', 'hacia un lado', 'hacia abajo', 'hacia arriba']; return [u, v].flatMap(w => { const k = [0, 1].find(i => Math.abs(w[i]) > 0.9999); return [-1, 1].map(s => k === undefined ? 'hacia un lado' : `hacia ${s * w[k] > 0 ? '+' : '−'}${'XY'[k]}`); });
}
/* Fuerzas de cada barra sobre el hormigón en todas las ELU, en los ejes de la placa y respecto a O */
function combosPlacaHor(m, R, J, ec) {
  const { u, v, n, O } = J, ms = J.L.map(x => ({ x, e: R.P.E.find(e => e.b.id === x.b.id), r: V.mul(V.sub(x.C, O), 1000), tip: tipoExtremo(x.lado ? x.b.rj : x.b.ri), lib: dirsDeslizante(m, x.b, x.lado) })), mov = (e, x, c) => e.des.filter(q => q.lado === x.lado).reduce((s, q) => V.add(s, V.mul(q.v, 1000 * c.u[q.dof])), [0, 0, 0]), sep = (e, x, c) => V.dot(mov(e, x, c), n); // lo que se mueve, y lo que con ello se aparta de la cara
  return R.casos.filter(c => c.tipo === 'ELU').map(c => {
    const partes = ms.map(({ x, e, r, tip, lib }) => {
      const q = _alNudo(R, x.b, x.lado, c, Math.max(0, x.cara)), dp = R.cuerda(c, e, x.lado); let F = V.add(q.F, V.mul(dp, 1000)), Mo = q.Mo; if (tip) Mo = V.mul(e.R[0], V.dot(Mo, e.R[0])); // rótula: solo pasa el torsor
      for (const [i, w] of lib.entries()) { const g = i ? V.norm(V.sub(w, V.mul(lib[0], V.dot(w, lib[0])))) : w; F = V.sub(F, V.mul(g, V.dot(F, g))); } // hacia donde desliza no hay fuerza
      const T = V.add(Mo, V.cross(J.men ? V.add(V.add(r, mov(e, x, c)), V.mul(n, ec + Math.max(0, -sep(e, x, c)))) : r, F)); return { N: -V.dot(F, n), Vx: V.dot(F, u), Vy: V.dot(F, v), Mx: V.dot(T, u), My: V.dot(T, v), Mz: V.dot(T, n) };
    });
    return { nombre: c.nombre, ...(J.men ? { sep: ms.reduce((s, { x, e }) => { const v = sep(e, x, c); return Math.abs(v) > Math.abs(s) ? v : s; }, 0), topa: Math.max(0, ...ms.map(({ x, e }) => -sep(e, x, c))) } : {}), partes, ...Object.fromEntries(['N', 'Vx', 'Vy', 'Mx', 'My', 'Mz'].map(k => [k, partes.reduce((s, p) => s + p[k], 0)])) };
  });
}
/* Lo más que se mueve en el cálculo el extremo deslizante de esas barras, en m */
const corridoHor = (R, L) => Math.max(0, ...L.flatMap(x => { const e = R.P.E.find(e => e.b.id === x.b.id), q = e.des.filter(q => q.lado === x.lado); return R.casos.map(c => Math.hypot(...q.map(d => c.u[d.dof]))); }));

/* Dimensiona o comprueba una placa. El cono se confía primero al hormigón; si no puede, a una armadura que lo cose.
   aj: lo que se le impone para no estorbar a otras: h, fondo disponible (m); ey, distancia al borde de las filas de pernos (mm); cose, cono cosido con armadura */
function calcularPlacaHor(m, R, J, aj = {}) {
  const pl = J.pl || {}, u = { ...validarPlaca(), ...(aj.ey ? { ey: aj.ey } : {}), ...pl }, ec = pl.ec ?? EC_HOR, combs = combosPlacaHor(m, R, J, ec), s = J.desliza ? corridoHor(R, J.L) : 0, car = recorridoPlaca(u, s), des = J.des ? deslizaPlaca(J.des, J.u, J.v, car, s * 1000) : null;
  const z = { pl: u, pa: pl.pa || 0, pb: pl.pb || 0, px: pl.px ?? null, py: pl.py ?? null, sx: 0, sy: 0, h: aj.h || J.h, lim: J.lim }, zap = { ...J.zap, ...(des ? { des } : {}), ...(J.men ? { corre: { car, mov: s * 1000, topa: Math.max(0, ...combs.map(c => c.topa)) } } : {}) }, C = { pla: m.cim.pla, rec: J.rec / 1000 }, hacer = cose => ({ ...disenarPlaca(J.S, J.pil, z, cose ? { ...zap, cose: J.fyk } : pl.cs ? zap : { ...zap, otra: true }, C, combs, null, false), cose });
  let r = pl.cs === 'si' || aj.cose ? hacer(true) : hacer(false); if (!pl.cs && !aj.cose && r.malas.some(q => q.id === 'cono')) { const c = hacer(true), e = q => Math.max(0, ...q.malas.map(w => w.eta)); if (c.cumple || e(c) < e(r)) r = c; }
  return { ...r, combs, car, ec, corrido: s, des, z, zapR: r.cose ? { ...zap, cose: J.fyk } : zap, fija: !!J.pl };
}
const NOTAS_HOR = J => [
  J.men ? 'El extremo se separa de la cara al deslizar: la placa va fija y la carga cae en una ménsula o en un angular soldado a ella. Esa pieza, con su agujero rasgado, todavía no se calcula.' : '',
  J.S.partes.some(s => s.incl) ? `${J.S.partes.filter(s => s.incl).map(s => s.nom).join(' y ')} llega${J.S.partes.filter(s => s.incl).length > 1 ? 'n' : ''} a la placa con menos de 60°: se suelda a tope, con penetración completa (EN 1993-1-8, 4.3.2.1).` : '',
  pisanHor(J) ? 'Las barras se pisan en la placa: hay que cortar una contra otra y soldarlas también entre sí.' : '',
].filter(Boolean);
/* ¿Se pisan las huellas de dos barras de una misma placa? */
function pisanHor(J) { const P = J.S.partes; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if ([[P[i], P[j]], [P[j], P[i]]].some(([a, b]) => a.pol.some(q => q.ext.some(([x, y]) => b.pol.some(w => _dentro(x, y, w.ext)))) || a.cord.some(c => [0.25, 0.5, 0.75].some(t => b.pol.some(w => _dentro(c[0] + t * c[4], c[1] + t * c[5], w.ext)))))) return true; return false; }

/* Distancia mínima entre dos segmentos */
function _distSegmentos(a, b, c, d) {
  const u = V.sub(b, a), v = V.sub(d, c), w = V.sub(a, c), A = V.dot(u, u), B = V.dot(u, v), C = V.dot(v, v), D = V.dot(u, w), E = V.dot(v, w), k = A * C - B * B, li = t => Math.max(0, Math.min(1, t)); let s = k > 1e-9 * A * C ? li((B * E - C * D) / k) : 0, t = C ? li((B * s + E) / C) : 0; s = A ? li((B * t - D) / A) : 0; t = C ? li((B * s + E) / C) : 0;
  let r = V.len(V.sub(V.add(a, V.mul(u, s)), V.add(c, V.mul(v, t)))); if (k <= 1e-9 * A * C) for (const [p, q, x] of [[a, b, c], [a, b, d], [c, d, a], [c, d, b]]) { const g = V.sub(q, p), h = li(V.dot(V.sub(x, p), g) / V.dot(g, g)); r = Math.min(r, V.len(V.sub(x, V.add(p, V.mul(g, h))))); } return r;
}
const puntoHor = (r, x, y, z = 0) => V.add(r.J.O, V.add(V.add(V.mul(r.J.u, x / 1000), V.mul(r.J.v, y / 1000)), V.mul(r.J.n, z / 1000))); // de los ejes de la placa (mm) al espacio (m)
const cercaHor = (a, b) => a.J.so.pz === b.J.so.pz || V.len(V.sub(a.J.O, b.J.O)) < 1.5;
/* ¿Tropiezan por dentro los pernos de dos placas, o sus patillas? */
function crucesHor(a, b) { const eje = r => r.B.flatMap(([x, y], i) => { const z = r.p.d / 2 - r.p.L, q = r.p.ext === 'patilla' && r.pats[i]; return [[puntoHor(r, x, y), puntoHor(r, x, y, -r.p.L)], ...(q ? [[puntoHor(r, x, y, z), puntoHor(r, x + q[0] * r.p.pat, y + q[1] * r.p.pat, z)]] : [])]; }), A = eje(a), B = eje(b), min = (a.p.d + b.p.d) / 2000 + 0.001; return A.some(([p, q]) => B.some(([s, t]) => _distSegmentos(p, q, s, t) < min)); }
/* La misma placa con algo cambiado, solo comprobada: null si así deja de cumplir */
function probarHor(r, x) { const p = { ...r.p, ...x }, q = comprobarPlaca(r.J.S, p, r.z, r.zapR, r.combs); return q.cumple || (!r.cumple && q.vale === r.vale) ? { ...q, p } : null; }
const mismaCara = (a, b) => a.J.so.pz === b.J.so.pz && V.dot(a.J.n, b.J.n) > 0.9999 && Math.abs(V.dot(V.sub(b.J.O, a.J.O), a.J.n)) < 0.002, entreHor = (a, b) => { const q = V.sub(b.J.O, a.J.O); return [V.dot(q, a.J.u) * 1000, V.dot(q, a.J.v) * 1000]; };
/* Placas vecinas en una misma cara: si sus conos de hormigón se tocan, el hormigón tiene que aguantar la suma de lo que tiran (EN 1992-4, 7.2.1.4: el grupo son todos los pernos a menos de 3·hef). Si no puede, se cosen con armadura las que no lo tengan prohibido.
   Con fin, además, deja escrita la comprobación conjunta */
function conosVecinos(lista, hacer, fin) {
  const L = lista.filter(r => r.p && r.Ts), G = [], junto = (a, b) => { if (!mismaCara(a, b)) return false; const [dx, dy] = entreHor(a, b), h = 1.5 * (a.p.L + b.p.L); return a.B.some(p => b.B.some(q => Math.hypot(q[0] + dx - p[0], q[1] + dy - p[1]) < h)); };
  for (const r of L) { const t = G.filter(g => g.some(q => junto(q, r))); G.push([r, ...t.flat()]); for (const g of t) G.splice(G.indexOf(g), 1); }
  for (const g of G) if (g.length > 1) {
    g.sort((a, b) => L.indexOf(a) - L.indexOf(b)); const a = g[0], z = a.J.zap, Z = [z.x0, z.x1, z.y0, z.y1], pos = l => l.flatMap(r => { const [dx, dy] = entreHor(a, r); return r.B.map(([x, y]) => [x + dx, y + dy]); }), otras = (l, r) => l.filter(q => q !== r).map(q => q.nombre).join(' y ');
    const tiro = l => tiroConjunto(l, pos(l), Z, a.combs);
    let l = g.filter(r => !r.cose), t = l.length > 1 ? tiro(l) : null;
    if (t && t.eta > 1.0001) { const c = l.filter(r => (r.J.pl || {}).cs !== 'no'); if (c.length) { for (const r of c) Object.assign(r, hacer(r, { ...r.aj, cose: true })); l = g.filter(r => !r.cose); t = l.length > 1 ? tiro(l) : null; } }
    if (!fin) continue; if (t) for (const r of l) anotarHor(r, NOTA_CONO(t, otras(l, r)));
    const e = empujeConjunto(g, pos(g), Z, g.map(r => r.combs), g.some(r => r.cose) ? 0.75 : 1); if (e) for (const r of g) anotarHor(r, NOTA_PRY(e, otras(g, r)));
  }
}
/* Añade una comprobación a una placa ya calculada, sin tocar la guardada */
function anotarHor(r, q) { r.comp = [...r.comp, q]; r.eta = Math.max(r.eta, q.eta); if (q.eta > 1.0001) { r.malas = [...r.malas, q]; r.cumple = r.vale = false; } }
/* Quita los cruces de pernos que se pueden evitar: girando sus patillas; en caras opuestas, con pernos que no pasen de la mitad; en caras contiguas, corriendo un poco una de las dos placas. Si así alguna no cumple, se queda como estaba */
function evitarCruces(lista, hacer) {
  const L = lista.filter(r => r.p), corta = r => { const pl = r.J.pl || {}; if (pl.L) return r; const l = Math.floor((r.J.h * 500 - 5) / 25) * 25; if (r.p.L <= l) return r; return (l >= 100 && (probarHor(r, { L: l }) || (!pl.ext && probarHor(r, { L: l, ext: 'cabeza' })))) || (q => q.cumple || !r.cumple ? q : null)(hacer(r, { ...r.aj, h: r.J.h / 2 + 0.02 })); };
  const libre = (r, q) => q && !L.some(o => o !== r && cercaHor(o, r) && crucesHor({ ...r, ...q }, o)), gira = l => l.some(r => { if (r.p.ext !== 'patilla') return false; const n = [...molinetes(r.B, r.p, r.zapR)].length; for (let g = 0; g < n; g++) { const q = probarHor(r, { mol: g }); if (libre(r, q)) { Object.assign(r, q); return true; } } return false; });
  for (const op of [true, false]) /* primero las de caras opuestas: con pernos más cortos hay menos cruces */ for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j], k = V.dot(a.J.n, b.J.n); if (k < -0.99 !== op || !cercaHor(a, b) || !crucesHor(a, b)) continue;
    if (op && a.J.so.pz === b.J.so.pz) { const p = [corta(a), corta(b)]; if (p[0] && p[1] && !crucesHor({ ...a, ...p[0] }, { ...b, ...p[1] })) { Object.assign(a, p[0]); Object.assign(b, p[1]); continue; } }
    if (gira([b, a]) || Math.abs(k) > 0.99) continue; const pl = r => r.J.pl || {}, mueve = function* (r) { // primero la placa entera; si no, solo sus filas de pernos; al final, otra placa con las filas en ese sitio
      const t = r.p.By / 2; if (pl(r).py === undefined) for (const d of [-25, 25, -40, 40]) if (r.p.py + d - t >= r.J.zap.y0 - 0.01 && r.p.py + d + t <= r.J.zap.y1 + 0.01) yield () => probarHor(r, { py: r.p.py + d });
      if (pl(r).ey === undefined) { for (const d of [25, 40]) yield () => probarHor(r, { ey: r.p.ey + d }); for (const d of [25, 40]) yield () => (q => q.cumple || !r.cumple ? q : null)(hacer(r, { ...r.aj, ey: r.p.ey + d })); } };
    hecho: for (const r of [b, a]) for (const f of mueve(r)) { const q = f(); if (libre(r, q)) { Object.assign(r, q); break hecho; } }
  }
}
/* Placas de un mismo hormigón que se estorban: se pisan en la cara o sus pernos se cruzan por dentro */
function choquesHor(l) {
  const L = l.filter(r => r.p); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], b = L[j]; if (!cercaHor(a, b)) continue; const na = `la de ${a.nombre}`, nb = `la de ${b.nombre}`;
    if (mismaCara(a, b)) { const q = entreHor(a, b), dx = q[0] + b.p.px - a.p.px, dy = q[1] + b.p.py - a.p.py; if (Math.abs(dx) < (a.p.Bx + b.p.Bx) / 2 - 0.5 && Math.abs(dy) < (a.p.By + b.p.By) / 2 - 0.5) { a.avisos.push(`Se pisa con ${nb}: cambia sus medidas o su posición, o pon una sola placa para las dos.`); b.avisos.push(`Se pisa con ${na}: cambia sus medidas o su posición, o pon una sola placa para las dos.`); continue; } }
    if (crucesHor(a, b)) { a.avisos.push(`Dentro del hormigón, sus pernos tropiezan con los de ${b.nombre}: acórtalos o mueve una de las dos placas.`); b.avisos.push(`Dentro del hormigón, sus pernos tropiezan con los de ${a.nombre}: acórtalos o mueve una de las dos placas.`); }
  }
}

/* Todas las placas del acero sobre hormigón: { lista: [{ id (nudo), k (barra/extremo que guarda sus datos), J, nombre, ...resultado de la placa, avisos }], otras: [{ id, b, lado, nombre, por }], de: Map(nudo → [resultados]) }.
   Sin resultados válidos (R null), cada elemento lleva solo la geometría y sin: true */
function anclajesHormigon(m, R) {
  const mk = R ? 'hor' : 'hor0', g0 = m._memo && m._memo.get(mk); if (g0 && g0.R === R) return g0.v; const lista = [], otras = [], de = new Map(), hechas = R ? R._hor || (R._hor = new Map()) : null;
  const hacer = ({ J }, aj = {}) => { const ck = JSON.stringify([J.k, J.L.map(x => [x.b.id, x.b.sec, x.b.giro]), J.zap, J.h, J.pl, m.cim.pla, J.fyk, aj]); if (!hechas.has(ck)) hechas.set(ck, calcularPlacaHor(m, R, J, aj)); return { ...hechas.get(ck), aj }; };
  for (const { n, t, met } of arranquesHormigon(m)) {
    const G = []; for (const b of met) { if (m.largo(b) < TOL) continue; const x = extremoHormigon(m, n, b); if (x.por) { otras.push({ id: n, b, lado: x.lado, nombre: m.nombreBarra(b.id), por: x.por }); continue; } const q = G.find(q => q[0].so.pz === x.so.pz && V.dot(q[0].n, x.n) > 0.9999 && Math.abs(V.dot(V.sub(q[0].p, x.p), x.n)) < 0.002); if (q) q.push(x); else G.push([x]); }
    for (const g of G) {
      const J = prepararPlacaHor(m, n, t, g); if (J.por) { g.forEach(x => otras.push({ id: n, b: x.b, lado: x.lado, nombre: m.nombreBarra(x.b.id), por: J.por })); continue; }
      const r = { id: n, k: J.k, J, nombre: J.zap.bar, notas: NOTAS_HOR(J), avisos: [], sin: !R };
      if (R) Object.assign(r, hacer(r));
      lista.push(r); if (!de.has(n)) de.set(n, []); de.get(n).push(r);
    }
  }
  if (R) { conosVecinos(lista, hacer); evitarCruces(lista, hacer); conosVecinos(lista, hacer, true); choquesHor(lista); } const v = { lista, otras, de }; if (m._memo) m._memo.set(mk, { R, v }); return v;
}

/* Piezas de una placa en el espacio, en m: [{ tipo, B: contorno, h: vector }] */
function solidosHor(r) {
  if (!r.p) return []; const p = r.p, S = [], P = (x, y, z) => puntoHor(r, x, y, z), n = z => V.mul(r.J.n, z / 1000), pol = (x, y, R, z, N = 10) => Array.from({ length: N }, (_, i) => P(x + R * Math.cos(2 * Math.PI * i / N), y + R * Math.sin(2 * Math.PI * i / N), z)), caja = (x0, x1, y0, y1, z) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
  S.push({ tipo: 'placa', B: caja(p.px - p.Bx / 2, p.px + p.Bx / 2, p.py - p.By / 2, p.py + p.By / 2, 0), h: n(p.tp) });
  for (const q of r.C) { const pt = (s, z) => q.eje ? P(q.r[0], s, p.tp + z) : P(s, q.r[2], p.tp + z), h = V.mul(q.eje ? r.J.u : r.J.v, p.ts / 1000); S.push({ tipo: 'cartela', B: [[q.t0, 0], [q.t1, 0], [q.t1, 30], [q.hi, p.hc], [q.lo, p.hc], [q.t0, 30]].map(([s, z]) => pt(s, z)), h }); }
  r.B.forEach(([x, y], i) => {
    const tu = p.un === 'tuerca', sale = tu ? p.tp + 1.6 * p.d + (r.des ? 0.8 * p.d : 0) : 0; S.push({ tipo: 'perno', B: pol(x, y, p.d / 2, -p.L), h: n(p.L + sale) }); if (tu) S.push({ tipo: 'tuerca', B: pol(x, y, p.d * 0.85, p.tp, 6), h: n(p.d * (r.des ? 1.6 : 0.8)) });
    if (p.ext === 'cabeza') S.push({ tipo: 'cabeza', B: pol(x, y, r.dh / 2, -p.L), h: n(0.6 * p.d) });
    if (p.ext === 'patilla') { const [a, b] = r.pats[i], w = p.d / 2, q = [[-b * w, a * w], [b * w, -a * w]]; S.push({ tipo: 'perno', B: [[q[0], 0], [q[1], 0], [q[1], p.d], [q[0], p.d]].map(([[c, d], z]) => P(x + c, y + d, -p.L + z)), h: V.add(V.mul(r.J.u, a * p.pat / 1000), V.mul(r.J.v, b * p.pat / 1000)) }); }
  }); return S;
}
