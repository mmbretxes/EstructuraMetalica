/* Cumbreras y empalmes de vigas: su dibujo, sus datos en el editor de uniones y el empalme de una viga de una sola pieza */
'use strict';
const nombreEmp = J => TIPO_EMP[J.emp].toLowerCase(), medidasMedia = D => `${fmt(multiplo(D.pm.y1 - D.pm.y0, 5), 1)} × ${fmt(D.pm.b, 1)} × ${fmt(D.tm, 1)}`; // alto, ancho y grosor, como las de testa
/* El alzado se dibuja con el corte a plomo; si en la obra no lo está, se dice */
const giroEmpalme = J => { const g = Math.asin(Math.min(1, Math.abs(J.zc[2]))) * 180 / Math.PI; return g > 0.5 ? ` El alzado está girado ${fix(g, 1)}°: en la obra, el corte entre las dos vigas no va a plomo, sino inclinado ese ángulo.` : ''; };
/* Alzado en el plano de las vigas */
function alzadoEmpalme(r, W = 520, H = 460, cotas = false) {
  const { J, D } = r, vs = J.vigas, v0 = vs[0], k = v0.ca, hm = v0.sup - Math.min(...vs.map(v => v.inf)), vuelo = Math.max(0.8 * hm, 120, k ? 1.15 * k.L * v0.co : 0), en = (v, t) => [t, t + v.tan * vuelo], ts = [...vs.flatMap(v => [...en(v, v.sup), ...en(v, v.inf0), v.inf]), ...(D.te || []).flatMap(P => [P.y0, P.y1]), ...(D.me ? [D.pm.y0, D.pm.y1] : [])], aba = Math.min(...ts), arr = Math.max(...ts);
  const L = lienzoUnion(J, W, H, -vuelo, vuelo, aba, arr, cotas ? 30 : 12), { X, Y } = L; let s = _svgUnion(J, W, H, 'Alzado de la unión'); vs.forEach((_, i) => { s += vigaAlzado(r, i, L, vuelo); });
  if (D.me) s += L.caja(-D.tm / 2, D.tm / 2, D.pm.y0, D.pm.y1, colUnion(r, 'med', '#c98f45'), '#7a5424'); else if (!D.te) s += L.lin([[0, v0.inf0], [0, v0.sup]], NEGRO_SOLD, 3.5);
  if (cotas) {
    const w = D.v[0], pie = D.te ? D.te[0].y0 : D.me ? D.pm.y0 : v0.inf, ang = Math.atan(Math.abs(v0.tan)) * 180 / Math.PI; vs.forEach(v => { s += L.txt(X(v.s * vuelo * 0.55), Y((v.sup + v.inf0) / 2 + v.tan * vuelo * 0.55) + 4, rotuloViga(v)); });
    const l = [D.te ? `dos chapas de testa de ${textoTesta(D.te[0])}, con ${tornillosTesta(D.te[0])}` : D.me ? `chapa intermedia de ${medidasMedia(D)}` : 'a tope, con penetración completa en alas y alma', ...(D.te || D.me ? [`alas ${D.sa ? 'a tope' : `a = ${fmt(w.af, 1)}${w.afi !== w.af ? ` y ${fmt(w.afi, 1)}` : ''}`}, alma a = ${fmt(w.aw, 1)}`] : []), ...(k ? [`cartelas de ${textoCartela(k)}: alma ${fmt(k.tw, 1)}, ala ${fmt(k.tf, 1)}, a = ${fmt(k.al, 1)}${w.rp ? `, con chapas en la punta de ${fmt(w.trp, 1)}` : ''}`] : []), ...(ang > 0.5 ? [`corte de cada viga a ${fix(ang, 1)}° de su perpendicular`] : [])];
    const y = Y(aba) + 36; s += L.fl([X(0), y - 12], [X(0), Y(pie) + 3]) + l.map((t, i) => L.txt(X(0), y + 15 * i, t)).join(''); const alto = Math.ceil(y + 15 * l.length); if (alto > H) s = s.replace(`viewBox="0 0 ${W} ${H}"`, `viewBox="0 0 ${W} ${alto}"`);
  }
  return s + '</svg>';
}
/* Datos propios de un empalme en el editor: la chapa intermedia y la cartela, que es igual en las dos vigas */
function bloqueEmpalme(r, uno, lista, caja, sino, sn) {
  const { J, D } = r; let H = ''; if (!D.te) H = (D.fijaMe ? '' : lista('cm', 'Chapa intermedia', sino, 'no')) + (D.me ? `<div class="tres">${caja('tm', 'Grosor chapa (mm)', D.tm)}</div><p class="sv">Chapa intermedia de ${medidasMedia(D)} mm: las dos vigas se sueldan a ella.${D.fijaMe ? ' Hace falta porque las alas cambian ahí de dirección.' : ''}</p>` : '<p class="sv">Las dos vigas se sueldan a tope entre sí, con penetración completa en las alas y en el alma: la unión resiste lo mismo que el perfil.</p>');
  if (uno && J.emp === 'rec') H += M.nudo(J.id).emp && J.vigas[0].b.pz === J.vigas[1].b.pz ? '<button type="button" data-unx="sinemp">Quitar el empalme</button>' : '<p class="sv">Son dos barras distintas, una a continuación de otra. Si en la obra es una sola viga, selecciónalas y pulsa «Unir alineadas».</p>';
  return H + `<h3>Cartela bajo las vigas</h3>${bloquesCartela(uno)}${D.v.some(w => w.rp !== undefined) ? lista('rp', 'Chapas en la punta', sino, sn(D.v.some(w => w.rp))) : ''}`;
}
/* Nudos por los que pasa una viga de una sola pieza que no está empalmada ahí */
const sinEmpalmar = ids => [...ids].filter(id => { const p = piezaEmpalmable(M, id); return p && !empalmaA(M.nudo(id), p[0].pz); });
/* Pone o quita el empalme de vigas de una sola pieza en unos nudos. Al quitarlo, se van también sus datos y sus cartelas, salvo si la unión que hay ahora es otra: la de un pilar o la de dos barras distintas */
const otraUnion = id => { const J = geoUnion(id); return !!J && (!J.emp || J.vigas[0].b.pz !== J.vigas[1].b.pz); };
function empalmarEn(ids, si) {
  const otras = new Set(ids.filter(otraUnion)), pz = new Map(ids.map(id => [id, (piezaEmpalmable(M, id) || [{}])[0].pz])); recalculando(() => hacer(() => ids.forEach(id => { const n = M.nudo(id); if (si) { if (n.emp) delete n.uni; /* era de otra viga */ n.emp = pz.get(id) ? 'p' + pz.get(id) : 1; return; } delete n.emp; if (otras.has(id)) return; delete n.uni; M.barras.filter(b => b.i === id && M.barras.some(q => q.j === id && q.pz === b.pz)).forEach(b => { delete b.cai; delete M.barras.find(q => q.j === id && q.pz === b.pz).caj; }); })));
  if (si) abrirUnion(ids); else if ($('#dUnion').open) pintarUnion();
}
/* Opción del menú de los nudos por los que pasa una viga de una sola pieza */
function menuEmpalme(ns) {
  const con = ns.filter(n => n.emp && !sinEmpalmar([n.id]).length && !(otraUnion(n.id) && geoUnion(n.id).emp)) /* entre dos barras distintas hay empalme con marca o sin ella */, s = new Set(sinEmpalmar(ns.map(n => n.id))), sin = ns.filter(n => s.has(n.id)); if (!con.length && !sin.length) return [];
  return [{ sep: 1 }, ...(sin.length ? [{ t: sin.length === 1 ? 'Empalmar aquí la viga…' : 'Empalmar aquí las vigas…', f: () => empalmarEn(sin.map(n => n.id), true) }] : []), ...(con.length ? [{ t: con.length === 1 ? 'Quitar el empalme de la viga' : 'Quitar los empalmes de las vigas', f: () => empalmarEn(con.map(n => n.id), false) }] : [])];
}
$('#pCal').addEventListener('click', e => { if (e.target.closest('[data-unemp]')) empalmarEn(sinEmpalmar(sel.nudos), true); });
