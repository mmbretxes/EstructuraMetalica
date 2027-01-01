/* Encuentros en los nudos: qué barra pasa y cuáles se cortan contra ella.
   En cada nudo pasa una sola línea (una barra o dos alineadas) y las demás terminan en su cara. Criterio general M.nud.paso
   ('pilar' o 'viga') y, en cada nudo, n.un: null (general), 'pilar', 'viga', 'b<id>' (pasa la línea de esa barra) o 'ejes' (sin recortar).
   Si el tramo es corto y por el otro extremo no se corta, el corte puede comerse casi todo; si ni así cabe, el extremo queda sin cortar y apuntado en cortas.
   Cada extremo de barra queda definido por c, distancia en metros del nudo a su final por el eje (negativa si se prolonga), y el plano de corte {p, n} */
'use strict';
const NUD_DEF = () => ({ paso: 'pilar', calc: 1, enr: 'sup' }); // calc: 1 luces entre caras, con el nudo rígido; 0 entre ejes
const validarNud = n => ({ paso: n && n.paso === 'viga' ? 'viga' : 'pilar', calc: n && n.calc === 0 ? 0 : 1, enr: n && ENRASES[n.enr] ? n.enr : 'sup' });
/* Enrase de vigas: qué parte de la viga va en la línea entre sus nudos. En pilares y cerchas, siempre el eje */
const validarUnion = u => u === 'pilar' || u === 'viga' || u === 'ejes' || /^b[1-9]\d*$/.test(u) ? u : null;
const ENRASES = { sup: 'Cara superior', eje: 'Eje', inf: 'Cara inferior' };
const PASOS = { pilar: 'Pasa el pilar', viga: 'Pasa la viga' };

/* Tramos de pilar: verticales que, bajando de uno en otro, llegan a un apoyo, a una viga de hormigón o a un muro. Un montante de cercha no lo es, tampoco si debajo de la cercha hay un pilar de hastial: nace articulado en un cordón que pasa de largo y a él llega una barra inclinada del mismo plano */
function tramosPilar(m) {
  const sube = new Map(), P = new Set(), visto = new Set(m.nudos.filter(n => n.ap[2]).map(n => n.id)); for (const b of m.barras) if (b.sec.mat === 'hormigon' && Math.abs(m.pos(b.j)[2] - m.pos(b.i)[2]) < 0.7 * m.largo(b)) { visto.add(b.i); visto.add(b.j); } for (const id of enganches(m).de.keys()) visto.add(id); const q = [...visto];
  for (const b of m.barras) { if (esTirante(b.sec)) continue; const u = V.sub(m.pos(b.j), m.pos(b.i)); if (Math.abs(u[2]) < 0.8 * V.len(u)) continue; const [a, c] = u[2] > 0 ? [b.i, b.j] : [b.j, b.i]; if (!sube.has(a)) sube.set(a, []); sube.get(a).push([c, b.id]); }
  const dir = b => V.norm(V.sub(m.pos(b.j), m.pos(b.i))), en = n => m.barras.filter(b => b.i === n || b.j === n), montante = (n, c, id) => {
    const v = m.barra(id), l = en(n); if (!(v.i === n ? v.ri : v.rj)) return false; const cor = l.filter(b => b.pz !== v.pz && Math.abs(dir(b)[2]) < 0.7 && !esTirante(b.sec) && b.sec.mat !== 'hormigon' && l.some(o => o !== b && o.pz === b.pz && Math.abs(V.dot(dir(o), dir(b))) > 0.97)); if (!cor.length) return false;
    return [...l, ...en(c)].some(b => { const u = dir(b), h = Math.hypot(u[0], u[1]), z = Math.abs(u[2]); return z > 0.1 && z < 0.97 && !esTirante(b.sec) && cor.some(k => { const w = dir(k); return Math.abs(u[0] * w[1] - u[1] * w[0]) < 0.05 * h; }); });
  };
  while (q.length) { const n = q.pop(); for (const [c, id] of sube.get(n) || []) { if (montante(n, c, id)) continue; P.add(id); if (!visto.has(c)) { visto.add(c); q.push(c); } } }
  return P;
}

/* Barras de cercha: en un mismo plano vertical con una barra inclinada y formando triángulo. Sus ejes tienen que concurrir */
function piezasCercha(en, pilares) {
  const P = new Set(); for (const l of en.values()) for (const q of l) {
    if (pilares.has(q.b.id) || Math.hypot(q.d[0], q.d[1]) < 0.2) continue; const N = V.norm([q.d[1], -q.d[0], 0]), g = l.filter(r => !pilares.has(r.b.id) && Math.abs(V.dot(r.d, N)) < 0.05); if (g.length < 3) continue; // las que siguen de largo cuentan por dos
    if (g.some(r => r !== q && V.dot(r.d, q.d) > -0.5 && [q, r].some(t => Math.abs(t.d[2]) > 0.2 && Math.abs(t.d[2]) < 0.98))) { P.add(q.b.pz); g.forEach(r => { if (V.dot(r.d, q.d) > -0.5) P.add(r.b.pz); }); }
  }
  // el tirante de una cercha de pendolón: sus dos extremos llegan a los pares y del centro solo cuelga un montante
  const T = new Map(); for (const l of en.values()) for (const q of l) {
    if (P.has(q.b.pz) || pilares.has(q.b.id) || Math.hypot(q.d[0], q.d[1]) < 0.2) continue; const N = V.norm([q.d[1], -q.d[0], 0]), g = l.filter(r => P.has(r.b.pz) && !pilares.has(r.b.id) && Math.abs(V.dot(r.d, N)) < 0.05), o = T.get(q.b.pz) || { fin: 0, medio: 0 }; T.set(q.b.pz, o);
    if (l.some(r => r !== q && r.b.pz === q.b.pz)) o.medio += g.length; else if (g.some(r => Math.abs(r.d[2]) > 0.2 && Math.abs(r.d[2]) < 0.98)) o.fin++;
  } for (const [pz, o] of T) if (o.fin === 2 && o.medio) P.add(pz);
  return P;
}
/* Un montante de cercha que nace encima de un pilar cuenta como cercha, no como pilar. en: barras que llegan a cada nudo; cer: si una es de cercha */
function esMontante(m, en, cer, pilares, b) {
  if (esTirante(b.sec) || !pilares.has(b.id) || !m.pieza(b.id).bs.every(q => [q.i, q.j].every(i => (en.get(i) || []).some(cer)))) return false; const l = [...en.get(b.i), ...en.get(b.j)], s = JSON.stringify(b.sec); return !!(b.ri && b.rj) || l.some(r => cer(r) && JSON.stringify(r.b.sec) === s) || !l.some(r => r.b.pz !== b.pz && pilares.has(r.b.id));
}
/* Cercha que apoya sobre la cabeza del pilar: {col, cor}, el pilar y el cordón que pasa por encima, o null si el pilar sigue o si la cercha llega a su costado.
   Si el usuario no dice nada, apoya en la cabeza cuando el costado no vale: con un montante encima del pilar, o con barras que no admiten cartela */
function cabezaCercha(m, n, l, en, cercha, pilares) {
  if (n.un === 'pilar' || n.un === 'ejes') return null; const cer = q => !esTirante(q.b.sec) && cercha.has(q.b.pz) && !pilares.has(q.b.id), T = l.filter(cer), col = T.length && l.find(q => q.d[2] < -0.8 && pilares.has(q.b.id) && !esMontante(m, en, cer, pilares, q.b)); if (!col) return null;
  const sobre = l.filter(q => q.d[2] > 0.8 && pilares.has(q.b.id)); if (sobre.some(q => !esMontante(m, en, cer, pilares, q.b))) return null;
  if (T.length + sobre.length < 2) return null; const igual = (a, b) => JSON.stringify(a.b.sec) === JSON.stringify(b.b.sec), c = T.reduce((a, b) => Math.abs(b.d[2]) < Math.abs(a.d[2]) - 1e-6 ? b : a), h = Math.hypot(c.d[0], c.d[1]); if (h < 0.7) return null; const s = [-c.d[2] * c.d[0] / h, -c.d[2] * c.d[1] / h, h]; /* perpendicular al cordón, hacia arriba */ if (T.some(q => q !== c && V.dot(q.d, s) < (V.dot(q.d, c.d) < -0.5 ? -0.35 : -0.02))) return null;
  if (![...T, ...sobre].some(q => q !== c && V.dot(q.d, s) > 0.17 && !(V.dot(q.d, c.d) < -0.5 && igual(q, c)))) return null; // sin diagonal ni montante ahí no es el apoyo de una cercha: por ejemplo, dos vigas con tornapuntas
  if (!n.un && (col.b.sec.mat !== 'acero' || !['I', 'CHS', 'RHS'].includes(familiaCel(col.b.sec)))) return null; if (!n.un && m.nud.paso !== 'viga' && ![...T, ...sobre].some(q => q.d[2] > 0.94) && [...T, ...sobre].every(q => ['L', '2L', 'U', '2U', 'CHS', 'RHS'].includes(familiaCel(q.b.sec)))) return null; return { col, cor: c };
}
/* Desplazamiento de la barra respecto a la línea entre sus nudos para que su cara superior (o inferior) quede en ella */
function desfaseBarra(b, e, enr) {
  if (enr === 'eje') return [0, 0, 0]; const w = Math.abs(e.z[2]) >= Math.abs(e.y[2]) ? e.z : e.y, u = V.mul(w, w[2] < 0 ? -1 : 1), /* una correa girada con el faldón se enrasa con él, no por su esquina */ h = geometriaSeccion(b.sec, 3).flatMap(g => g.ext).map(([y, z]) => V.dot(V.add(V.mul(e.y, y), V.mul(e.z, z)), u)); return V.mul(u, -(enr === 'inf' ? Math.min(...h) : Math.max(...h)) / 1000);
}

/* Salida de la sección de la barra q (su caja envolvente) en la dirección d, desde un punto separado o del nudo: distancia y cara.
   llega: la barra que se corta, para saber si entra entre las alas de un perfil en I y toca el alma */
function salidaBarra(q, d, o, llega) {
  const p = propiedades(q.b.sec), e = q.e, s0 = V.sub(o, q.o), cara = (n, x) => ({ t: Math.max(0, (x / 1000 - V.dot(n, s0)) / V.dot(d, n)), n, x: x / 1000 + V.dot(n, q.o) }); let r = null;
  for (const [v, s, x] of [[e.y, 1, p.y1], [e.y, -1, -p.y0], [e.z, 1, p.z1], [e.z, -1, -p.z0]]) { if (s * V.dot(d, v) < 0.17) continue; const c = cara(V.mul(v, s), x); if (!r || c.t < r.t) r = c; }
  const pf = (PERFILES[q.b.sec.tipo] || {})[q.b.sec.perfil];
  if (r && q.b.sec.tipo === 'CHS' && !q.b.sec.doble) { const n = V.sub(d, V.mul(e.x, V.dot(d, e.x))), l = V.len(n); if (l > 0.17) r = cara(V.mul(n, 1 / l), pf.d / 2); } // un tubo redondo da la misma cara en todas las direcciones
  const pilar = Math.abs(e.x[2]) > 0.8; if (r && llega && pf && !q.b.sec.doble && FAM_I.includes(q.b.sec.tipo) && Math.abs(V.dot(r.n, e.y)) > 0.9 && Math.abs(V.dot(d, e.z)) < (pilar ? 0.17 : 0.35)) {
    const l = propiedades(llega.b.sec), a = [[l.y0, l.z0], [l.y0, l.z1], [l.y1, l.z0], [l.y1, l.z1]].map(([y, z]) => V.dot(V.add(V.add(V.mul(llega.e.y, y), V.mul(llega.e.z, z)), V.mul(s0, 1000)), e.z)), lo = Math.min(...a), hi = Math.max(...a), H = pf.h / 2 + 0.5, li = H - pf.tf, es = (l.y1 - l.y0) / 2 * Math.abs(V.dot(llega.e.y, e.z)); // es: lo que asoma una esquina del ala si la viga está algo girada; se va con la entalla
    // en un pilar tiene que caber entre las alas; una viga secundaria llega al alma con el ala entallada si va enrasada, y con las dos si es del mismo canto
    if (pilar ? lo >= -li && hi <= li : lo + es >= -H && hi - es <= H) r = cara(r.n, pf.tw / 2);
  }
  return r;
}

/* Altura, por el eje de la barra p y en la dirección d, a la que queda la cara exterior de q donde toca a p: t. en(r): la de otro plano de corte en ese mismo sitio */
function altoEnCara(p, q, d, max = 0.35) {
  const r = salidaBarra(q, d, p.o), c = r && salidaBarra(p, q.d, q.o, q); if (!c || Math.abs(V.dot(q.d, d)) > max) return null; const w = V.add(q.o, V.mul(q.d, c.t)), w0 = V.sub(w, V.mul(d, V.dot(w, d))), en = s => (s.x - V.dot(s.n, w0)) / V.dot(s.n, d); return { t: en(r), en };
}

/* Barras que llegan a un muro: pasa ella y todas acaban en su cara. Lo que nace encima, en su coronación */
function enPantalla(m, n, l, W, un, ext) {
  const O = m.pos(n.id), info = { pasa: W.map(w => w.b.id), cortadas: [], cortas: [], modo: un, pantalla: W[0].b.id }, Q = W.map(w => ({ w, b: w.b, e: ejesLocales(m.pos(w.z.i), m.pos(w.z.j), w.z.giro), o: [w.c[0] - O[0], w.c[1] - O[1], 0] }));
  for (const q of l) {
    if (esPantalla(q.b.sec)) continue; let s = null; for (const p of Q) {
      let r = salidaBarra(p, q.d, q.o); for (const [z, u] of [[p.w.z1, 1], [p.w.z0, -1]]) if (u * q.d[2] > 0.05) { const t = Math.max(0, (z - O[2] - q.o[2]) / q.d[2]); if (!r || t < r.t) r = { t, n: [0, 0, u], x: u * (z - O[2]) }; }
      if (r && (!s || r.t > s.t)) s = { ...r, so: p.b.id }; }
    if (!s) continue; if (s.t > 0.9 * q.L) { info.cortas.push(q.b.id); continue; } ext.set(q.b.id + '/' + q.lado, { c: s.t, p: V.add(O, V.mul(s.n, s.x)), n: s.n, so: s.so }); info.cortadas.push([q.b.id, s.t]);
  } return info;
}

/* Pilares que nacen sobre una viga de acero: para tramosPilar no lo son, pero su compresión también empuja la estructura de lado (αcr, segundo orden e imperfecciones) */
function postesSobreViga(m, pilares) {
  const l = m.barras.filter(b => !pilares.has(b.id) && !esTirante(b.sec) && Math.abs(m.pos(b.j)[2] - m.pos(b.i)[2]) > 0.8 * m.largo(b)); if (!l.length) return [];
  const en = new Map(); for (const b of m.barras) { if (esTirante(b.sec)) continue; const A = m.pos(b.i), B = m.pos(b.j), L = V.len(V.sub(B, A)); if (L < TOL) continue; const x = V.norm(V.sub(B, A)); for (const [id, lado, d] of [[b.i, 0, x], [b.j, 1, V.mul(x, -1)]]) { if (!en.has(id)) en.set(id, []); en.get(id).push({ b, L, lado, d }); } }
  const cercha = piezasCercha(en, pilares); return l.filter(b => !cercha.has(b.pz)).map(b => b.id);
}

/* Todos los encuentros: {ext: Map('idBarra/lado' → {c, p, n}), nudos: Map(id → {pasa: [ids], cortadas: [[id, c]], modo, cab})}. cab: una cercha apoya ahí en la cabeza del pilar */
function encuentros(m) {
  const k = 'encuentros'; if (m._memo && m._memo.has(k)) return m._memo.get(k);
  const pilares = tramosPilar(m), en = new Map(), ext = new Map(), nudos = new Map(), desf = new Map(), largos = [];
  for (const b of m.barras) {
    if (esTirante(b.sec)) continue; const A = m.pos(b.i), B = m.pos(b.j), L = V.len(V.sub(B, A)); if (L < TOL) continue; const e = ejesLocales(A, B, b.giro);
    for (const [id, lado, d] of [[b.i, 0, e.x], [b.j, 1, V.mul(e.x, -1)]]) { if (!en.has(id)) en.set(id, []); en.get(id).push({ b, e, L, lado, d }); }
  }
  const cercha = piezasCercha(en, pilares), deCercha = q => cercha.has(q.b.pz) || esMontante(m, en, r => !esTirante(r.b.sec) && cercha.has(r.b.pz) && !pilares.has(r.b.id), pilares, q.b); for (const l of en.values()) for (const q of l) { if (!desf.has(q.b.id)) desf.set(q.b.id, desfaseBarra(q.b, q.e, Math.abs(q.e.x[2]) > 0.8 ? 'eje' : q.b.enr || (cercha.has(q.b.pz) ? 'eje' : m.nud.enr))); q.o = desf.get(q.b.id); }
  for (const n of m.nudos) {
    const l = en.get(n.id); if (!l) continue; const un = n.un || m.nud.paso, O = [n.x, n.y, n.z], W = un === 'ejes' || l.every(q => esPantalla(q.b.sec)) ? [] : pantallas(m).filter(w => dentroPantalla(w, O));
    if (W.length) { nudos.set(n.id, enPantalla(m, n, l, W, un, ext)); continue; } if (l.length < 2) continue; if (un === 'ejes') { nudos.set(n.id, { pasa: [], cortadas: [], modo: un }); continue; }
    const cab = cabezaCercha(m, n, l, en, cercha, pilares), ajena = (a, b) => !!cab && cercha.has(a.b.pz) !== cercha.has(b.b.pz); // una viga que llega enfrente de la cercha no es su cordón, aunque siga su línea: va al pilar
    const lineas = []; for (const q of l) { const g = lineas.find(g => g.length === 1 && V.dot(g[0].d, q.d) < -0.9995 && !ajena(g[0], q)); if (g) g.push(q); else lineas.push([q]); }
    if (lineas.length < 2) continue;
    const alto = q => { const p = propiedades(q.b.sec); return Math.max(p.b, p.h); }, vert = g => Math.abs(g[0].d[2]) > 0.8 && (n.un === 'pilar' || g.some(q => pilares.has(q.b.id))), esta = un[0] === 'b' && lineas.find(g => g.some(q => 'b' + q.b.id === un));
    const cabL = cab && lineas.find(g => g.includes(cab.cor)); // una cercha que descansa en la cabeza del pilar: pasa su cordón
    // cumbreras y quiebros: dos barras iguales que se encuentran casi de frente cuentan como una línea que pasa
    const pareja = p => p.length === 1 && lineas.find(g => g !== p && g.length === 1 && vert(g) === vert(p) && V.dot(g[0].d, p[0].d) < -0.5 && !ajena(g[0], p[0]) && JSON.stringify(g[0].b.sec) === JSON.stringify(p[0].b.sec));
    const modo = un[0] === 'b' ? m.nud.paso : un, nota = g => [g === esta ? 1 : 0, g === cabL ? 1 : 0, !n.un && g.some(q => q.b.sec.mat === 'hormigon') ? 1 : 0 /* el hormigón es de una pieza: el metal acaba en su cara */, modo === 'pilar' ? vert(g) ? g.every(deCercha) ? 1 : 2 /* antes el pilar que una diagonal muy empinada */ : 0 : +!vert(g), pareja(g) ? 2 : g.length, Math.max(...g.map(alto)), +g.some(q => n.emp === 'p' + q.b.pz) /* entre iguales, la que el usuario ha empalmado ahí */, -Math.min(...g.map(q => q.b.id))];
    lineas.sort((a, b) => { const x = nota(a), y = nota(b); for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 1e-9) return y[i] - x[i]; return 0; });
    const P = lineas[0], otras = lineas.slice(1), info = { pasa: P.map(q => q.b.id), cortadas: [], cortas: [], modo: un }, pon = (q, c, p, v, so) => ext.set(q.b.id + '/' + q.lado, { c, p, n: v, ...(so ? { so } : {}) }); // so: barra contra la que se corta
    const ing = !esta && pareja(P); // se cortan por la bisectriz
    if (cabL && P === cabL) { // alto: las vigas ajenas a la cercha que quedan por encima de la cabeza del pilar y llegan al cordón
      const s = salidaBarra(cab.cor, cab.col.d, cab.col.o), baja = bajaCab(cab.cor.b.sec, n.cel, m.uni), h = (s ? s.t : 0) + (baja - 15) / 1000, medio = q => { const z = geometriaSeccion(q.b.sec, 3).flatMap(g => g.ext).map(([y, z]) => V.dot(V.add(q.o, V.add(V.mul(q.e.y, y / 1000), V.mul(q.e.z, z / 1000))), cab.col.d)); return (Math.min(...z) + Math.max(...z)) / 2; };
      info.cab = { col: cab.col.b.id, cor: cab.cor.b.id, baja, alto: otras.flat().filter(q => Math.abs(q.d[2]) <= 0.8 && !cercha.has(q.b.pz) && medio(q) < h).map(q => q.b.id) }; }
    if (ing) { const v = V.norm(V.sub(P[0].d, ing[0].d)); pon(P[0], 0, O, v); pon(ing[0], 0, O, v); info.inglete = ing[0].b.id; }
    else if (P.length === 1 && !n.ap.some(Boolean)) { // la que pasa y acaba aquí se prolonga hasta la cara exterior de las que recibe
      const d = V.mul(P[0].d, -1), l = otras.flat().map(q => { const cs = Math.abs(V.dot(q.d, d)), dia = (vert(P) || P === cabL) && cs > 0.35 && cs < (P === cabL ? 0.9995 : 0.97) && deCercha(q); return { dia, r: salidaBarra(q, d, P[0].o), h: altoEnCara(P[0], q, d, dia ? 1 : undefined) }; }).filter(x => x.r); /* dia: barra de una cercha que llega al costado de un pilar, o al cordón que apoya en él: el que pasa acaba recto */ let s = null; for (const { r } of l) if (!s || r.t > s.t + 1e-6 || (r.t > s.t - 1e-6 && Math.abs(V.dot(r.n, d)) < Math.abs(V.dot(s.n, d)) - 1e-6)) s = r; // a igual altura, manda la inclinada
      if (s && l.some(x => x.dia || (x.h && x.h.en(s) < x.h.t - 1e-3))) { const t = Math.max(...l.map(x => x.h ? x.h.t : x.r.t)); s = { t, n: d, x: t }; } // si con ese corte alguna se queda por encima, corte recto a la altura de la más alta
      if (s && s.t < 0.45 * P[0].L) pon(P[0], -s.t, V.add(O, V.mul(s.n, s.x)), s.n);
    }
    // empalme de dos pilares: en la cara superior de la viga más alta que llega, no en el eje del nudo
    let topes = ing && vert(P) ? [P[0].d[2] < 0 ? P[0] : ing[0]] : P; // barras contra las que se cortan las demás: con empalme o si el pilar se quiebra, solo el tramo de abajo
    if (P.length === 2 && vert(P) && P[0].b.pz !== P[1].b.pz) {
      const [ar, ab] = P[0].d[2] > 0 ? P : [P[1], P[0]], t = Math.max(0, ...otras.flat().map(q => Math.max((salidaBarra(q, ar.d, ar.o) || { t: 0 }).t, (altoEnCara(ab, q, ar.d) || { t: 0 }).t))); topes = [ab];
      if (t > 0 && t < 0.45 * ar.L) { const p = V.add(O, V.mul(ar.d, t)); for (const [q, c] of [[ar, t], [ab, -t]]) ext.set(q.b.id + '/' + q.lado, { c, p, n: ar.d, empalme: true, so: (q === ar ? ab : ar).b.id }); info.empalme = t; }
    }
    for (const g of otras) for (const q of g) {
      if (ing && q === ing[0]) continue; let s = null; for (const p of info.cab && q !== cab.col && Math.abs(q.d[2]) <= 0.8 && !cercha.has(q.b.pz) && !info.cab.alto.includes(q.b.id) ? [cab.col] /* las demás vigas siguen yendo al pilar */ : topes) { let r = salidaBarra(p, q.d, q.o, q); if (p.b.sec.mat === 'hormigon' && q.b.sec.mat !== 'hormigon' && !P.some(w => w !== p && w.b.sec.mat === 'hormigon')) { /* el hormigón acaba ahí: si el eje de la barra sale antes por su cabeza que por un costado, acaba en la cabeza */ const up = V.mul(p.d, -1), c = V.dot(q.d, up), h = -(ext.get(p.b.id + '/' + p.lado) || { c: 0 }).c, t = Math.max(0, (h - V.dot(q.o, up)) / c); if (c >= 0.5 && (!r || t < r.t)) r = { t, n: up, x: h }; } if (r && (!s || r.t > s.t)) s = { ...r, so: p.b.id }; }
      if (!s) continue; const corta = () => { pon(q, s.t, V.add(O, V.mul(s.n, s.x)), s.n, s.so); info.cortadas.push([q.b.id, s.t]); }; if (s.t > 0.45 * q.L) largos.push({ q, t: s.t, info, corta }); else corta();
    }
    nudos.set(n.id, info);
  }
  // cortes de más de 0,45 veces el tramo: solo si por el otro extremo no se corta
  for (const { q, t, info, corta } of largos) { if (t < 0.9 * q.L && !ext.has(q.b.id + '/' + (1 - q.lado)) && !largos.some(x => x.q !== q && x.q.b === q.b)) corta(); else info.cortas.push(q.b.id); }
  const R = { ext, nudos, desf, cercha, pilares }; if (m._memo) m._memo.set(k, R); return R;
}
const corteDe = (m, b, lado) => encuentros(m).ext.get(b.id + '/' + lado) || null;
/* Enrase de una viga: el suyo o el general; las de una cercha, por su eje */
const enraseDe = (m, b) => b.enr || (encuentros(m).cercha.has(b.pz) ? 'eje' : m.nud.enr);
/* Brazos rígidos de un tramo para el cálculo: [en el inicio, en el final]. Un empalme no es un corte: el pilar sigue. Las vigas articuladas a un pilar lo llevan aunque se calcule entre ejes: su articulación está en la cara, y el pilar recibe ese momento */
function brazos(m, b) {
  const en = encuentros(m), aPilar = l => (l ? b.rj : b.ri) && !en.pilares.has(b.id) && !en.cercha.has(b.pz) && Math.abs(m.pos(b.j)[2] - m.pos(b.i)[2]) <= 0.35 * m.largo(b) && (i => i && (i.cab ? !i.cab.alto.includes(b.id) : i.pasa.some(q => en.pilares.has(q))))(en.nudos.get(l ? b.j : b.i));
  if (esTirante(b.sec)) return [0, 0]; const aHor = (l, q) => (l ? b.rj : b.ri) && q.so && b.sec.mat !== 'hormigon' && m.barra(q.so).sec.mat === 'hormigon'; // el metal articulado o deslizante gira en la cara del hormigón
  const c = [0, 1].map(l => { const q = corteDe(m, b, l); return q && (aHor(l, q) || !q.empalme) && (m.nud.calc || aHor(l, q) || aPilar(l) || nudosArticulados(m).hechas.has(b.id + '/' + l)) ? Math.max(0, q.c) : 0; }), L = m.largo(b), t = c[0] + c[1], tope = (c[0] && c[1] ? 0.5 : 0.9) * L; return t > tope ? c.map(v => v * tope / t) : c;
}
/* Longitud real de una barra completa: de cara a cara, o prolongada en sus extremos */
function largoReal(m, z) { const a = corteDe(m, z.bs[0], 0), b = corteDe(m, z.bs[z.bs.length - 1], 1); return m.largo(z) - (a ? a.c : 0) - (b ? b.c : 0); }
/* Trozos en que se dibuja una barra: cada uno con el corte de sus extremos y de qué extremo es (ki, kj: 'barra/lado') */
function trozosBarra(m, z) {
  const T = [], o = encuentros(m).desf.get(z.bs[0].id) || [0, 0, 0]; let t = null; z.bs.forEach((b, k) => { const i = corteDe(m, b, 0), j = corteDe(m, b, 1); if (!t || i) { if (t) T.push(t); t = { a: V.add(m.pos(b.i), o), ci: i, ki: b.id + '/0' }; } t.b = V.add(m.pos(b.j), o); t.cj = j; t.kj = b.id + '/1'; if (j) { T.push(t); t = null; } }); if (t) T.push(t); return T;
}
/* Líneas que pueden pasar por un nudo: [[clave, barras]] */
function lineasNudo(m, id) {
  const l = m.barras.filter(b => (b.i === id || b.j === id) && !esTirante(b.sec) && m.largo(b) > TOL).map(b => ({ b, d: V.norm(V.sub(m.pos(b.i === id ? b.j : b.i), m.pos(id))) })), g = [];
  for (const q of l) { const h = g.find(h => h.length === 1 && V.dot(h[0].d, q.d) < -0.9995); if (h) h.push(q); else g.push([q]); } return g.map(h => ['b' + Math.min(...h.map(q => q.b.id)), h.map(q => q.b)]);
}
