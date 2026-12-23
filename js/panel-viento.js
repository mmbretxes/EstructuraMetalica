/* Asistente de viento CTE: datos, vista previa por plano y creación de las hipótesis */
'use strict';
let vto = null, vtoCota = '', vtoPhi = '0', vtoSus = true;
const dVto = $('#dViento');
function abrirViento() {
  if (!M.planos.length) { fc.nota = 'Para calcular el viento, crea antes los planos de las fachadas y cubiertas.'; refrescar(); return; }
  vto = validarViento(M.viento) || VIENTO_INICIAL(); vtoCota = vto.cota === null ? '' : fmt(vto.cota); vtoPhi = fmt(vto.phi); vtoSus = true; pintarViento(); dVto.showModal();
}
function leerViento() {
  if (vtoCota.trim()) { const c = num(vtoCota); if (Number.isNaN(c)) throw new Error('Cota del terreno: escribe un número en metros.'); vto.cota = c; } else vto.cota = null;
  const f = num(vtoPhi); if (!(f >= 0 && f <= 1)) throw new Error('Obstrucción bajo la marquesina: escribe un valor entre 0 y 1.'); vto.phi = f;
}
function pintarViento() {
  const c = (t, h) => `<label class="campo"><span>${t}</span>${h}</label>`, S = (k, l, v) => `<select data-v="${k}">${opc(l, v)}</select>`, D = datosViento(M, vto), hay = M.hip.filter(h => h.tipo === 'viento').length;
  $('#vtoDatos').innerHTML = c('Zona de viento', S('zona', [['simple', 'Cualquier zona, valor simplificado: 0,50 kN/m²'], ['A', 'Zona A: 0,42 kN/m²'], ['B', 'Zona B: 0,45 kN/m²'], ['C', 'Zona C: 0,52 kN/m²']], vto.zona)) +
    c('Entorno', S('asp', Object.entries(ASPEREZA).map(([k, a]) => [k, a.nombre]), vto.asp)) + c('Exposición', S('ceFijo', [['0', 'Según la altura de cada plano'], ['1', 'Constante, 2,0 (urbano, hasta 8 plantas)']], vto.ceFijo)) +
    c('Construcción', S('pisos', [['0', 'Nave o diáfana: por superficies (anejo D)'], ['1', 'Edificio de pisos: global (tabla 3.5)']], vto.pisos)) + c('Cota del terreno (m)', `<input data-v="cota" inputmode="decimal" value="${esc(vtoCota)}" placeholder="${fmt(D.cota)}, el nudo más bajo">`) +
    (D.pl.some(q => q.tipo === 'marquesina') ? c('Obstrucción (0 a 1)', `<input data-v="phi" inputmode="decimal" value="${esc(vtoPhi)}" title="Parte obstruida bajo la marquesina: 0 libre, 1 cerrada">`) : '') +
    `<div class="campo"><span>Direcciones</span><div class="dirs">${Object.entries(DIRS_VIENTO).map(([k, t]) => `<label><input type="checkbox" data-d="${k}"${vto.dirs.includes(k) ? ' checked' : ''}>${t}</label>`).join('')}</div></div>` +
    (hay ? `<label class="op"><input type="checkbox" data-v="sus"${vtoSus ? ' checked' : ''}>Sustituir ${hay === 1 ? 'la hipótesis' : `las ${hay} hipótesis`} de viento que ya hay</label>` : '');
  previoViento();
}
function previoViento() {
  const b = $('[data-vto=crear]'); let r; try { leerViento(); r = calcularViento(M, vto); } catch (e) { $('#vtoRes').innerHTML = `<p class="err" role="alert">${esc(e.message)}</p>`; b.disabled = true; return; }
  b.disabled = !r.casos.some(c => c.cargas.length); const q = (f, k) => fix(r.qb * f.ce * f[k]), celda = (p, d) => { const f = r.filas.find(x => x.q === p && x.dir === d); return f ? `<td class="n" title="ce ${fix(f.ce)}, cp ${fix(f.min)}${f.max - f.min > 0.005 ? ' o ' + fix(f.max) : ''}, ${esc(f.ref)}">${q(f, 'min')}${f.max - f.min > 0.005 ? ` o ${q(f, 'max')}` : ''}</td>` : '<td class="n">–</td>'; };
  $('#vtoRes').innerHTML = `<p class="sv">Edificio de ${fix(r.D.x[1] - r.D.x[0])} × ${fix(r.D.y[1] - r.D.y[0])} m y ${fix(r.D.h)} m de altura, según los nudos.</p>
    <div class="vtoTabla"><table><thead><tr><th>Plano</th><th>Se trata como</th>${vto.dirs.map(d => `<th class="n">${DIRS_VIENTO[d]}</th>`).join('')}</tr></thead><tbody>${r.D.pl.map(p => `<tr><td>${esc(p.p.nombre)}</td><td><select data-tp="${p.p.id}" aria-label="Tipo de ${esc(p.p.nombre)}">${opc([['', `${TIPOS_VIENTO[p.auto]} (detectado)`], ...Object.entries(TIPOS_VIENTO)], vto.tipos[p.p.id] || '')}</select></td>${vto.dirs.map(d => celda(p, d)).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="sv">En kN/m². Positivo: presión contra el plano; negativo: succión. Donde hay dos valores, la norma obliga a considerar los dos casos. Pasa el ratón por un valor para ver sus coeficientes.</p>${r.avisos.map(a => `<p class="err">${esc(a)}</p>`).join('')}
    <p><b>${r.casos.filter(c => c.cargas.length).length === 1 ? 'Se creará' : 'Se crearán'} ${cuenta(r.casos.filter(c => c.cargas.length).length, 'hipótesis', 'hipótesis')}:</b> ${r.casos.filter(c => c.cargas.length).map(c => c.nombre).join('; ')}.</p>
    <p class="sv">No incluye la presión interior: si el edificio tiene grandes huecos, hay que añadirla (art. 3.3.5).</p>`;
}
dVto.addEventListener('input', e => {
  const i = e.target, k = i.dataset.v; if (i.dataset.d) vto.dirs = Object.keys(DIRS_VIENTO).filter(d => $(`[data-d="${d}"]`).checked);
  else if (i.dataset.tp) { const p = i.dataset.tp; if (i.value) vto.tipos[p] = i.value; else delete vto.tipos[p]; pintarViento(); $(`[data-tp="${p}"]`).focus(); return; }
  else if (k === 'sus') { vtoSus = i.checked; return; } else if (k === 'cota') vtoCota = i.value; else if (k === 'phi') vtoPhi = i.value; else if (k === 'ceFijo' || k === 'pisos') vto[k] = +i.value; else if (k) vto[k] = i.value; else return;
  previoViento();
});
dVto.addEventListener('click', e => {
  const a = e.target.dataset.vto; if (a === 'cerrar') return dVto.close(); if (a !== 'crear') return;
  const ids = hacer(() => aplicarViento(M, vto, vtoSus)); if (!ids) return; dVto.close(); fc.ver = 'hip'; fc.hip = ids[0]; fc.edit = 0; preparar('viento'); fc.nota = `Viento calculado: ${cuenta(ids.length, 'hipótesis creada', 'hipótesis creadas')}. Puedes modificar cualquier valor.`; refrescar();
});
