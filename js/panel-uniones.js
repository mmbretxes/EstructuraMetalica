/* Uniones rígidas viga-pilar, cumbreras y empalmes: panel, editor de nudo con su dibujo, colores en el modelo y tabla */
'use strict';
const une = { ids: [], error: '' }; // nudos que se están editando
const resUniones = () => valido() ? unionesDe(M, cal.R) : null;
const viendoUniones = () => modo === 'calc' && cal.vista === 'uni';
const geoUnion = id => nudosUnion(M).lista.find(J => J.id === id);
/* Unión de un nudo: comprobada si hay resultados; si no, solo sus medidas */
const unionDe = id => unionesDe(M, valido() ? cal.R : null).de.get(id) || null;
const TXT_WP = ['sin refuerzo del alma', 'una chapa en el alma', 'dos chapas en el alma'];
function textoRefuerzo(r) {
  const D = r.D, l = []; if (D.rs && D.ri) l.push(`chapas de continuidad de ${fmt(D.tr, 1)}`); else if (D.rs || D.ri) l.push(`${D.rs ? (r.J.tapa ? 'tapa' : 'chapa superior') : 'chapa inferior'} de ${fmt(D.tr, 1)}`);
  if (D.wp) l.push(`${TXT_WP[D.wp]}, de ${fmt(D.wt, 1)}`); if (D.dg) l.push(`diagonal de ${fmt(D.dt, 1)}`); if (D.me) l.push(`chapa intermedia de ${fmt(D.tm, 1)}`); r.J.vigas.forEach((v, i) => { if (v.ca && !(r.J.emp && i)) l.push(`${r.J.emp ? 'cartelas' : `cartela bajo ${v.nombre}`} de ${fix(v.ca.L, 0)} × ${fix(v.ca.h, 0)}`); }); return l.length ? l.join('; ') : 'sin refuerzos';
}
const estadoUnion = r => r.sin ? '<span class="sv">sin calcular</span>' : r.cumple ? '<span class="ok">Cumple</span>' : '<span class="err">No cumple</span>', rigTxt = s => s === Infinity ? 'sin límite' : `${fix(s / 1e9, 1)} MN·m/rad`;

const conPerp = J => J.alma.length + J.ver.filter(v => v.al).length > 0;
/* Vigas de un nudo: las de las alas y, aparte, las que llegan al alma */
const textoVigas = (J, f) => { const y = l => l.map(f).join(' y '); return [J.vigas.length ? y(J.vigas) : '', J.alma.length ? `al alma, ${y(J.alma)}` : ''].filter(Boolean).join('; '); };
function panelUniones() {
  const R = cal.R, U = nudosUnion(M), G = validarUni(M.uni), v = resUniones(), CE = nudosCelosia(M), hayCe = CE.lista.length + CE.otras.length > 0, hayTi = M.barras.some(b => esTirante(b.sec)), hayVi = viguetasM().lista.length > 0, hayAr = articuladasM().lista.length > 0, mas = hayCe || hayTi || hayVi || hayAr; let H = vistaCal() + `<h2>Uniones</h2><p class="sv">Vigas en I o en H empotradas en un pilar en I o en H, soldadas o con chapa de testa atornillada, cumbreras y empalmes de vigas, vigas articuladas a un pilar, viguetas y correas que llegan a otra viga, nudos de las cerchas, anclajes de los tirantes y placas del acero que llega a hormigón, con todas las combinaciones ELU. El programa propone chapas, tornillos y soldaduras, y se cambian nudo a nudo.</p>
    <button class="pri ancho" data-cal="calcular">${valido() ? 'Volver a calcular' : 'Calcular y comprobar'}</button><p id="estCal" role="status" class="sv" style="margin-top:6px"></p>`;
  if (cal.error) H += `<p class="err" role="alert">${esc(cal.error)}</p>`; if (R && cal.viejo) H += '<p class="err" role="alert">Has cambiado el modelo: vuelve a calcular para comprobar.</p>';
  if (mas && U.lista.length) H += `<h3>${U.lista.some(J => !J.emp) ? U.lista.some(J => J.emp) ? 'Viga-pilar, cumbreras y empalmes' : 'Viga-pilar' : 'Cumbreras y empalmes'}</h3>`; if (!U.lista.length) H += mas ? '' : '<p class="sv">No hay ninguna viga unida rígidamente a un pilar de acero o a otra que la continúe, ni cerchas.</p>';
  else if (v) { const mal = v.lista.filter(r => !r.cumple), semi = v.lista.filter(r => r.vigas.some(q => q.clase !== 'rígida')); H += `<p><b>${v.lista.length}</b> ${v.lista.length === 1 ? 'nudo' : 'nudos'}: ${mal.length ? `<b class="err">${mal.length} no cumple${mal.length > 1 ? 'n' : ''}</b>` : '<span class="ok">todos cumplen</span>'}.${semi.length ? ` <span class="sv">En ${semi.length} la unión no llega a ser rígida.</span>` : ''}</p>${mal.length ? '<button type="button" data-unimal>Seleccionar los que no cumplen</button>' : ''}`; }
  const sin = cartelasSueltas(); if (sin.length) H += `<p class="err">${sin.length === 1 ? 'Hay una cartela que no se tiene en cuenta: su viga ya no llega' : `Hay ${sin.length} cartelas que no se tienen en cuenta: sus vigas ya no llegan`} al ala de un pilar ni a otra viga que ${sin.length === 1 ? 'la' : 'las'} continúe.</p><button type="button" data-carquita>${sin.length === 1 ? 'Quitarla' : 'Quitarlas'}</button>`;
  const ids = [...sel.nudos].filter(geoUnion);
  if (ids.length) {
    const r = unionDe(ids[0]); H += `<h3>${ids.length === 1 ? `Nudo N${ids[0]}` : `${ids.length} nudos seleccionados`}</h3>`;
    if (ids.length === 1 && r) H += `<p>${r.J.emp ? `${esc(r.J.titulo)} (${esc(nombreSeccion(r.J.base.sec))})` : `${esc(nombreSeccion(r.J.base.sec))} con ${textoVigas(r.J, q => `${q.nombre} (${esc(nombreSeccion(q.b.sec))})`)}`}: ${estadoUnion(r)}${r.sin ? '' : `, ${pctAcero(r.eta)} %`}</p>${alzadoUnion(r, 280, 230)}${conPerp(r.J) ? lateralUnion(r, 280, 190) : ''}<p class="sv">${conTesta(r) ? `${esc(textoTestas(r)[0].toUpperCase() + textoTestas(r).slice(1))}. ` : ''}${esc(textoRefuerzo(r)[0].toUpperCase() + textoRefuerzo(r).slice(1))}${textoRefuerzo(r) === 'sin refuerzos' ? '' : ' mm'}.${r.manda && !r.sin ? ` Manda: ${esc(r.manda.nombre.toLowerCase())}.` : ''}</p>${huecoSug(r.id)}`;
    H += `<button type="button" class="ancho" data-uniedit>${ids.length === 1 ? 'Editar el nudo…' : 'Editar estos nudos a la vez…'}</button>`;
  } else if (U.lista.length) H += `<p class="sv" style="margin-top:8px">${sel.nudos.size ? ([...sel.nudos].some(i => geoCel(i) || geoAnc(i) || geoVig(i) || geoArt(i) || geoHor(i)) ? '' : 'En lo seleccionado no hay uniones de este tipo.') : 'Pincha un nudo, en el dibujo o en la tabla, para ver y editar su unión.'}</p>`;
  const ne = sinEmpalmar(sel.nudos).length; if (ne) H += `<button type="button" class="ancho" data-unemp>${ne > 1 ? 'Empalmar aquí las vigas…' : 'Empalmar aquí la viga…'}</button><p class="sv">${ne > 1 ? `Por ${ne} de los nudos seleccionados pasan vigas de una sola pieza. Si en la obra van en dos trozos, empálmalas para comprobar esas uniones.` : 'Por aquí pasa una viga de una sola pieza. Si en la obra va en dos trozos, empálmala para comprobar esa unión.'}</p>`;
  H += bloqueViguetas('art') + bloqueViguetas('vig') + bloqueCelosia() + bloqueAnclajes(); H += `<h3>Datos generales</h3>${U.lista.length || !hayCe ? campo('Pórticos', `<select data-ug="tras">${opc([[1, 'Sin arriostrar'], [0, 'Arriostrados']], G.tras)}</select>`) : ''}${U.lista.some(J => !J.emp && J.vigas.length) ? campo('Vigas a pilar', `<select data-ug="rig">${opc(Object.entries(TIPOS_RIG), G.rig)}</select>`) : ''}${U.lista.some(J => J.emp) ? campo('Cumbreras y empalmes', `<select data-ug="emp">${opc(Object.entries(TIPOS_EMP), G.emp)}</select>`) : ''}${hayAr ? campo('Vigas articuladas', `<select data-ug="art">${opc(Object.entries(TIPOS_ART), G.art)}</select>`) + (G.art === 'ang' ? '<p class="sv">A los tubos, y donde no caben los angulares, el programa pone una chapa.</p>' : '') : ''}${CE.lista.some(J => J.lat || J.cab) ? campo('Cerchas a pilar', `<select data-ug="cer">${opc(Object.entries(TIPOS_CER_G), G.cer)}</select>`) : ''}${hayVi ? campo('Viguetas', `<select data-ug="vig">${opc(Object.entries(TIPOS_VIG), G.vig)}</select>`) : ''}${campo('Acero de chapas', `<select data-ug="ac">${opc([['', `El ${yLista([...(U.lista.some(J => !J.emp) || (!U.lista.length && !hayCe) ? ['del pilar'] : []), ...(U.lista.some(J => J.emp) ? ['de la viga'] : []), ...(hayCe ? ['del cordón'] : [])]).replace(' y ', ' o ')}`], ...Object.keys(ACERO_PLACA)], G.ac)}</select>`)}${U.lista.length || !hayCe ? `<p class="sv">Una unión es rígida si su rigidez llega a ${G.tras ? 25 : 8}·EI/L de la viga (EN 1993-1-8 5.2.2.5). El cálculo de esfuerzos la supone siempre perfectamente rígida.</p>` : ''}`;
  const uo = U.otras.filter(o => !o.hor); H = H.replace('<h3>Datos generales</h3>', () => bloqueHor() + '<h3>Datos generales</h3>');
  if (uo.length) { const c = new Map(); uo.forEach(o => c.set(o.por, (c.get(o.por) || 0) + 1)); H += `<details><summary>${uo.length} ${uo.length === 1 ? 'encuentro' : 'encuentros'} de otro tipo, sin comprobar</summary>${[...c].sort((a, b) => b[1] - a[1]).map(([t, n]) => `<p class="sv">${n}: la viga ${esc(t).replace(/^la viga /, '').replace(/^el pilar/, 'llega a un pilar, pero $&').replace(/^hay /, 'coincide: hay ')}.</p>`).join('')}</details>`; }
  return H;
}

/* ---------- Dibujo ---------- */
const colUnion = (r, z, base) => { const e = r.sin ? 0 : Math.max(...[z].flat().map(k => r.zonas[k] || 0)); return e > 1.0001 ? '#e57368' : e > 0.9 ? '#f0c060' : base; };
const sinCompr = (J, v) => nudosArticulados(M).hechas.has(v.b.id + '/' + (v.b.i === J.id ? 0 : 1)) ? 'articulada, aparte' : 'sin comprobar'; // lo que se dibuja y no se comprueba con las vigas rígidas
const NEGRO_SOLD = '#17232e', _svgUnion = (J, W, H, t) => `<svg class="dg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${t} de N${J.id}"><defs><marker id="fl${J.id}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="#607d8b"/></marker></defs>`;
/* Escala común de los dibujos: de milímetros a píxeles, con polígonos, líneas, textos y flechas */
function lienzoUnion(J, W, H, x0, x1, y0, y1, m, m2 = m) {
  const e = Math.min((W - 2 * m) / (x1 - x0), (H - 2 * m2) / (y1 - y0)), f = v => v.toFixed(1), X = x => W / 2 + (x - (x0 + x1) / 2) * e, Y = t => H / 2 - (t - (y1 + y0) / 2) * e, d = P => P.map(([x, t]) => f(X(x)) + ' ' + f(Y(t))).join('L');
  const pol = (P, c, s = '#24476b', w = 0.9, op = '') => `<path d="M${d(P)}Z" fill="${c}" stroke="${s}" stroke-width="${w}"${op}/>`;
  return { e, X, Y, pol, caja: (a, b, t0, t1, ...r) => pol([[a, t0], [b, t0], [b, t1], [a, t1]], ...r), lin: (P, c, w, op = '') => `<path d="M${d(P)}" fill="none" stroke="${c}" stroke-width="${w}"${op}/>`,
    txt: (x, y, c, an = 'middle') => `<text x="${f(x)}" y="${f(y)}" text-anchor="${an}" font-size="12">${esc(c)}</text>`, fl: (a, b) => `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="#607d8b" stroke-width="1" marker-end="url(#fl${J.id})"/>` };
}
const rotuloViga = v => `${v.nombre} · ${nombreSeccion(v.b.sec)}`, pieSold = a => Math.max(a, 3) * Math.SQRT2, TRAZOS = ' stroke-dasharray="4 3"';
/* Viga perpendicular cortada, vista de frente: su sección con los cordones que la unen al alma del pilar */
function seccionPerp(r, i, L) {
  const { J, D } = r, v = J.alma[i], w = D.w[i], p = v.d.q, wa = pieSold(w.aw), wf = pieSold(w.af), t0 = v.inf, t1 = v.sup, b = p.b / 2, x = v.xo, tw = p.tw / 2, y = tw + p.r, n = (a, b, c, d) => L.caja(a, b, c, d, NEGRO_SOLD, NEGRO_SOLD, 0.4);
  let s = v.pol.map(P => L.pol(P, colUnion(r, ['psolv' + i, 'pala-sup' + i, 'pala-inf' + i], '#8fabc6'))).join('');
  for (const g of [-1, 1]) s += n(x + g * tw, x + g * (tw + wa), t0 + v.tf + p.r, t1 - v.tf - p.r);
  for (const [a, e, g] of [[0, t1, 1], [1, t0, -1]]) if (![D.rs, D.ri][a]) { s += n(x - b, x + b, e, e + g * wf); for (const h of [-1, 1]) s += n(x + h * y, x + h * b, e - g * v.tf, e - g * (v.tf + wf)); }
  return s;
}
/* Una viga del alzado: con sus alas inclinadas si lo están, su cartela, su chapa de testa, sus cordones y las zonas del pilar que van justas. pie y top: hasta dónde llega el pilar */
function vigaAlzado(r, i, L, vuelo, hm, pie, top) {
  const { J, D } = r, v = J.vigas[i], q = J.d.q, hc = q.h, xi = hc / 2 - q.tf, xt = J.emp ? -(D.te ? D.te[i].tp : 0) : xi, { e, pol, lin } = L;
  const te = D.te && D.te[i], tp = te ? te.tp : D.me ? D.tm / 2 : 0, a = v.s * (hc / 2 + tp), b = v.s * (hc / 2 + vuelo), d0 = v.tan * tp, d = v.tan * vuelo, tr = (t0, t1, c) => pol([[a, t0 + d0], [b, t0 + d], [b, t1 + d], [a, t1 + d0]], c); let s = tr(v.inf0, v.sup, colUnion(r, ['solv' + i, 'cpun' + i], '#d5e1ec')); const ca = v.ca, ct = ca && contornoCartela(v, D.v[i].rp ? D.v[i].trp : 0), en = L => L.map(p => [v.s * (hc / 2 + p[0]), p[1]]);
  if (ca) { s += tr(v.inf0, v.inf0 + v.tf, colUnion(r, 'cvig' + i, '#8fabc6')); if (ct.alma) s += pol(en(ct.alma), colUnion(r, 'calm' + i, '#d5e1ec')); s += pol(en(ct.ala), colUnion(r, ['viga-inf' + i, 'sol-inf' + i], '#8fabc6')); if (ct.ch) s += pol(en(ct.ch), colUnion(r, 'cpun' + i, '#c98f45'), '#7a5424'); if (ct.alma) { const [c0, c1, c2] = en(ct.alma); s += lin([c2, c1, c0], NEGRO_SOLD, Math.max(1.2, ca.al * e)); } } // alma y ala de la cartela, con sus cordones
  if (te) s += pol([[v.s * hc / 2, te.y0], [a, te.y0], [a, te.y1], [v.s * hc / 2, te.y1]], colUnion(r, 'tes' + i, '#c98f45'), '#7a5424') + (J.emp && !i ? [] : te.filas) /* en un empalme, con la segunda chapa ya dibujada */.map(f => [[xt - 0.85 * te.d, xt], [hc / 2 + tp, hc / 2 + tp + 0.65 * te.d]].map(([p, q]) => pol([[v.s * p, f.t - 0.87 * te.d], [v.s * q, f.t - 0.87 * te.d], [v.s * q, f.t + 0.87 * te.d], [v.s * p, f.t + 0.87 * te.d]], TORN_2D, '#263238', 0.5)).join('') + lin([[v.s * (xt - 1.2 * te.d), f.t], [v.s * (hc / 2 + tp), f.t]], '#263238', 1)).join('');
  for (const [z, t0, t1, af, tg] of [['sup', v.sup - v.tf, v.sup, D.v[i].af, v.tan], ['inf', v.inf, v.inf + v.tfi, D.v[i].afi, ca ? ca.tani : v.tan]]) {
    if (z === 'sup' || !ca) s += tr(t0, t1, colUnion(r, ['viga-' + z + i, 'sol-' + z + i, 'cvig' + i], '#8fabc6'));
    // zonas del pilar que van justas
    const zc = (t0 + t1) / 2, k = 0.55 * D.bs / 2, ea = r.sin ? 0 : r.zonas['alma-' + z + i] || 0, el = r.sin ? 0 : r.zonas['ala-' + z + i] || 0, zona = (x, xf, h, c, st, g, op) => zc + h < pie(v.s * x) ? '' : pol([[v.s * x, Math.max(zc - h, pie(v.s * x))], [v.s * xf, Math.max(zc - h, pie(v.s * xf))], [v.s * xf, Math.min(zc + h, top(v.s * xf))], [v.s * x, Math.min(zc + h, top(v.s * x))]], c > 1.0001 ? '#e57368' : '#f0c060', st, g, op);
    if (ea > 0.9) s += zona(xi, xi - k, 0.12 * hm, ea, 'none', 0, ' opacity=".85"'); if (el > 0.9) s += zona(xi, hc / 2, 0.13 * hm, el);
    const w = pieSold(af), tri = (t, g) => pol([[a, t + tg * tp], [a + v.s * w, t + tg * (tp + w)], [a, t + tg * tp + g * w]], NEGRO_SOLD, NEGRO_SOLD, 0.5); s += D.sa ? '' : tri(t1, 1) + tri(t0, -1);
  }
  if (!D.v[i].aw) return s; const wa = pieSold(D.v[i].aw), y = v.d.q.r; for (const [t0, t1] of [[v.inf0 + v.tf + y, v.sup - v.tf - y], ...(ct && ct.alma ? [[v.inf + v.tfi, v.inf0]] : [])]) s += pol([[a, t0], [a + v.s * wa, t0], [a + v.s * wa, t1], [a, t1]], NEGRO_SOLD, NEGRO_SOLD, 0.3); // cordón del alma
  return s;
}
/* Alzado en el plano del alma del pilar */
function alzadoUnion(r, W = 520, H = 460, cotas = false) {
  if (r.J.emp) return alzadoEmpalme(r, W, H, cotas); const { J, D } = r, q = J.d.q, hc = q.h, xi = hc / 2 - q.tf, todas = todasUnion(J), ala = J.ver.filter(v => !v.al), lados = [...J.vigas, ...ala], tm = Math.max(...todas.map(v => v.sup)), tb = Math.min(...todas.map(v => v.inf)), hm = tm - tb, vuelo = Math.max(0.75 * hm, 120, ...J.vigas.map(v => v.ca ? 1.12 * v.ca.L * v.co : 0));
  const x0 = -hc / 2 - (lados.some(v => v.s < 0) ? vuelo : 0.12 * hc), x1 = hc / 2 + (lados.some(v => v.s > 0) ? vuelo : 0.12 * hc), arr = J.tapa ? Math.max(J.fin(hc / 2), J.fin(-hc / 2)) + 0.08 * hm : tm + 0.42 * hm, aba = (J.ab ? tb : Math.min(tb, J.ini(hc / 2), J.ini(-hc / 2))) - (J.ab ? J.alma.length ? 0.6 : 0.42 : 0.08) * hm;
  const L = lienzoUnion(J, W, H, x0, x1, aba, arr, cotas ? 34 : 12), { e, X, Y, pol, lin } = L, top = x => J.tapa || J.cambia ? J.fin(x) : arr, pie = x => J.ab ? aba : J.ini(x); let ym = 0;
  let s = _svgUnion(J, W, H, 'Alzado de la unión');
  // pilar: alma, panel y alas
  if (J.cambia) s += L.caja(...J.otro, J.fin(0), arr, '#dfe8f0'); // el tramo de arriba, de otro perfil
  s += pol([[-xi, pie(-xi)], [xi, pie(xi)], [xi, top(xi)], [-xi, top(-xi)]], '#d5e1ec');
  s += pol([[-xi, Math.max(tb, pie(-xi))], [xi, Math.max(tb, pie(xi))], [xi, Math.max(tb, pie(xi), Math.min(tm, top(xi)))], [-xi, Math.max(tb, pie(-xi), Math.min(tm, top(-xi)))]], colUnion(r, 'panel', D.wp ? '#e6cfa6' : '#c6d6e5'), 'none', 0);
  if (D.wp) { const v = todas.reduce((a, b) => b.z > a.z ? b : a), c = (v.sup + v.inf) / 2, y1 = Math.min(c + D.lsw / 2, top(0)), y0 = Math.max(c - D.lsw / 2, pie(0)); s += pol([[-D.bs / 2, y0], [D.bs / 2, y0], [D.bs / 2, y1], [-D.bs / 2, y1]], colUnion(r, 'panel', '#e6cfa6'), '#7a5424', 1, ' stroke-dasharray="5 3"'); }
  J.alma.forEach((v, i) => [['sup', v.sup - v.tf / 2], ['inf', v.inf + v.tf / 2]].forEach(([z, t]) => { const x = r.sin ? 0 : r.zonas['pcar-' + z + i] || 0, h = 0.13 * hm; if (x > 0.9) s += pol([[-xi, t - h], [xi, t - h], [xi, Math.min(t + h, top(xi))], [-xi, Math.min(t + h, top(-xi))]], x > 1.0001 ? '#e57368' : '#f0c060', 'none', 0, ' opacity=".85"'); }));
  for (const g of [-1, 1]) s += pol([[g * xi, pie(g * xi)], [g * hc / 2, pie(g * hc / 2)], [g * hc / 2, top(g * hc / 2)], [g * xi, top(g * xi)]], colUnion(r, 'ppan', '#8fabc6'));
  // vigas, con sus alas inclinadas si lo están; en gris, las que no se comprueban. Con chapa de testa, la viga acaba en ella
  for (const v of ala) { const a = v.s * (hc / 2 + 8), b = v.s * (hc / 2 + vuelo), d = v.tan * vuelo; s += pol([[a, v.inf], [b, v.inf + d], [b, v.sup + d], [a, v.sup]], '#eceff1', '#90a4ae', 0.9, TRAZOS); }
  J.vigas.forEach((_, i) => { s += vigaAlzado(r, i, L, vuelo, hm, pie, top); });
  // refuerzos
  const N = nivelesUnion(J, D); for (const n of N) { const a = n.s * xi, y = n.t - n.tan * q.tf, y2 = n.t - n.tan * (q.tf + 2 * xi), h = D.tr / 2; s += pol([[a, y - h], [-a, y2 - h], [-a, y2 + h], [a, y + h]], colUnion(r, 'cont-' + n.a, '#c98f45'), '#7a5424'); }
  if (D.dg) { const [a, b] = diagonalUnion(J, r.vigas.filter(v => !v.perp).reduce((x, v) => Math.abs(v.M) > Math.abs(x) ? v.M : x, 0)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * D.dt / 2, (b[0] - a[0]) / l * D.dt / 2]; s += pol([[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], '#c98f45', '#7a5424'); }
  s += lin([[0, aba], [0, arr]], '#90a4ae', 0.7, ' stroke-dasharray="8 3 2 3"');
  // vigas que llegan al alma: a trazos las de detrás; las de delante, cortadas
  const delante = v => v.s * J.fr > 0, oculta = v => { for (const P of v.pol) s += pol(P, 'none', '#546e7a', 1, TRAZOS); }; J.alma.filter(v => !delante(v)).forEach(oculta);
  J.ver.filter(v => v.al).forEach(v => { if (delante(v)) for (const P of v.pol) s += pol(P, '#eceff1', '#90a4ae', 1, TRAZOS); else oculta(v); }); J.alma.forEach((v, i) => { if (delante(v)) s += seccionPerp(r, i, L); });
  if (cotas) {
    const t = (x, y, ...o) => { ym = Math.max(ym, y); return L.txt(x, y, ...o); }, fl = L.fl, perp = [...J.alma, ...J.ver.filter(v => v.al)]; let fila = Y(tb) + (perp.length ? 20 : 0);
    lados.forEach(v => { const x = X(v.s * (hc / 2 + vuelo * 0.55)), y = Y((v.sup + (v.inf0 ?? v.inf)) / 2 + v.tan * vuelo * 0.55) + 4; s += t(x, y, rotuloViga(v)); if (v.por) s += t(x, y + 15, sinCompr(J, v)); });
    const pon = c => { s += t(X(0), fila, c); fila += 15; }; perp.filter(delante).forEach(v => pon(`${v.nombre}, delante`)); perp.filter(v => !delante(v)).forEach(v => pon(`${v.nombre}, detrás`));
    if (N.length) { const n = N[N.length - 1], tx = `${N.length > 1 ? 'chapas' : n.a ? 'chapa' : J.tapa ? 'tapa' : 'chapa'} de ${fmt(D.tr, 1)}`; if (perp.length) pon(tx); else { const x = X(n.s * -xi * 0.35), y = Y(n.t - n.tan * (q.tf + 1.35 * xi)); s += fl([X(0), y + 40], [x, y + D.tr / 2 * e + 2]) + t(X(0), y + 53, tx); } }
    if (D.wp) { const c = `alma ${D.wp > 1 ? '2 × ' : '+ '}${fmt(D.wt, 1)}`; if (perp.length) pon(c); else s += t(X(0), Y((tm + tb) / 2) - 8, c); } if (D.dg) s += t(X(0), Y((tm + tb) / 2) + 22, `diagonal ${fmt(D.dt, 1)}`);
    s += t(X(0), J.ab ? Math.max(Y(aba) + 16, fila + 3) : Y(arr) - 6, nombreSeccion(J.base.sec)); // debajo de la lista, si llega hasta ahí
    if (J.vigas.length) { const k = J.vigas.length - 1, v = J.vigas[k], xs = X(v.s * (hc / 2 + vuelo * 0.5)), yb = Y(v.inf + v.tan * vuelo * 0.5); s += fl([xs, yb + 26], [X(v.s * (hc / 2 + (D.te ? D.te[k].tp : 0))) + v.s * 4, Y(v.inf) + 3]) + t(xs, yb + 40, D.sa ? 'alas a tope' : D.v[k].afi !== D.v[k].af ? `alas a = ${fmt(D.v[k].af, 1)} y ${fmt(D.v[k].afi, 1)}` : `alas a = ${fmt(D.v[k].af, 1)}`) + t(xs, yb + 55, `alma a = ${fmt(D.v[k].aw, 1)}`) + (D.te ? t(xs, yb + 70, `chapa de testa de ${fmt(D.te[k].tp, 1)}`) : ''); }
    J.vigas.forEach((v, i) => { if (!v.ca) return; const k = v.ca, x = X(v.s * (hc / 2 + vuelo * 0.5)), y = Y(v.inf + v.tan * vuelo * 0.5) + (i === J.vigas.length - 1 ? D.te ? 87 : 72 : 40); s += t(x, y, `cartela ${textoCartela(k)}`) + t(x, y + 15, `alma ${fmt(k.tw, 1)}, ala ${fmt(k.tf, 1)}, a = ${fmt(k.al, 1)}`) + (D.v[i].rp ? t(x, y + 30, `chapas en la punta de ${fmt(D.v[i].trp, 1)}`) : ''); });
  }
  return (ym > H - 6 ? s.replace(`viewBox="0 0 ${W} ${H}"`, `viewBox="0 0 ${W} ${Math.ceil(ym + 8)}"`) : s) + '</svg>'; // más alto si los rótulos de abajo lo piden
}
/* Alzado lateral, cortado por el eje del pilar: las vigas perpendiculares enteras, con sus soldaduras. La que se ve delante en el alzado queda a la izquierda */
function lateralUnion(r, W = 520, H = 300, cotas = false) {
  const { J, D } = r, q = J.d.q, w2 = q.tw / 2, perp = [...J.alma, ...J.ver.filter(v => v.al)], todas = todasUnion(J), tm = Math.max(...todas.map(v => v.sup)), tb = Math.min(...todas.map(v => v.inf)), hm = tm - tb, B = q.b / 2, vuelo = Math.max(0.75 * hm, 120), lado = v => -Math.sign(v.s * J.fr);
  const x0 = perp.some(v => lado(v) < 0) ? -B - vuelo : -1.3 * B, x1 = perp.some(v => lado(v) > 0) ? B + vuelo : 1.3 * B, arr = J.tapa ? J.fin(0) + 0.08 * hm : tm + 0.35 * hm, aba = (J.ab ? tb : Math.min(tb, J.ini(0))) - 0.42 * hm, pie = J.ab ? aba : J.ini(0), L = lienzoUnion(J, W, H, x0, x1, aba, arr, cotas ? 30 : 12), { X, Y, pol, caja } = L, top = J.tapa ? J.fin(0) : arr;
  let s = _svgUnion(J, W, H, 'Alzado lateral de la unión') + caja(-B, B, pie, top, '#dfe8f0') + caja(-w2, w2, pie, top, '#4a6c8f');
  if (D.wp) { const v = todas.reduce((a, b) => b.z > a.z ? b : a), c = (v.sup + v.inf) / 2; for (const g of D.wp > 1 ? [1, -1] : [1]) { const k = -g * J.fr; s += caja(k * w2, k * (w2 + D.wt), c - D.lsw / 2, Math.min(c + D.lsw / 2, top), '#c98f45', '#7a5424'); } }
  J.ver.filter(v => v.al).forEach(v => { const k = lado(v), a = k * (w2 + 8), b = k * (B + vuelo), d = v.tan * Math.abs(b - a); s += pol([[a, v.inf], [b, v.inf + d], [b, v.sup + d], [a, v.sup]], '#eceff1', '#90a4ae', 0.9, TRAZOS); });
  const cen = n => n.t - n.tan * q.h / 2; for (const n of nivelesUnion(J, D)) for (const k of [-1, 1]) s += caja(k * w2, k * (w2 + D.bst), cen(n) - D.tr / 2, cen(n) + D.tr / 2, colUnion(r, 'cont-' + n.a, '#c98f45'), '#7a5424');
  J.alma.forEach((v, i) => {
    const k = lado(v), p = v.d.q, w = D.w[i], a0 = w2 + (D.wp > 1 || (D.wp && v.s > 0) ? D.wt : 0), fin = B + vuelo, y = (x, t) => t + v.tan * (x - w2), tr = (a, t0, t1, c) => pol([[k * a, y(a, t0)], [k * fin, y(fin, t0)], [k * fin, y(fin, t1)], [k * a, y(a, t1)]], c), wa = pieSold(w.aw), wf = pieSold(w.af);
    s += tr(a0, v.inf + v.tf, v.sup - v.tf, colUnion(r, 'psolv' + i, '#d5e1ec')) + caja(k * a0, k * (a0 + wa), v.inf + v.tf + p.r, v.sup - v.tf - p.r, NEGRO_SOLD, NEGRO_SOLD, 0.3);
    for (const [z, a, t0, t1] of [['sup', 0, v.sup - v.tf, v.sup], ['inf', 1, v.inf, v.inf + v.tf]]) {
      const ch = [D.rs, D.ri][a], ini = ch ? Math.max(a0, w2 + D.bst) : a0, x = r.sin ? 0 : r.zonas['pcar-' + z + i] || 0; s += tr(ini, t0, t1, colUnion(r, 'pala-' + z + i, '#8fabc6')); if (x > 0.9) s += caja(-w2, w2, t0 - 0.1 * hm, Math.min(t1 + 0.1 * hm, top), x > 1.0001 ? '#e57368' : '#f0c060');
      if (ch) s += pol([[k * ini, y(ini, t0)], [k * (ini + 3), y(ini, t0) - 1], [k * (ini + 3), y(ini, t1) + 1], [k * ini, y(ini, t1)]], NEGRO_SOLD, NEGRO_SOLD, 1.2); else for (const [t, g] of [[t1, 1], [t0, -1]]) s += pol([[k * a0, t], [k * (a0 + wf), t + v.tan * wf], [k * a0, t + g * wf]], NEGRO_SOLD, NEGRO_SOLD, 0.5);
    }
  });
  s += L.lin([[0, aba], [0, arr]], '#cfd8dc', 0.7, ' stroke-dasharray="8 3 2 3"');
  if (cotas) {
    s += L.txt(X(0), Y(aba) + 16, nombreSeccion(J.base.sec)); perp.forEach(v => { const x = X(lado(v) * (B + vuelo * 0.5)), y = Y((v.sup + v.inf) / 2 + v.tan * vuelo * 0.5) + 4; s += L.txt(x, y, rotuloViga(v)); if (v.por) s += L.txt(x, y + 15, sinCompr(J, v)); });
    J.alma.forEach((v, i) => {
      const k = lado(v), w = D.w[i], x = X(k * (B + vuelo * 0.5)), yb = Y(v.inf + v.tan * vuelo * 0.5), pt = D.ri ? [X(k * (w2 + D.bst + 4)), Y(v.inf) + 3] : [X(k * (w2 + pieSold(w.af))) + k * 3, Y(v.inf) + 4], an = a => [D.rs, D.ri][a] ? 'a tope' : `a = ${fmt(w.af, 1)}`;
      s += L.fl([x, yb + 22], pt) + L.txt(x, yb + 35, D.rs && D.ri ? 'alas a tope' : D.rs || D.ri ? `ala de arriba ${an(0)}` : `alas ${an(0)}`) + (D.rs + D.ri === 1 ? L.txt(x, yb + 50, `ala de abajo ${an(1)}`) : '') + L.txt(x, yb + (D.rs + D.ri === 1 ? 65 : 50), `alma a = ${fmt(w.aw, 1)}`);
    });
  }
  return s + '</svg>';
}
/* Sección del pilar por las chapas de continuidad (las de arriba si las hay), con las vigas que llegan y sus cordones */
function plantaUnion(r, W = 520, H = 190) {
  const { J, D } = r, q = J.d.q, B0 = Math.max(q.b, ...J.vigas.map(v => v.d.q.b), ...(D.te || []).map(P => P.b)) / 2, vu = 0.55 * q.h, vy = 0.5 * q.h, lados = [...J.vigas, ...J.ver.filter(v => !v.al)], perp = [...J.alma, ...J.ver.filter(v => v.al)], g2 = v => -v.s * J.fr, a = D.rs || !D.ri ? 0 : 1, chapa = D.rs || D.ri, zo = ['sup', 'inf'][a]; if (perp.length) H = 290;
  const L = lienzoUnion(J, W, H - 16, lados.some(v => v.s < 0) ? -q.h / 2 - vu : -q.h / 2 - 10, lados.some(v => v.s > 0) ? q.h / 2 + vu : q.h / 2 + 10, perp.some(v => g2(v) < 0) ? -B0 - vy : -B0, perp.some(v => g2(v) > 0) ? B0 + vy : B0, 15, 14), { X, Y, pol, caja } = L, xi = q.h / 2 - q.tf, w = q.tw / 2, neg = (x0, x1, y0, y1) => caja(x0, x1, y0, y1, NEGRO_SOLD, NEGRO_SOLD, 0.4), gris = (x0, x1, y0, y1) => caja(x0, x1, y0, y1, '#eceff1', '#90a4ae', 0.9, TRAZOS);
  let s = _svgUnion(J, W, H, 'Sección del pilar');
  J.vigas.forEach((v, i) => { const te = D.te && D.te[i], x = v.s * (q.h / 2 + (te ? te.tp : 0)), b = v.d.q.b / 2; if (te) s += caja(v.s * q.h / 2, x, -te.b / 2, te.b / 2, colUnion(r, 'tes' + i, '#dfb981'), '#7a5424'); s += caja(x, v.s * (q.h / 2 + vu), -b, b, '#c9d8e6') + neg(x, x + v.s * (D.sa ? 3 : pieSold(D.v[i].af)), -b, b); });
  J.ver.forEach(v => { const m = v.pol.flat().map(p => p[0]), lo = Math.min(...m), hi = Math.max(...m); s += v.al ? gris(lo, hi, g2(v) * (w + 8), g2(v) * (B0 + vy)) : gris(v.s * (q.h / 2 + 8), v.s * (q.h / 2 + vu), -hi * J.fr, -lo * J.fr); });
  if (chapa) for (const g of [1, -1]) { const y0 = g * w, y1 = g * (w + D.bst), k = D.cl, z = pieSold(D.ar) * 0.7; s += pol([[-xi + k, y0], [xi - k, y0], [xi, y0 + g * k], [xi, y1], [-xi, y1], [-xi, y0 + g * k]], colUnion(r, 'cont-' + a, '#dfb981'), '#7a5424') + neg(-xi + k, xi - k, y0, y0 + g * z); for (const h of [-1, 1]) s += neg(h * xi, h * (xi - z), y0 + g * k, y1); }
  J.alma.forEach((v, i) => {
    const g = g2(v), p = v.d.q, b = p.b / 2, x = v.xo, w0 = w + (D.wp > 1 || (D.wp && v.s > 0) ? D.wt : 0), y0 = chapa ? Math.max(w0, w + D.bst) : w0, bu = chapa ? b : D.w[i].bu / 2; s += caja(x - b, x + b, g * y0, g * (B0 + vy), colUnion(r, 'pala-' + zo + i, '#c9d8e6')) + neg(x - bu, x + bu, g * y0, g * (y0 + (chapa ? 3 : pieSold(D.w[i].af))));
    for (const h of [-1, 1]) s += L.lin([[x + h * p.tw / 2, g * w0], [x + h * p.tw / 2, g * (B0 + vy)]], '#546e7a', 0.8, TRAZOS); // su alma, por debajo del ala, sigue hasta el pilar
  });
  s += caja(-xi, xi, -w, w, '#4a6c8f'); for (const g of [-1, 1]) s += caja(g * xi, g * q.h / 2, -q.b / 2, q.b / 2, '#4a6c8f'); if (D.wp) for (const k of D.wp > 1 ? [1, -1] : [1]) { const g = -k * J.fr; s += caja(-D.bs / 2, D.bs / 2, g * w, g * (w + D.wt), '#b07d3c', '#7a5424'); }
  if (D.te) J.vigas.forEach((v, i) => { const te = D.te[i], x = q.h / 2 + te.tp, m = 0.87 * te.d; for (const g of [-1, 1]) for (const [p, r] of [[x, x + 0.65 * te.d], [xi - 1.2 * te.d, xi]]) s += caja(v.s * p, v.s * r, v.xo + g * te.w / 2 - m, v.xo + g * te.w / 2 + m, 'none', '#263238', 0.9, TRAZOS); }); // tornillos, a otra altura
  if (perp.length) { lados.forEach(v => { s += L.txt(X(v.s * (q.h / 2 + vu * 0.6)), Y(0) + 4, v.nombre); }); perp.forEach(v => { s += L.txt(X(v.xo) + 8, Y(g2(v) * (B0 + vy * 0.6)) + 4, v.nombre, 'start'); }); }
  return s + `<text x="${W / 2}" y="${H - 6}" text-anchor="middle" font-size="12">${chapa ? `${J.alma.length ? 'Planta' : 'Sección'} por las chapas${D.rs && D.ri ? '' : a ? ' de abajo' : ' de arriba'}: ${D.bst} × ${fmt(D.tr, 1)} mm a cada lado, con esquinas cortadas a ${D.cl} mm` : J.alma.length ? 'Planta por las alas de arriba' : 'Sección del pilar'}</text></svg>`;
}

/* ---------- Editor ---------- */
/* Qué datos usa una unión, tal como está: al editar varios nudos a la vez, cada dato va solo a los que lo usan */
const SOLO_PILAR = new Set(['rs', 'ri', 'dg', 'wp', 'wt', 'tr', 'dt', 'ar']), DATOS_UNION = ['ti', 'px', 'sa', 'rp', 'cm', 'tm', 'rs', 'pf'];
const usaDato = (k, { J, D }) => SOLO_PILAR.has(k) ? !J.emp : k === 'pf' || k === 'pw' ? J.alma.length > 0 : k === 'cm' ? !!J.emp && !D.te && !D.fijaMe : k === 'tm' ? !!D.me : k === 'rp' ? D.v.some(w => w.rp !== undefined) : k === 'ti' ? J.vigas.length > 0 : ['sa', 'af', 'aw'].includes(k) ? J.vigas.length > 0 && !!(!J.emp || D.te || D.me) : !!D.te;
const nudosDato = k => une.ids.filter(i => usaDato(k, unionDe(i)));
const ORDEN_UNION = ['Montaje', 'Pilar', 'Viga', 'Cordón', 'Barras', 'Cartela', 'Bulón', 'Vigueta', 'Tornillos', 'Chapa', 'Soldaduras', 'Continuidad', 'Jácena', 'Barra', 'Refuerzos'];
function listaUnion(r) {
  let H = '', g = ''; for (const q of [...r.comp].sort((a, b) => ORDEN_UNION.indexOf(a.grupo) - ORDEN_UNION.indexOf(b.grupo) || b.eta - a.eta)) { if (r.sin && q.comb) continue; if (q.grupo !== g) { H += `${g ? '</ul>' : ''}<p class="sv" style="margin:6px 0 0">${q.grupo}</p><ul class="comps">`; g = q.grupo; } H += `<li title="${esc(q.ref + (q.comb ? ' · ' + q.comb : ''))}">${q.eta <= 1.0001 ? '<span class="ok">✓</span>' : '<span class="err">✕</span>'} <b>${esc(q.nombre)}: ${q.req ? (q.eta <= 1.0001 ? 'cumple' : 'no cumple') : pctAcero(q.eta) + ' %'}</b><br>${esc(q.val)} <span class="sv">[${esc(q.ref)}${q.comb ? `; comb. ${numComb(q.comb) || esc(q.comb)}` : ''}]</span></li>`; }
  return H + (g ? '</ul>' : '');
}
/* Lo que cambia el momento del extremo al contar con que la unión cede */
function cedeUnion(v, emp) {
  if (v.clase === 'rígida' || v.Mr === undefined) return ''; const a = Math.abs(v.M) / 1e6, b = v.Mr * Math.sign(v.M) / 1e6, p = a > 1e-9 ? 1 - b / a : 0, t = Math.round(Math.abs(p) * 100); // en kN·m
  if (Math.abs(a - b) < 0.05 || t < 5) return ` El cálculo la supone rígida, y aquí apenas influye: contando con que cede, el momento en ese extremo ${t ? `${p > 0 ? 'bajaría' : 'subiría'} un ${t} %` : 'sería el mismo'}.`;
  return ` El cálculo la supone rígida. Contando con que cede, el momento en ese extremo pasaría de ${fix(a, 1)} a ${fix(b, 1)} kN·m (un ${t} % ${p > 0 ? `menos), y esa diferencia iría ${emp ? 'a otros puntos de las vigas: cuenta con ella en su centro y en las uniones o apoyos de sus otros extremos' : 'hacia el centro de la viga'}` : 'más), porque otras uniones ceden más que esta'}.`;
}
function rigidezUnion(r) {
  return r.vigas.map(v => `<p><b>${v.nombre}</b>: Mj,Rd = ${fix(v.MRd / 1e6, 1)} kN·m${r.sin ? '' : ` para M = ${fix(Math.abs(v.M) / 1e6, 1)} kN·m`}; limita ${esc(v.manda)}.<br>Rigidez ${rigTxt(v.Si)}: <b${v.clase === 'rígida' ? ' class="ok"' : ' style="color:var(--nar)"'}>${v.clase}</b> (rígida desde ${rigTxt(v.lim)}).${cedeUnion(v, r.J.emp)}</p>`).join('');
}
/* Vista 3D del nudo: se crea una vez y se recoloca en cada redibujado del editor, sin perder el giro */
const u3 = { caja: null, vis: null, grande: false }, BOT_U3 = [['3D', '3D'], ['frente', 'Frente'], ['lado', 'Lado'], ['planta', 'Planta']];
function montarVista3D(r) {
  const hueco = $('#hueco3d'); if (!u3.caja) {
    const c = u3.caja = document.createElement('div'); c.className = 'uni3d'; c.innerHTML = `<canvas></canvas><canvas tabindex="0" data-k="u3" role="application" aria-label="Vista 3D del nudo. Gira con las flechas, acerca y aleja con más y menos."></canvas><div class="uni3dBot">${BOT_U3.map(([k, t]) => `<button type="button" data-u3="${k}">${t}</button>`).join('')}<button type="button" data-u3="grande"></button></div><div class="uni3dVer" role="group" aria-label="Barras que se ven"></div>`;
    const [a, b] = c.querySelectorAll('canvas'); u3.vis = new VisorUnion(a, b); if (!u3.vis.gl) c.innerHTML = '<p class="vacio">Este navegador no puede mostrar la vista 3D. Los dibujos de abajo dan la misma información.</p>'; else {
      const v = u3.vis; let ar = null; b.addEventListener('contextmenu', e => e.preventDefault());
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.focus({ preventScroll: true }); try { b.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ } ar = { x: e.clientX, y: e.clientY, mover: e.button === 1 || e.shiftKey }; });
      b.addEventListener('pointermove', e => { if (!ar) return; const dx = e.clientX - ar.x, dy = e.clientY - ar.y; ar.x = e.clientX; ar.y = e.clientY; if (ar.mover) v.desplazar(dx, dy); else v.orbitar(dx, dy); });
      for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { ar = null; });
      b.addEventListener('dblclick', () => v.vista('3D'));
      b.addEventListener('wheel', e => { e.preventDefault(); const q = b.getBoundingClientRect(); v.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0015), e.clientX - q.left, e.clientY - q.top); }, { passive: false });
      b.addEventListener('keydown', e => { const g = { ArrowLeft: [15, 0], ArrowRight: [-15, 0], ArrowUp: [0, -15], ArrowDown: [0, 15] }[e.key], z = { '+': 0.85, '-': 1.18 }[e.key]; if (!g && !z) return; e.preventDefault(); if (g) v.orbitar(...g); else v.zoom(z, b.clientWidth / 2, b.clientHeight / 2); });
      c.addEventListener('click', e => { const k = e.target.dataset.u3; if (!k) return; if (k !== 'grande') return v.vista(k); u3.grande = !u3.grande; $('#dUnion').classList.toggle('grande', u3.grande); rotuloGrande(); $('#dUnion').scrollTop = 0; });
      c.addEventListener('change', e => { const i = e.target.dataset.u3v; if (i) { e.stopPropagation(); v.ocultar(+i, !e.target.checked); } });
      rotuloGrande();
    }
  }
  hueco.append(u3.caja); if (!u3.vis.gl) return; u3.vis.poner(r, M);
  u3.caja.querySelector('.uni3dVer').innerHTML = [...u3.vis.malla.barras].map(([i, t]) => `<label><input type="checkbox" data-u3v="${i}"${u3.vis.fuera.has(i) ? '' : ' checked'}>${t}</label>`).join('');
}
const rotuloGrande = () => { u3.caja.querySelector('[data-u3=grande]').textContent = u3.grande ? 'Reducir' : 'Ampliar'; };
function abrirUnion(ids, cel = !ids.some(geoUnion)) { une.cel = cel; une.ids = ids.filter(cel === 'vig' ? geoVig : cel === 'art' ? geoArt : cel === 'anc' ? geoAnc : cel === 'hor' ? geoHor : cel ? geoCel : geoUnion); une.error = ''; if (!une.ids.length) return; pintarUnion(); const d = $('#dUnion'); if (!d.open) d.showModal(); d.scrollTop = 0; }
function pintarUnion() {
  if (une.cel === 'vig' || une.cel === 'art') return pintarViguetas(); if (une.cel === 'anc') return pintarAnclajes(); if (une.cel === 'hor') return pintarHor(); if (une.cel) return pintarCelosia();
  const d = $('#dUnion'); une.ids = une.ids.filter(geoUnion); if (!une.ids.length) { if (d.open) d.close(); return; }
  const id = une.ids[0], r = unionDe(id), { J, D } = r, uno = une.ids.length === 1, us = une.ids.map(i => M.nudo(i).uni || {}), usDe = k => { const l = nudosDato(k).map(i => M.nudo(i).uni || {}); return l.length ? l : [{}]; }, val = k => { const x = comun(usDe(k), u => u[k] ?? null); return x === null ? '' : fmt(x, 1); }, varios = k => comun(usDe(k), u => u[k] ?? '') === null;
  const lista = (k, t, l, auto) => campo(t, `<select data-un="${k}" data-k="un${k}">${varios(k) ? '<option value="*" selected>Varios</option>' : ''}${opc([['', `Automático: ${auto}`], ...l], varios(k) ? '*' : usDe(k)[0][k] ?? '')}</select>`), caja = (k, t, auto, no) => `<label class="campo cota"><span>${t}</span><input data-un="${k}" data-k="un${k}" inputmode="decimal" value="${val(k)}" placeholder="${no ? '–' : varios(k) ? 'varios' : typeof auto === 'string' ? auto : fmt(auto, 1)}"${no ? ' disabled' : ''}></label>`, sino = [[1, 'Sí'], [0, 'No']], sn = x => x ? 'sí' : 'no';
  const f = firmaUnion(J), igual = nudosUnion(M).lista.filter(q => !une.ids.includes(q.id) && firmaUnion(q) === f), foco = document.activeElement && d.contains(document.activeElement) && document.activeElement.dataset.k, y = d.scrollTop;
  d.innerHTML = `<div class="uniCab"><h2>${uno ? `Nudo N${id}` : `${une.ids.length} nudos: ${une.ids.map(i => 'N' + i).join(', ')}`} · ${new Set(une.ids.map(i => [!!unionDe(i).D.te, geoUnion(i).emp].join())).size > 1 ? 'uniones distintas' : `${J.emp ? nombreEmp(J) + ', ' : ''}${D.te ? 'chapa de testa' : 'unión soldada'}`}</h2><span>${estadoUnion(r)}${r.sin ? '' : ` · ${pctAcero(r.eta)} %`}</span><button type="button" data-unx="cerrar">Cerrar</button></div>${uno ? '' : `<p class="sv">Lo que cambies se aplica a todos${new Set(une.ids.map(i => DATOS_UNION.map(k => usaDato(k, unionDe(i))).join())).size > 1 ? ' los que tengan ese dato' : ''}. El dibujo y las comprobaciones son de N${id}.</p>`}${une.error ? `<p class="err" role="alert">${esc(une.error)}</p>` : ''}${huecoSug(id)}
    <div class="uniDos"><div><div id="hueco3d"></div><p class="sv">Arrastra para girar; con Mayús o con el botón central, para desplazar. Rueda: acercar. Doble clic: volver al principio. Quita la marca de una barra para ver lo que tapa.</p>${alzadoUnion(r, 520, 440, true)}${conPerp(J) ? lateralUnion(r, 520, 330, true) : ''}${D.te ? vigasTesta(r).map(q => frenteTesta(r, ...q)).join('') : ''}${J.emp ? '' : plantaUnion(r)}<p class="sv">Marrón: chapas. Negro: soldaduras.${D.te ? ' Gris oscuro: tornillos; en la chapa de frente, llenos los que llegan a trabajar a tracción.' : ''} Ámbar: por encima del 90 %; rojo: no cumple.${conPerp(J) ? ' El segundo dibujo plano es la vista lateral, cortada por el eje del pilar.' : ''}${J.ver.length ? ' En gris a trazos, vigas que no se comprueban aquí.' : ''}${J.emp ? giroEmpalme(J) : ''}</p></div>
    <div>${bloqueTesta(r, us, lista, caja)}${J.emp ? bloqueEmpalme(r, uno, lista, caja, sino, sn) : `<h3>Refuerzos</h3>${lista('rs', J.tapa ? 'Tapa del pilar' : 'Chapa arriba', sino, sn(D.rs))}${lista('ri', 'Chapa abajo', sino, sn(D.ri))}${lista('wp', 'Alma del pilar', [[0, 'Sin refuerzo'], [1, 'Una chapa'], [2, 'Dos chapas']], ['sin refuerzo', 'una chapa', 'dos chapas'][D.wp])}${lista('dg', 'Diagonal', sino, sn(D.dg))}
      <div class="tres">${caja('tr', 'Chapas (mm)', D.tr, !D.rs && !D.ri)}${caja('wt', 'Alma (mm)', D.wt, !D.wp)}${caja('dt', 'Diagonal (mm)', D.dt, !D.dg)}</div>
      ${J.vigas.length ? `<h3>Cartelas bajo las vigas</h3>${bloquesCartela(uno)}${D.v.some(w => w.rp !== undefined) ? lista('rp', 'Chapas en la punta', sino, sn(D.v.some(w => w.rp))) : ''}` : ''}`}
      ${J.emp && !D.te && !D.me ? '' : `<h3>Soldaduras</h3>${J.vigas.length ? campo('Alas de la viga', `<select data-un="sa" data-k="unsa">${varios('sa') ? '<option value="*" selected>Varias</option>' : ''}${opc([['', 'En ángulo'], ['tope', 'A tope, penetración completa']], varios('sa') ? '*' : D.sa)}</select>`) : ''}<div class="tres">${J.vigas.length ? caja('af', 'Garganta alas', D.v[0].af, !!D.sa) + caja('aw', 'Garganta alma', D.v[0].aw) : ''}${J.emp ? '' : caja('ar', 'Garg. chapas', D.ar, !D.rs && !D.ri)}</div>`}
      ${J.alma.length ? `<p class="sv" style="margin:8px 0 2px">Vigas al alma del pilar: ${J.alma.map(v => v.nombre).join(' y ')}</p><div class="tres">${caja('pf', 'Garganta alas', D.w[0].af, !!(D.rs && D.ri))}${caja('pw', 'Garganta alma', D.w[0].aw)}</div>${D.rs || D.ri ? `<p class="sv">${D.rs && D.ri ? 'Sus alas van' : `El ala de ${D.rs ? 'arriba' : 'abajo'} va`} a tope contra el borde de la chapa, y su alma sigue hasta el alma del pilar.${D.rs && D.ri ? ' En automático, el programa pone siempre las dos chapas cuando llega una viga empotrada al alma.' : ''}</p>` : ''}` : ''}
      <p class="sv">Vacío: lo pone el programa (en gris).${J.emp && !D.te && !D.me ? '' : ' Todos los cordones van por las dos caras.'}${D.wp ? ` Chapas del alma: ${fix(D.bs, 0)} × ${fix(D.lsw, 0)} mm, soldadas en todo su contorno con garganta de ${fmt(D.awp, 1)} mm.` : ''}${D.dg ? ` Diagonal: garganta de ${fmt(D.ad, 1)} mm.` : ''}</p>
      <div class="acc">${us.some(u => Object.keys(u).length) ? '<button type="button" data-unx="auto">Volver a lo automático</button>' : ''}${uno && igual.length && (Object.keys(us[0]).length || J.vigas.some(v => v.ca)) ? `<button type="button" data-unx="copiar">Copiar a ${igual.length === 1 ? `N${igual[0].id}, que es igual` : `los ${igual.length} nudos iguales`}</button>` : ''}<button type="button" data-unx="deshacer"${M.pasado.length ? '' : ' disabled'}>Deshacer</button></div>
      <h3>Resistencia y rigidez</h3>${rigidezUnion(r)}${D.te ? vigasTesta(r).map(q => filasTestaTxt(r, ...q)).join('') : ''}${r.avisos.map(a => `<p class="err">⚠ ${esc(a)}</p>`).join('')}</div></div>
    <h3>Comprobaciones</h3>${r.sin ? `<p class="sv" role="status">${cal.va ? 'Calculando…' : cal.viejo ? 'Has cambiado el modelo: vuelve a calcular para comprobar.' : 'Todavía no hay esfuerzos.'}</p><button type="button" class="pri" data-unx="calc">Calcular y comprobar</button>${cal.error ? `<p class="err">${esc(cal.error)}</p>` : ''}` : ''}<div class="uniComps">${listaUnion(r)}</div>`;
  montarVista3D(r); d.scrollTop = y; if (foco) { const n = d.querySelector(`[data-k="${foco}"]`); if (n) { n.focus(); if (n.select) n.select(); } }
}
/* Cambia los datos de unión de unos nudos: f recibe y modifica una copia de lo fijado */
const cambiarUnion = (ids, f) => hacer(() => ids.forEach(i => { const n = M.nudo(i), o = { ...n.uni }; f(o); const v = validarUnionNudo(o); if (v) n.uni = v; else delete n.uni; }));
$('#dUnion').addEventListener('change', e => {
  if (e.target.dataset.uc) return editarCartela(e.target);
  const k = e.target.dataset.un, x = e.target.value.trim(); if (!k || x === '*') return; une.error = ''; const v = x === '' ? null : ['sa', 'ti', 'px', 'tc'].includes(k) ? x : num(x), rg = RANGO_UNI[k] || RANGO_TES[k] || ENTERO_TES[k];
  if (v !== null && (validarUnionNudo({ [k]: v }) || {})[k] !== v) { une.error = `Escribe un ${ENTERO_TES[k] ? 'número entero' : 'valor'} entre ${rg ? rg.join(' y ') : 'los de la lista'}${ENTERO_TES[k] ? '' : ' mm'}, o déjalo vacío.`; return pintarUnion(); }
  cambiarUnion(nudosDato(k), o => { if (v === null) delete o[k]; else o[k] = v; });
});
$('#dUnion').addEventListener('click', e => {
  const b = e.target.closest('[data-unx]'), a = b && b.dataset.unx; if (!a) return; une.error = '';
  if (a === 'cerrar') $('#dUnion').close(); else if (a === 'calc') lanzarCalculo(); else if (a === 'deshacer') recalculando(() => M.deshacer()); else if (a === 'auto') cambiarUnion(une.ids, o => { for (const k in o) delete o[k]; });
  else if (a === 'copiar') copiarUnion(geoUnion(une.ids[0])); else if (a === 'sinemp') empalmarEn([...une.ids], false);
});

$('#pCal').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; if ('uniedit' in b.dataset) abrirUnion([...sel.nudos], b.dataset.uniedit === 'cel');
  else if ('unimal' in b.dataset) { sel.barras.clear(); sel.nudos = new Set(resUniones().lista.filter(r => !r.cumple).map(r => r.id)); refrescar(); }
});
$('#pCal').addEventListener('change', e => { const k = e.target.dataset.ug; if (k) hacer(() => { M.uni = validarUni({ ...M.uni, [k]: k === 'tras' ? +e.target.value : e.target.value }); }); });

/* Marca de lo que ha fijado el usuario en un nudo: en el tipo de unión y los tornillos, o en lo demás */
const fijadoUnion = (id, tes) => Object.keys(M.nudo(id).uni || {}).some(k => (['ti', 'px', 'td', 'tc'].includes(k) || k in RANGO_TES || k in ENTERO_TES) === tes) ? ' (fijado)' : '';
function tablaUniones() {
  const v = resUniones(); if (!v) return `<p class="vacio">${cal.viejo ? 'Los resultados ya no valen: vuelve a calcular.' : 'Todavía no hay resultados. Pulsa Calcular en la fase Cálculo.'}</p>`; const tc = tablaViguetas('art') + tablaViguetas('vig') + tablaCelosia() + tablaAnclajes() + tablaHor(); if (!v.lista.length) return tc || '<p class="vacio">No hay vigas unidas a un pilar de acero o empalmadas, ni viguetas, nudos de cercha, tirantes o placas sobre hormigón que se comprueben.</p>';
  return `<table><thead><tr><th>Nudo</th><th>Pilar o tipo</th><th>Vigas</th><th>Unión (mm)</th><th>Refuerzos (mm)</th><th class="n">Garganta alas</th><th class="n">M (kN·m)</th><th class="n">Mj,Rd (kN·m)</th><th>Rigidez</th><th class="n">Máximo</th><th>Manda</th><th>Estado</th></tr></thead><tbody>${[...v.lista].sort((a, b) => b.eta - a.eta).map(r => `<tr data-n="${r.id}"${sel.nudos.has(r.id) ? ' class="sel"' : ''}><td>N${r.id}</td><td>${r.J.emp ? TIPO_EMP[r.J.emp] : esc(nombreSeccion(r.J.base.sec))}</td><td>${textoVigas(r.J, q => `${q.nombre} ${esc(nombreSeccion(q.b.sec))}`)}</td><td>${conTesta(r) ? vigasTesta(r).map(([i]) => `chapa ${textoTesta(r.D.te[i])}, ${tornillosTesta(r.D.te[i])}`).join(' / ') : 'soldada'}${fijadoUnion(r.id, true)}</td><td>${esc(textoRefuerzo(r))}${fijadoUnion(r.id, false)}</td><td class="n">${[...new Set([...r.D.v.map(q => r.D.sa ? 'a tope' : fmt(q.af, 1)), ...r.D.w.map(q => r.D.rs && r.D.ri ? 'a tope' : fmt(q.af, 1))])].join(' / ')}</td><td class="n">${r.vigas.map(q => fix(Math.abs(q.M) / 1e6, 1)).join(' / ')}</td><td class="n">${r.vigas.map(q => fix(q.MRd / 1e6, 1)).join(' / ')}</td><td>${[...new Set(r.vigas.map(q => q.clase))].join(' / ')}</td><td class="n"><b>${pctAcero(r.eta)} %</b></td><td title="${esc(r.manda ? r.manda.val : '')}">${r.manda ? `${esc(r.manda.nombre)}${r.manda.comb ? ` (comb. ${numComb(r.manda.comb)})` : ''}` : '–'}</td><td>${estadoUnion(r)}</td></tr>`).join('')}</tbody></table>${tc}`;
}

/* ---------- En el modelo ---------- */
vis.extras = () => { const v = viendoUniones() && resUniones(); return [...[cartelasVisor, testasVisor, anclajesVisor, viguetasVisor, apoyosVisor, placasHorVisor].flatMap(f => { try { return f(); } catch (e) { console.error(e); return []; } }), ...(v ? [...v.lista.filter(r => todasUnion(r.J).some(q => vis.veBarra(q.b.id))).flatMap(solidosUnion), ...resCelosia().lista.filter(r => !conApoyo(r) && r.J.br.some(q => vis.veBarra(q.b.id))).flatMap(solidosCelosia)] : [])]; };
const _capaUniones = vis.capaCalculo;
vis.capaCalculo = function (g, lin, txt) {
  if (!viendoUniones()) return _capaUniones.call(this, g, lin, txt); const v = resUniones(); if (!v) return; const de = new Map(); for (const r of [...v.lista, ...resViguetas().lista, ...articuladasM().lista, ...resCelosia().lista, ...resAnclajes().lista, ...resHor().lista]) { const a = de.get(r.id); if (!a || (a.cumple && !r.cumple) || (a.cumple === r.cumple && r.eta > a.eta)) de.set(r.id, r); } const l = [...de.values()].filter(r => vis.veNudo(r.id)), pocas = l.length <= 60; // si en un nudo hay dos uniones, manda la peor
  for (const r of l) { const q = vis.proyectar(r.J.O); if (!q) continue; const c = !r.cumple ? '#c62828' : r.eta > 0.9 ? '#b26a00' : '#2e7d32'; g.beginPath(); g.arc(q[0], q[1], 8, 0, 7); g.strokeStyle = c; g.lineWidth = 2.5; g.stroke(); if (pocas || !r.cumple || sel.nudos.has(r.id)) txt(`${pctAcero(r.eta)} %`, q[0], q[1] + 18, c, 'center'); }
  txt('Uniones · rojo: no cumple · ámbar: más del 90 % · verde: cumple', 120, 20, '#37474f');
};
