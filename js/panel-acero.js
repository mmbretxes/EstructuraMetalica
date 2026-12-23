/* Comprobación de perfiles de acero: panel, colores y etiquetas en el dibujo, tabla y análisis barra a barra */
'use strict';
Object.assign(cal, { vista: 'esf', aceComb: '' });
/* Resultados con el cálculo y el modelo actuales; se guardan hasta el siguiente cambio */
function resAcero() { if (!valido()) return null; const g = M._memo.get('ace'); if (g && g.R === cal.R) return g.v; const v = comprobarAcero(M, cal.R); v.de = new Map(v.barras.map(b => [b.pz, b])); M._memo.set('ace', { R: cal.R, v }); return v; }
const viendoAcero = () => modo === 'calc' && cal.vista === 'ace' && valido();
const pctAcero = e => e > 9.98 ? '> 999' : fix(e * 100, 0), estadoAcero = r => r.cumple ? '<span class="ok">Cumple</span>' : '<span class="err">No cumple</span>';
const numComb = t => (/^(\d+)\. /.exec(t) || [])[1];
const vistaCal = () => `<div class="seg" role="group" aria-label="Qué se ve">${[['esf', 'Esfuerzos'], ['ace', 'Perfiles de acero'], ['uni', 'Uniones']].map(([k, t]) => `<button type="button" data-vcal="${k}" aria-pressed="${cal.vista === k}">${t}</button>`).join('')}</div>`;

function panelAcero() {
  const R = cal.R, G = M.ace, sG = (t, k, l) => campo(t, `<select data-ga="${k}">${opc(l, G[k])}</select>`), nG = (t, k) => campo(t, `<input data-ga="${k}" data-k="ga${k}" inputmode="decimal" value="${G[k] || ''}" placeholder="no se comprueba">`), tr = [[1, 'Traslacional'], [0, 'Arriostrada']];
  let H = vistaCal() + `<h2>Comprobación de perfiles de acero</h2><p class="sv">Resistencia y pandeo con todas las combinaciones ELU; flecha y desplome con las ELS características. No cambia ningún perfil.</p>
    <button class="pri ancho" data-cal="calcular">${valido() ? 'Volver a calcular' : 'Calcular y comprobar'}</button><p id="estCal" role="status" class="sv" style="margin-top:6px"></p>`;
  if (cal.error) H += `<p class="err" role="alert">${esc(cal.error)}</p>`; if (R && cal.viejo) H += '<p class="err" role="alert">Has cambiado el modelo: vuelve a calcular para comprobar.</p>';
  const v = resAcero(), ps = piezasSel().filter(z => z.sec.mat === 'acero');
  if (v) {
    const mal = v.barras.filter(b => !b.cumple), otras = M.piezas().length - v.barras.length; H += v.barras.length ? `<p><b>${v.barras.length}</b> ${v.barras.length === 1 ? 'barra' : 'barras'} de acero: ${mal.length ? `<b class="err">${mal.length} no cumple${mal.length > 1 ? 'n' : ''}</b>` : '<span class="ok">todas cumplen</span>'}.${otras ? ` <span class="sv">${otras} de otros materiales, sin comprobar.</span>` : ''}</p>${mal.length ? '<button type="button" data-malas>Seleccionar las que no cumplen</button>' : ''}` : '<p class="sv">No hay barras de acero.</p>';
    if (ps.length === 1 && v.de.get(ps[0].pz)) H += fichaAcero(ps[0], v); else H += `<p class="sv" style="margin-top:8px">${ps.length > 1 ? `${ps.length} barras seleccionadas: los datos de abajo se aplican a todas.` : 'Pincha una barra, en el dibujo o en la tabla, para analizarla.'}</p>`;
  }
  if (ps.some(z => !esTirante(z.sec))) H += datosBarraAcero(ps.filter(z => !esTirante(z.sec)), v);
  const an = validarAna(M.ana); return H + `<h3>Datos generales</h3>${an.seg ? '<p class="sv">Pilares con su longitud entre nudos (β = 1): el desplazamiento de la estructura ya está en los esfuerzos, con las imperfecciones y el segundo orden cuando αcr < 10 (EN 1993-1-1 5.2.2). Se cambia en «Esfuerzos».</p>' : `${sG('En dirección X', 'tx', tr)}${sG('En dirección Y', 'ty', tr)}<p class="sv">Análisis en primer orden: los pilares de una estructura traslacional pandean con más longitud. Elige Arriostrada solo si en esa dirección hay cruces, pantallas o núcleos que lo impidan.</p>`}
    ${sG('Cargas de las vigas', 'zg', [[1, 'Sobre el ala superior'], [0, 'En el centro del perfil']])}${sG('Tabiques y pavimentos', 'fi', [[500, 'Frágiles: L/500'], [400, 'Ordinarios: L/400'], [300, 'Resto: L/300'], [0, 'No se comprueba']])}${sG('Antes de los tabiques', 'ant', [['pp', 'Solo el peso propio'], ['perm', 'Todas las permanentes']])}${nG('Confort, L /', 'fc')}${nG('Apariencia, L /', 'fa')}${nG('Desplome, H /', 'ds')}<p class="sv">Flechas del CTE: integridad con la flecha activa (lo que se carga después de los tabiques), confort con las acciones variables y apariencia con la combinación casi permanente. En voladizos, L es el doble del vuelo.</p>
    <p class="sv">γM0 = γM1 = 1,05; γM2 = 1,25. Cargas concentradas sobre el alma: en apoyos, pilares que llegan al ala y cargas puntuales, sin rigidizadores (con un apoyo sin pilar se supone longitud de apoyo nula). No se comprueban los agujeros ni el alabeo por torsión. Las uniones, en «Uniones», arriba.</p>`;
}
/* Datos editables de las barras seleccionadas */
function datosBarraAcero(ps, v) {
  const r = ps.length === 1 && v ? v.de.get(ps[0].pz) : null, val = k => { const x = comun(ps, z => (z.ac || {})[k] ?? null); return x === null ? '' : fmt(x, 3); }, caja = (k, t, au) => `<label class="campo cota"><span>${t}</span><input data-ba="${k}" data-k="ba${k}" inputmode="decimal" value="${val(k)}" placeholder="${au === undefined || au === null ? 'auto' : fmt(au, 2)}"></label>`, b2 = l => Math.max(...l.map(t => t.b));
  let H = `<h3>${ps.length === 1 ? `Pandeo de B${ps[0].id}` : 'Pandeo de las seleccionadas'}</h3><div class="cotas tres">${caja('by', 'β eje y', r && b2(r.ty))}${caja('bz', 'β eje z', r && b2(r.tz))}${caja('lt', 'Vuelco (m)', r && Math.max(...r.tz.map(t => t.L)) / 1000)}</div><p class="sv">Vacío: lo calcula el programa (en gris). β multiplica la distancia entre los nudos que sujetan la barra. Eje y: pandeo en el plano del alma; eje z: el débil. Vuelco: distancia entre puntos que sujetan el ala comprimida.</p>`;
  if (ps.every(z => Math.abs(V.norm(V.sub(M.pos(z.j), M.pos(z.i)))[2]) < 0.7)) { const f = comun(ps, z => (z.ac || {}).fi ?? ''); H += campo('Tabiques bajo la barra', `<select data-ba="fi">${f === null ? '<option value="*" selected>Varios</option>' : ''}${opc([['', 'Lo general'], [500, 'Frágiles: L/500'], [400, 'Ordinarios: L/400'], [300, 'Resto: L/300'], [0, 'Ninguno: no se comprueba']], f)}</select>`); }
  if (ps.every(z => z.sec.tipo === 'L' && !z.sec.doble)) { const a = comun(ps, z => (z.ac || {}).ua || ''); H += campo('Unión del angular', `<select data-ba="ua">${a === null ? '<option value="*" selected>Varias</option>' : ''}${opc([['', 'Por un ala, soldada (la mayor)'], ['menor', 'Por el ala menor, soldada'], ['no', 'Centrada (por las dos alas)']], a)}</select>`) + '<p class="sv">Unido por un ala: a tracción, con el área del angular equivalente (EN 1993-1-8 4.13); a compresión, con la esbeltez eficaz de las barras de celosía (anejo BB.1.2).</p>'; }
  const D = ps.filter(z => z.sec.doble); if (!D.length) return H; const u = r && r.ud, un = comun(D, z => (z.ac || {}).un || '');
  H += `<h3>Unión de los dos perfiles</h3>${campo('Unión', `<select data-ba="un">${un === null ? '<option value="*" selected>Varias</option>' : ''}${opc([['', 'Automática (según la separación)'], ...Object.entries(UNION_DOBLE)], un)}</select>`)}`;
  if (u && u.tipo === 'cont') return H + '<p class="sv">Los dos perfiles van soldados y trabajan como uno solo: no hay presillas que comprobar.</p>';
  H += `<div class="cotas tres">${caja('pa', 'Cada (mm)', u && u.a)}${u && u.tipo === 'forro' ? '' : caja('pb', 'Ancho (mm)', u && u.bp) + caja('pt', 'Grosor (mm)', u && u.tp)}</div>`;
  if (u) H += u.tipo === 'forro' ? `<p class="sv">${ps[0].sec.doble.disp === 'cruz' ? 'En cruz' : 'Muy próximos'}: ${u.n - 1} forros intermedios, cada ${fix(u.a, 0)} mm. Hasta ${fix(u.lim, 0)} mm (${ps[0].sec.doble.disp === 'cruz' ? 70 : 15}·i mín.) trabajan como un solo perfil; con más separación se aumenta la esbeltez.</p>` : `<p class="sv">${u.n} huecos iguales de ${fix(u.a, 0)} mm. Una presilla en cada cara, también en los dos extremos. Esbeltez de cada perfil entre presillas: ${fix(u.a / u.imin, 0)} (recomendable, hasta 50).</p>`;
  return H + (r && r.ud ? planoPresillas(r) : '');
}
/* Alzado de una parte de la barra con sus presillas */
function planoPresillas(r) {
  const u = r.ud, W = 280, H = 96, b = r.d.b, e = Math.min(56 / b, (W - 20) / (2.4 * u.a)), y0 = 18, h = b * e, n = Math.ceil((W - 20) / (u.a * e)), f = v => v.toFixed(1); if (u.tipo !== 'pres') return ''; const bp = u.bp * e, pts = r.d.pol.map(g => { const y = g.ext.map(q => q[0]); return [Math.min(...y), Math.max(...y)]; }), Y = y => y0 + h / 2 - y * e;
  let s = `<svg class="dg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Presillas de B${r.id}"><defs><clipPath id="cpr${r.id}"><rect x="10" y="0" width="${W - 20}" height="${H}"/></clipPath></defs><g clip-path="url(#cpr${r.id})">`; for (const [a, c] of pts) s += `<rect x="10" y="${f(Y(c))}" width="${W}" height="${f((c - a) * e)}" fill="#bfd0e0" stroke="#24476b" stroke-width=".8"/>`;
  for (let i = 0; i <= n; i++) s += `<rect x="${f(12 + i * u.a * e)}" y="${f(Y(u.h0 / 2 + 0.2 * b))}" width="${f(bp)}" height="${f((u.h0 + 0.4 * b) * e)}" fill="#b07d3c" stroke="#7a5424" stroke-width=".8"/>`;
  const c0 = 12 + bp / 2, c1 = c0 + u.a * e, y = y0 + h + 12; return s + `</g><path d="M${f(c0)} ${f(y)}H${f(c1)}M${f(c0)} ${f(y - 3)}v6M${f(c1)} ${f(y - 3)}v6" stroke="#607d8b"/><text x="${f((c0 + c1) / 2)}" y="${f(y + 12)}" text-anchor="middle">${fix(u.a, 0)} mm · presilla ${fix(u.bp, 0)} × ${fix(u.tp, 0)}</text></svg>`;
}

const _rangoTxt = k => RANGO_ACE[k] ? `de ${fmt(RANGO_ACE[k][0], 2)} a ${fmt(RANGO_ACE[k][1], 0)}` : 'válido';
const ORDEN_ACERO = ['Sección', 'Estabilidad', 'Presillas', 'Servicio'];
/* Análisis de una barra: con todas las combinaciones o con una */
function fichaAcero(z, v) {
  const T = v.de.get(z.pz), cs = cal.R.casos.filter(c => c.tipo === 'ELU' || c.tipo === 'ELS característica'), c = cs.find(q => q.clave === cal.aceComb), r = c ? comprobarPieza(v.C, cal.R, z, [c]) : T;
  let H = `<h3>Barra B${z.id} · ${esc(nombreSeccion(z.sec))}</h3><p>${esc(z.sec.grado)}, L = ${fix(T.L / 1000, 2)} m, N${z.i} a N${z.j}${T.pilar ? ', pilar' : ''}: ${estadoAcero(T)}, ${pctAcero(T.eta)} %</p>${campo('Analizar', `<select data-acomb>${opc([['', 'Todas: lo peor de cada comprobación'], ...cs.map(q => [q.clave, q.nombre])], c ? c.clave : '')}</select>`)}`, g = '';
  for (const q of [...r.comp].sort((a, b) => ORDEN_ACERO.indexOf(a.grupo) - ORDEN_ACERO.indexOf(b.grupo))) { if (q.grupo !== g) { H += `${g ? '</ul>' : ''}<p class="sv" style="margin:6px 0 0">${q.grupo}</p><ul class="comps">`; g = q.grupo; } H += `<li title="${esc(q.ref + ' · ' + q.comb)}">${q.eta <= 1.0001 ? '<span class="ok">✓</span>' : '<span class="err">✕</span>'} <b>${esc(q.nombre)}: ${pctAcero(q.eta)} %</b><br>${esc(q.val)}${q.x !== null ? `, a ${fix(q.x, 2)} m de N${z.i}` : ''} <span class="sv">[${esc(q.ref)}${c ? '' : `; comb. ${numComb(q.comb) || esc(q.comb)}`}]</span></li>`; }
  H += g ? '</ul>' : '<p class="sv">Sin esfuerzos que comprobar en esta combinación.</p>'; if (T.tirante) return H;
  const car = cartelasCalculo(M).get(z.pz), nc = T.cumple || T.pilar ? null : resUniones().lista.find(u => u.J.vigas.some(q => q.b.pz === z.pz) && vigasConCartela(M, cal.R, u, v).some(q => q.v.b.pz === z.pz));
  if (car) H += `<p class="sv">Con cartela: ${car.map(q => `en N${q.id}, de ${textoCartela(q.c)}`).join('; ')}. Se cambia en «Uniones», editando el nudo.</p>`; if (nc) H += huecoSug(nc.id);
  const e = r.comp.filter(q => q.dat && q.dat.o).sort((a, b) => b.eta - a.eta)[0], d = T.d, fila = (t, x) => `<dt>${t}</dt><dd>${x}</dd>`, k = x => x === Infinity ? '–' : _ekN(x), cm = (x, n) => fix(x / 10 ** n, 1);
  H += `<details${cal.aceVer ? ' open' : ''} data-det><summary>Valores del cálculo</summary><dl>${fila('Área', cm(d.A, 2) + ' cm²')}${fila('W elástico y / z', `${cm(d.Wely, 3)} / ${cm(d.Welz, 3)} cm³`)}${fila('W plástico y / z', `${cm(d.Wply, 3)} / ${cm(d.Wplz, 3)} cm³`)}${fila('Área a cortante z / y', `${cm(d.Avz, 2)} / ${cm(d.Avy, 2)} cm²`)}`;
  const tramo = (l, n) => l.map((t, i) => fila(`Pandeo ${n}${l.length > 1 ? ` (${i + 1})` : ''}`, `β = ${fix(t.b, 2)} × ${fix(t.L / 1000, 2)} m`) + (t.e1 !== undefined ? fila('η de sus nudos', `${fix(t.e1, 2)} y ${fix(t.e2, 2)}`) : '')).join(''); H += tramo(T.ty, 'eje y') + tramo(T.tz, 'eje z');
  if (e) { const q = e.dat; H += `</dl><p class="sv" style="margin:8px 0 0">Estabilidad, en lo más desfavorable${q.q ? ', para un perfil entre presillas' : ''} (comb. ${numComb(e.comb)})</p><dl>${fila('Clase', q.cl)}${fila('Ncr y / z', `${k(q.Ny)} / ${k(q.Nz)}`)}${q.NT === Infinity ? '' : fila('Ncr por torsión', k(q.NT))}${fila('Esbeltez λ y / z', `${fix(q.ly, 2)} / ${fix(q.lz, 2)}`)}${fila('χ y / z', `${fix(q.xy, 2)} / ${fix(q.xz, 2)}`)}${fila('C1', fix(q.o.C1, 2))}${q.Mcr === Infinity ? '' : fila('Mcr', _ekNm(q.Mcr))}${fila('χLT', fix(q.xlt, 2))}${fila('Cmy / Cmz / CmLT', `${fix(q.Cmy, 2)} / ${fix(q.Cmz, 2)} / ${fix(q.o.CmLT, 2)}`)}${fila('kyy / kyz', `${fix(q.kyy, 2)} / ${fix(q.kyz, 2)}`)}${fila('kzy / kzz', `${fix(q.kzy, 2)} / ${fix(q.kzz, 2)}`)}`;
    if (q.q) H += fila('I eficaz (μ)', `${cm(q.q.Ie, 4)} cm⁴ (${fix(q.q.mu, 2)})`) + fila('Rigidez a cortante Sv', k(q.q.Sv)) + fila('Ncr del conjunto', k(q.q.Ncr)) + fila('M con imperfección', _ekNm(q.q.MEd)) + fila('Axil de un perfil', k(q.q.Nch)) + fila('Cortante total', k(q.q.VEd)); }
  H += '</dl></details>'; if (!c) H += `<details><summary>Combinación a combinación</summary><table class="detalle"><tbody>${[...T.porComb].sort((a, b) => b[1].eta - a[1].eta).map(([n, q]) => `<tr><td title="${esc(n)}">${numComb(n) || esc(n)}</td><td>${esc(q.nombre)}</td><td class="n${q.eta > 1.0001 ? ' err' : ''}">${pctAcero(q.eta)} %</td></tr>`).join('')}</tbody></table></details>`;
  return H;
}

function tablaAcero() {
  const v = resAcero(); if (!v) return `<p class="vacio">${cal.viejo ? 'Los resultados ya no valen: vuelve a calcular.' : 'Todavía no hay resultados. Pulsa Calcular en la fase Cálculo.'}</p>`; if (!v.barras.length) return '<p class="vacio">No hay barras de acero.</p>';
  const gr = (r, g) => { const l = r.comp.filter(c => c.grupo === g); if (!l.length) return '<td class="n">–</td>'; const e = Math.max(...l.map(c => c.eta)); return `<td class="n${e > 1.0001 ? ' err' : ''}">${pctAcero(e)} %</td>`; }, pr = v.barras.some(b => b.comp.some(c => c.grupo === 'Presillas'));
  return `<table><thead><tr><th>Barra</th><th>Sección</th><th class="n">L (m)</th><th class="n">β y</th><th class="n">β z</th><th class="n">Sección</th><th class="n">Estabilidad</th>${pr ? '<th class="n">Presillas</th>' : ''}<th class="n">Servicio</th><th class="n">Máximo</th><th>Manda</th><th>Estado</th></tr></thead><tbody>${[...v.barras].sort((a, b) => b.eta - a.eta).map(r => `<tr data-b="${r.id}"${sel.barras.has(r.id) ? ' class="sel"' : ''}><td>B${r.id}</td><td>${esc(nombreSeccion(r.sec))}</td><td class="n">${fix(r.L / 1000, 2)}</td>${r.tirante ? '<td class="n">–</td><td class="n">–</td>' : [r.ty, r.tz].map(l => `<td class="n">${fix(Math.max(...l.map(t => t.b)), 2)}</td>`).join('')}${gr(r, 'Sección')}${gr(r, 'Estabilidad')}${pr ? gr(r, 'Presillas') : ''}${gr(r, 'Servicio')}<td class="n"><b>${pctAcero(r.eta)} %</b></td><td title="${esc(r.manda ? r.manda.val : '')}">${r.manda ? `${esc(r.manda.nombre)} (comb. ${numComb(r.manda.comb)})` : '–'}</td><td>${estadoAcero(r)}</td></tr>`).join('')}</tbody></table>`;
}

/* ---------- Dibujo ---------- */
const COL_ACERO = { mal: [0.85, 0.13, 0.11], justo: [0.93, 0.66, 0.15], bien: [0.32, 0.62, 0.38], no: [0.72, 0.74, 0.76] };
vis.colorDe = b => { if (!viendoAcero()) return null; const r = resAcero().de.get(b.pz); return !r ? COL_ACERO.no : !r.cumple ? COL_ACERO.mal : r.eta > 0.9 ? COL_ACERO.justo : COL_ACERO.bien; };
const _capaAcero = vis.capaCalculo;
vis.capaCalculo = function (g, lin, txt) {
  if (!viendoAcero()) return _capaAcero.call(this, g, lin, txt); const v = resAcero(), ve = M.piezas().filter(z => vis.veBarra(z.id)), pocas = ve.length <= 60;
  for (const z of ve) { const r = v.de.get(z.pz); if (!r || !(pocas || !r.cumple || sel.barras.has(z.id))) continue; const q = vis.proyectar(V.mul(V.add(M.pos(z.i), M.pos(z.j)), 0.5)); if (q) txt(`${pctAcero(r.eta)} %`, q[0], q[1] - 6, r.cumple ? '#1b5e20' : '#c62828', 'center'); }
  txt('Rojo: no cumple · ámbar: más del 90 % · verde: cumple', 120, 20, '#37474f');
};

/* ---------- Edición ---------- */
$('#pCal').addEventListener('click', e => {
  const b = e.target.closest('button'), s = e.target.closest('summary'); if (s && s.parentElement.hasAttribute('data-det')) cal.aceVer = !s.parentElement.open; if (!b) return;
  if (b.dataset.vcal) { cal.vista = b.dataset.vcal; tab = { ace: 'ace', uni: 'uni' }[cal.vista] || 'res'; refrescar(); }
  else if ('malas' in b.dataset) { sel.nudos.clear(); sel.barras = new Set(resAcero().barras.filter(r => !r.cumple).map(r => r.id)); refrescar(); }
});
$('#pCal').addEventListener('change', e => {
  const t = e.target, { ga, ba } = t.dataset, x = t.value.trim(), v = x ? num(x) : null; if ('acomb' in t.dataset) { cal.aceComb = t.value; return refrescar(); }
  if (ga === 'ant') return hacer(() => { M.ace = { ...M.ace, ant: x }; });
  if (ga) { const w = v === null ? 0 : v; if (validarAce({ ...M.ace, [ga]: w })[ga] !== w) { t.classList.add('mal'); return pista('El límite va de 50 a 2000. Vacío, no se comprueba.', true); } return hacer(() => { M.ace = { ...M.ace, [ga]: w }; }); }
  if (!ba || x === '*') return; const ps = piezasSel().filter(z => z.sec.mat === 'acero' && !esTirante(z.sec) && (!/^(un|p.)$/.test(ba) || z.sec.doble)), w = ba === 'un' || ba === 'ua' ? x : v;
  if (x && (validarBarraAce({ [ba]: w }) || {})[ba] === undefined) { t.classList.add('mal'); return pista(`Escribe un valor ${_rangoTxt(ba)}, o déjalo vacío.`, true); }
  hacer(() => ps.forEach(z => z.bs.forEach(b => { const o = { ...b.ac }; if (x) o[ba] = w; else delete o[ba]; const n = validarBarraAce(o); if (n) b.ac = n; else delete b.ac; })));
});
