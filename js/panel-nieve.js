/* Asistente de nieve CTE: datos, vista previa por plano y creación de las hipótesis */
'use strict';
let nva = null, nvaT = null, nvaSus = true;
const dNva = $('#dNieve');
function abrirNieve() {
  if (!M.planos.length) { fc.nota = 'Para calcular la nieve, crea antes los planos de las cubiertas.'; refrescar(); return; }
  nva = validarNieve(M.nieve) || NIEVE_INICIAL(); nvaT = { alt: M.nieve ? fmt(nva.alt) : '', sk: nva.sk === null ? '' : fmt(nva.sk), propio: nva.sk !== null }; nvaSus = true; pintarNieve(); dNva.showModal();
}
function pintarNieve() {
  const c = (t, h) => `<label class="campo"><span>${t}</span>${h}</label>`, S = (k, l, v) => `<select data-n="${k}">${opc(l, v)}</select>`, I = k => `<input data-n="${k}" inputmode="decimal" value="${esc(nvaT[k])}">`, hay = M.hip.filter(h => TIPOS_HIP[h.tipo].fam === 'nieve').length;
  $('#nvaDatos').innerHTML = c('Nieve en el terreno', S('propio', [['', 'Según zona y altitud (tabla E.2)'], ['1', 'Valor propio']], nvaT.propio ? '1' : '')) +
    (nvaT.propio ? c('s<sub>k</sub> (kN/m²)', I('sk')) : c('Zona de clima invernal', S('zona', [1, 2, 3, 4, 5, 6, 7].map(z => [z, `Zona ${z}`]), nva.zona))) + c('Altitud (m)', I('alt')) +
    (nvaT.propio ? '' : '<p class="sv">La zona está en el mapa de la figura E.2 del DB SE-AE.</p>') + c('Emplazamiento', S('expo', Object.entries(EXPOS_NIEVE).map(([k, v]) => [k, v[0]]), nva.expo)) +
    `<label class="op"><input type="checkbox" data-n="asim"${nva.asim ? ' checked' : ''}>Añadir los casos de nieve asimétrica en cubiertas con faldones opuestos</label>` +
    (hay ? `<label class="op"><input type="checkbox" data-n="sus"${nvaSus ? ' checked' : ''}>Sustituir ${hay === 1 ? 'la hipótesis' : `las ${hay} hipótesis`} de nieve que ya hay</label>` : '');
  previoNieve();
}
function previoNieve() {
  const b = $('[data-nva=crear]'); let r;
  try {
    if (!nvaT.alt.trim()) throw new Error('Escribe la altitud de la obra sobre el nivel del mar.'); nva.alt = num(nvaT.alt); if (!(nva.alt >= 0)) throw new Error('Altitud: escribe un número de metros igual o mayor que cero.');
    nva.sk = nvaT.propio ? num(nvaT.sk) : null; r = calcularNieve(M, nva);
  } catch (e) { $('#nvaRes').innerHTML = `<p class="err" role="alert">${esc(e.message)}</p>`; b.disabled = true; return; }
  b.disabled = false; const casos = r.casos;
  $('#nvaRes').innerHTML = `<p>Nieve en terreno horizontal: <b>s<sub>k</sub> = ${fix(r.sk)} kN/m²</b></p><div class="vtoTabla"><table><thead><tr><th>Plano</th><th>Nieve</th><th class="n">Pendiente</th><th class="n">µ</th><th class="n">Carga (kN/m²)</th></tr></thead><tbody>${r.D.pl.map(q => { const c = casos[0] && casos[0].cargas.find(x => x.plano === q.p.id); return `<tr><td>${esc(q.p.nombre)}</td><td><select data-tn="${q.p.id}" aria-label="Nieve en ${esc(q.p.nombre)}">${opc([['', `${TIPOS_NIEVE[q.autoN]} (detectado)`], ...Object.entries(TIPOS_NIEVE)], nva.tipos[q.p.id] || '')}</select></td><td class="n">${fix(q.inc, 1)}°</td><td class="n">${q.tipoN === 'no' ? '–' : fix(q.mu)}</td><td class="n">${c ? fix(c.q) : '–'}</td></tr>`; }).join('')}</tbody></table></div>
    <p class="sv">Por m² de proyección horizontal, en vertical hacia abajo.</p>${r.avisos.map(a => `<p class="err">${esc(a)}</p>`).join('')}<p><b>${casos.length === 1 ? 'Se creará' : 'Se crearán'} ${cuenta(casos.length, 'hipótesis', 'hipótesis')}:</b> ${casos.map(c => esc(c.nombre)).join('; ')}.</p>`;
  if (!casos.length) b.disabled = true;
}
dNva.addEventListener('input', e => {
  const i = e.target, k = i.dataset.n; if (i.dataset.tn) { const p = i.dataset.tn; if (i.value) nva.tipos[p] = i.value; else delete nva.tipos[p]; previoNieve(); $(`[data-tn="${p}"]`).focus(); return; }
  if (k === 'propio') { nvaT.propio = !!i.value; pintarNieve(); $('[data-n=propio]').focus(); return; } if (k === 'sus') { nvaSus = i.checked; return; }
  if (k === 'alt' || k === 'sk') nvaT[k] = i.value; else if (k === 'asim') nva.asim = i.checked ? 1 : 0; else if (k) nva[k] = i.value; else return; previoNieve();
});
dNva.addEventListener('click', e => {
  const a = e.target.dataset.nva; if (a === 'cerrar') return dNva.close(); if (a !== 'crear') return; const ids = hacer(() => aplicarNieve(M, nva, nvaSus)); if (!ids) return;
  dNva.close(); fc.ver = 'hip'; fc.hip = ids[0]; fc.edit = 0; preparar('nieve'); fc.nota = `Nieve calculada: ${cuenta(ids.length, 'hipótesis creada', 'hipótesis creadas')}. Puedes modificar cualquier valor.`; refrescar();
});
