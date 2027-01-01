/* Hormigón: características de cada elemento y lo que no se puede construir.
   Cada sección de hormigón lleva las suyas en s.hor, así que en una misma obra puede haber elementos con hormigones distintos. La clase (fck) va en s.grado.
   Código Estructural (RD 470/2021): designación, art. 33.6; ambientes, tabla 27.1.a; resistencia mínima, tabla 43.2.1.b; recubrimientos, tablas 44.2.1.1.a y b y art. 43.4.1; consistencias, tabla 33.5.a; aceros, tabla 34.2.a */
'use strict';

/* Ambiente que corroe las armaduras: [descripción, fck mínima en hormigón armado] */
const AMBIENTES = {
  X0: ['sin riesgo de corrosión', 25], XC1: ['seco o siempre húmedo', 25], XC2: ['húmedo, pocas veces seco', 25], XC3: ['humedad moderada', 30], XC4: ['mojado y seco a ratos', 30],
  XS1: ['aire marino, sin tocar el agua', 30], XS2: ['siempre bajo el mar', 30], XS3: ['mareas y salpicaduras', 35], XD1: ['cloruros, humedad moderada', 30], XD2: ['cloruros, húmedo (piscinas)', 30], XD3: ['cloruros, mojado y seco a ratos', 30],
};
/* Otros ataques, que se suman al anterior */
const ATAQUES = {
  XF1: ['heladas, algo húmedo', 30], XF2: ['heladas y sales, algo húmedo', 30], XF3: ['heladas, muy húmedo', 30], XF4: ['heladas y sales, muy húmedo', 30],
  XA1: ['ataque químico débil', 30], XA2: ['ataque químico medio', 30], XA3: ['ataque químico fuerte', 35], XM1: ['desgaste moderado', 30], XM2: ['desgaste intenso', 30], XM3: ['desgaste extremo', 30],
};
const CONSISTENCIAS = { S: 'Seca', P: 'Plástica', B: 'Blanda', F: 'Fluida', L: 'Líquida', AC: 'Autocompactante' };
const ACEROS_ARMAR = { 'B 400 S': 400, 'B 500 S': 500, 'B 400 SD': 400, 'B 500 SD': 500 };
/* Árido: [nombre, por cuánto se multiplica el módulo de elasticidad] (EN 1992-1-1 3.1.3(2)) */
const ARIDOS = { cua: ['Cuarcita', 1], cal: ['Caliza', 0.9], are: ['Arenisca', 0.7], bas: ['Basalto', 1.2] };

/* c: consistencia; tm: tamaño máximo del árido (mm); amb, at: ambiente y ataque añadido; ar: árido; E: módulo (N/mm²) y rec: recubrimiento nominal (mm), 0 si son automáticos; den: densidad del hormigón armado (kg/m³); ac: acero de armar */
const HOR_DEF = () => ({ c: 'F', tm: 20, amb: 'XC1', at: '', ar: 'cua', E: 0, den: 2500, ac: 'B 500 S', rec: 0 });
const HOR_LIM = { tm: [4, 80], E: [5000, 80000], den: [800, 4000], rec: [10, 150] };
/* Siempre con las mismas claves y en el mismo orden: dos secciones iguales se comparan por su texto */
function validarHor(h) {
  const d = HOR_DEF(); if (!h || typeof h !== 'object') return d; const en = (k, v) => Number.isFinite(v) && v >= HOR_LIM[k][0] && v <= HOR_LIM[k][1];
  if (CONSISTENCIAS[h.c]) d.c = h.c; if (AMBIENTES[h.amb]) d.amb = h.amb; if (ATAQUES[h.at]) d.at = h.at; if (ARIDOS[h.ar]) d.ar = h.ar; if (ACEROS_ARMAR[h.ac]) d.ac = h.ac;
  for (const k of ['tm', 'E', 'den', 'rec']) if (en(k, h[k])) d[k] = h[k]; return d;
}
const horDe = s => s.hor || HOR_DEF(), fckDe = s => +String(s.grado).replace(/\D/g, '');
/* Todas las secciones de hormigón del modelo llevan sus características, siempre escritas igual */
function revisarHormigon(m) { for (const b of m.barras) if (b.sec.mat === 'hormigon') { const { hor, ...r } = b.sec, h = validarHor(hor); if (JSON.stringify(h) !== JSON.stringify(hor)) b.sec = { ...r, hor: h }; } }
/* Ecm = 22000·(fcm/10)^0,3 con fcm = fck + 8, según el árido */
const ecmHor = (fck, h) => h.E || Math.round(22000 * Math.pow((fck + 8) / 10, 0.3) * ARIDOS[h.ar][1]);
const ambienteHor = h => h.amb + (h.at ? '+' + h.at : '');
/* HA-30/F/20/XC4 */
const designacionHor = (fck, h) => `HA-${fck}/${h.c}/${String(h.tm).replace('.', ',')}/${ambienteHor(h)}`;
/* La clase del material; en hormigón, la designación completa */
const nombreGrado = s => s.mat === 'hormigon' ? designacionHor(fckDe(s), horDe(s)) : s.grado;
const fckMinHor = h => Math.max(AMBIENTES[h.amb][1], h.at ? ATAQUES[h.at][1] : 0);
/* Recubrimiento mínimo en mm para 50 años, y con qué cementos vale. Carbonatación: con cualquiera; cloruros: solo con los de la primera fila de la tabla */
function recMinHor(fck, h) {
  const a = h.amb; if (a[1] === '0') return { r: 15, cem: '' }; if (a[1] === 'C') return { r: (a === 'XC4' ? 25 : 20) - (fck >= 40 ? 5 : 0), cem: '' };
  return { r: { XS1: 25, XS2: 30, XS3: 45 }[a] || 35, cem: 'CEM III/A, III/B, IV, II/B-V o II/A-D' };
}
/* Recubrimiento nominal: el mínimo más 10 mm de margen de obra */
const recNomHor = (fck, h) => h.rec || recMinHor(fck, h).r + 10;
function avisosHor(fck, h) {
  const l = [], f = fckMinHor(h), q = recMinHor(fck, h); if (fck < f) l.push(`Con el ambiente ${ambienteHor(h)} hace falta al menos un HA-${f} (tabla 43.2.1.b).`);
  if (h.rec && h.rec < q.r) l.push(`El recubrimiento no puede bajar de ${q.r} mm con el ambiente ${h.amb} (tablas 44.2.1.1).`); return l;
}
/* Hormigones distintos de la obra: [{fck, h, bs: barras completas, vol en m³}] */
function hormigonesObra(m) {
  const g = new Map(); for (const z of m.piezas()) { if (z.sec.mat !== 'hormigon') continue; const h = horDe(z.sec), k = z.sec.grado + JSON.stringify(h); if (!g.has(k)) g.set(k, { fck: fckDe(z.sec), h, bs: [], vol: 0 }); const q = g.get(k); q.bs.push(z); q.vol += propiedades(z.sec).A * 1e-6 * m.largo(z); }
  return [...g.values()].sort((a, b) => a.fck - b.fck || b.vol - a.vol);
}

/* Hormigones que no valen para el ambiente que se les ha puesto */
function avisosHormigon(m) { return hormigonesObra(m).flatMap(q => avisosHor(q.fck, q.h).map(t => ({ nivel: 'aviso', texto: `${designacionHor(q.fck, q.h)}: ${t}`, nudos: [], barras: q.bs.flatMap(z => z.bs.map(b => b.id)), arreglo: null, boton: '' }))); }

/* ---------- Lo que no se puede construir ---------- */
/* El hormigón nunca nace de un elemento metálico (ni de madera). El acero, en cambio, puede nacer en cualquier punto del hormigón.
   Devuelve [{k: clave que no cambia mientras el fallo sea el mismo, texto, nudos, barras}]. Lo que está a medio dibujar, sin apoyar todavía en nada, no es un fallo */
function imposibles(m) {
  if (!m.barras.some(b => b.sec.mat === 'hormigon')) return [];
  const R = [], pos = new Map(m.nudos.map(n => [n.id, [n.x, n.y, n.z]])), ap = new Set(m.nudos.filter(n => n.ap.some(Boolean)).map(n => n.id)), G = enganches(m).de, PZ = m.piezas();
  const L = id => G.has(id) ? G.get(id).mae : id, /* los nudos de un muro a una misma altura son un solo sitio */ en = new Map(), pon = (id, r) => { const k = L(id); if (!en.has(k)) en.set(k, []); en.get(k).push(r); };
  const ficha = z => { const a = pos.get(z.i), b = pos.get(z.j), v = V.norm(V.sub(b, a)); return { z, hor: z.sec.mat === 'hormigon', pil: Math.abs(v[2]) > 0.7, bajo: a[2] <= b[2] ? z.i : z.j, alto: a[2] <= b[2] ? z.j : z.i, pan: esPantalla(z.sec) }; };
  const F = PZ.filter(z => !esTirante(z.sec)).map(ficha); for (const f of F) { const ids = [f.z.i, ...f.z.bs.map(b => b.j)]; f.ids = ids; ids.forEach((id, k) => pon(id, { f, id, fin: k === 0 || k === ids.length - 1 })); }
  const nom = f => `${f.pan ? 'el muro' : f.pil ? 'el pilar' : 'la viga'} B${f.z.id}`, qmat = f => ({ acero: 'acero', madera: 'madera', aluminio: 'aluminio' })[f.z.sec.mat], may = t => t[0].toUpperCase() + t.slice(1);
  const mal = (k, texto, nudos, barras) => R.push({ k, texto, nudos, barras: barras.flatMap(f => f.z.bs.map(b => b.id)) });
  const apoyado = id => ap.has(id) || (G.has(id) && G.get(id).ids.some(n => ap.has(n))), hay = id => en.get(L(id)) || [], final = ' El hormigón no puede apoyarse en metal ni en madera: pon antes debajo un apoyo o algo de hormigón.';
  // el metal que habría debajo del extremo id de f, si ahí no la sostiene nada más. A una viga la sostiene un pilar o un muro de hormigón, otra viga de hormigón que pase de largo o la que la continúa
  const sale = (f, id) => V.norm(V.sub(pos.get(f.ids[0] === id ? f.ids[1] : f.ids[f.ids.length - 2]), pos.get(id)));
  const base = (f, id) => { if (apoyado(id)) return null; const o = hay(id).filter(r => r.f !== f), met = o.filter(r => !r.f.hor).map(r => r.f), sos = o.some(r => r.f.hor && (r.f.pan || (r.f.pil ? !(r.fin && r.f.bajo === r.id) : f.pil || !r.fin || (r.id === id && V.dot(sale(r.f, id), sale(f, id)) < -0.9)))); return met.length && !sos ? met : null; };
  for (const f of F) if (f.pan && Math.hypot(...V.sub(pos.get(f.z.i), pos.get(f.z.j)).slice(0, 2)) > TOL) mal('v' + f.z.pz, `El muro B${f.z.id} tiene que ser vertical.`, [], [f]);
  for (const f of F) {
    if (!f.hor) continue;
    if (f.pil) { const q = base(f, f.bajo), d = q && (q.find(x => !(x.pil && x.bajo === f.bajo)) || null); if (d) mal(`p${f.z.pz}`, `${may(nom(f))} de hormigón nacería sobre ${nom(d)} de ${qmat(d)}.${final}`, [f.bajo], [f]); continue; }
    for (const id of [f.z.i, f.z.j]) {
      const q = base(f, id); if (!q) continue; const p = q.find(x => x.pil && x.bajo !== id), v = !p && q.find(x => !x.pil && sostenida(x, id));
      if (p || v) mal(`${p ? 'c' : 'b'}${f.z.pz}/${id === f.z.i ? 0 : 1}`, `La viga B${f.z.id} de hormigón se apoyaría en ${nom(p || v)} de ${qmat(p || v)}.${final}`, [id], [f]);
    }
  }
  /* una viga metálica se sostiene sola en ese nudo si a los dos lados llega a un pilar, a un apoyo o a otro hormigón */
  function sostenida(x, id) { const k = x.ids.findIndex(i => L(i) === L(id)); if (k <= 0 || k === x.ids.length - 1) return false; const s = i => apoyado(i) || hay(i).some(r => r.f !== x && (r.f.hor || (r.f.pil && r.f.bajo !== i))); return x.ids.slice(0, k).some(s) && x.ids.slice(k + 1).some(s); }
  // un grupo de vigas de hormigón sin pilar, muro ni apoyo propios, agarrado solo a metal
  const padre = new Map(), raiz = i => { while (padre.has(i) && padre.get(i) !== i) i = padre.get(i); return i; }; for (const f of F) if (f.hor) f.ids.forEach(i => { const k = L(i); if (!padre.has(k)) padre.set(k, k); padre.set(raiz(k), raiz(L(f.ids[0]))); });
  const grupos = new Map(); for (const f of F) if (f.hor) { const r = raiz(L(f.ids[0])); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(f); }
  for (const g of grupos.values()) {
    if (g.some(f => f.pil || f.ids.some(apoyado)) || g.some(f => R.some(r => r.barras.includes(f.z.bs[0].id)))) continue;
    const met = g.flatMap(f => f.ids).flatMap(i => hay(i).filter(r => !r.f.hor).map(r => ({ i, f: r.f }))); if (new Set(met.map(q => L(q.i))).size < 2) continue; // sujeto por un solo sitio está a medio dibujar
    mal('g' + g[0].z.pz, `${g.length === 1 ? `La viga B${g[0].z.id} de hormigón solo estaría sostenida` : `Las vigas ${g.map(f => 'B' + f.z.id).join(', ')} de hormigón solo estarían sostenidas`} por ${qmat(met[0].f)}. Tienen que llegar a un pilar, a un muro o a un apoyo de hormigón.`, met.map(q => q.i), g);
  }
  return R;
}
/* Dónde nace el acero en el hormigón en ese nudo: 'cabeza', 'viga', 'lateral', 'corona', 'pantalla' o null */
function naceEnHormigon(m, id) {
  const l = m.barras.filter(b => (b.i === id || b.j === id) && !esTirante(b.sec)), met = l.filter(b => b.sec.mat !== 'hormigon'); if (!met.length) return null;
  const p = m.pos(id), W = pantallas(m).filter(w => dentroPantalla(w, p)), w = W.find(w => p[2] < w.z1 - TOL) || W[0]; if (w) return { t: p[2] > w.z1 - TOL ? 'corona' : 'pantalla', b: w.b.id, met }; // si otro muro sigue hacia arriba, no es coronación
  const H = l.filter(b => b.sec.mat === 'hormigon'), d = b => V.norm(V.sub(m.pos(b.i === id ? b.j : b.i), p))[2]; if (!H.length) return null; const pil = H.filter(b => Math.abs(d(b)) > 0.7);
  if (pil.length) return { t: pil.some(b => d(b) > 0) ? 'lateral' : 'cabeza', b: pil[0].id, met }; return { t: 'viga', b: H[0].id, met };
}
/* Todos los nudos en que el metal arranca de hormigón: [{n, t, b, met}] */
function arranquesHormigon(m) { return m.barras.some(b => b.sec.mat === 'hormigon') ? m.nudos.map(n => { const q = naceEnHormigon(m, n.id); return q && { n: n.id, ...q }; }).filter(Boolean) : []; }
const POR_HOR = 'llega a hormigón: su placa se comprueba aparte, en «Placas del acero sobre hormigón»';
const LUGAR_HOR = { cabeza: 'en la cabeza del pilar', viga: 'en la viga', lateral: 'en la cara del pilar', corona: 'en lo alto del muro', pantalla: 'en la cara del muro' };
