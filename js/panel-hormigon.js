/* Panel del hormigón: características de la sección y lista de los hormigones de la obra. Se carga antes que app.js, que usa estas funciones al arrancar */
'use strict';
let horAbierto = false;
const TM_ARIDO = [8, 10, 12, 16, 20, 25, 31.5, 40];
/* Campos de la sección de hormigón, con data-h; los de medidas y la clase llevan data-s, como en los demás materiales */
function camposHor(s) {
  const h = horDe(s), l = (t, k, o) => campo(t, `<select data-h="${k}">${opc(o, h[k])}</select>`), x = (t, k, v, p) => campo(t, `<input data-h="${k}" inputmode="decimal" value="${v}"${p ? ` placeholder="${p}"` : ''}>`), nom = q => Object.entries(q).map(([k, [t]]) => [k, `${k}: ${t}`]);
  return `<details id="horDet"${horAbierto ? ' open' : ''}><summary>Características del hormigón</summary>` +
    l('Ambiente', 'amb', nom(AMBIENTES)) + l('Otro ataque', 'at', [['', 'Ninguno'], ...nom(ATAQUES)]) + l('Consistencia', 'c', Object.entries(CONSISTENCIAS)) + l('Árido máximo', 'tm', (TM_ARIDO.includes(h.tm) ? TM_ARIDO : [...TM_ARIDO, h.tm].sort((a, b) => a - b)).map(v => [v, fmt(v) + ' mm'])) + l('Tipo de árido', 'ar', Object.entries(ARIDOS).map(([k, [t]]) => [k, t])) +
    x('Módulo E (N/mm²)', 'E', h.E || '', 'Según clase') + x('Densidad (kg/m³)', 'den', fmt(h.den)) + l('Acero de armar', 'ac', Object.keys(ACEROS_ARMAR)) + x('Recubrim. (mm)', 'rec', h.rec || '', 'Según ambiente') + '</details>';
}
/* Un campo de características ha cambiado */
function cambioHor(i) {
  const k = i.dataset.h, s = secs[mat], h = { ...horDe(s) }; errSec = '';
  if (i.tagName === 'SELECT') { h[k] = k === 'tm' ? Number(i.value) : i.value; s.hor = validarHor(h); panelSeccion(); const n = $(`#camposSec [data-h="${k}"]`); if (n) n.focus(); return aplicarSeccion(); }
  for (const e of $$('#camposSec input[data-h]')) {
    const q = e.dataset.h, auto = q !== 'den' && !e.value.trim(), v = auto ? 0 : num(e.value), [a, b] = HOR_LIM[q], bien = auto || (v >= a && v <= b); e.classList.toggle('mal', !bien);
    if (bien) h[q] = v; else errSec = `${{ E: 'El módulo de elasticidad', den: 'La densidad', rec: 'El recubrimiento' }[q]} tiene que estar entre ${fmt(a)} y ${fmt(b)}.`;
  }
  if (!errSec) s.hor = validarHor(h); resumenSeccion();
}
/* Debajo del dibujo de la sección: designación, recubrimiento y lo que no cumple */
function notaHor(s) {
  const h = horDe(s), f = fckDe(s), m = recMinHor(f, h), a = avisosHor(f, h);
  return `<p><b>${esc(designacionHor(f, h))}</b></p><p class="sv">Recubrimiento nominal ${fmt(recNomHor(f, h))} mm${h.rec ? `; el mínimo del ambiente es ${m.r} mm` : `: ${m.r} de mínimo y 10 de margen de obra`}, para 50 años${m.cem ? ` y con cemento ${m.cem}` : ''}.</p>${a.map(t => `<p class="err">${esc(t)}</p>`).join('')}`;
}
/* Hormigones de la obra, en el panel de la estructura */
function listaHor() {
  const l = hormigonesObra(M); if (!l.length) return '';
  return `<h2>Hormigón</h2>${l.map((q, i) => `<div class="parte"><span>${esc(designacionHor(q.fck, q.h))}<br><span class="sv">${q.bs.length} ${q.bs.length === 1 ? 'elemento' : 'elementos'}, ${fix(q.vol, 2)} m³</span></span><button data-hor="${i}">Seleccionar</button></div>`).join('')}${l.length > 1 ? '<p class="sv">Para cambiar uno, selecciónalo y elige el nuevo en el panel de la sección.</p>' : ''}`;
}
/* Acero que nace en hormigón, en el panel del nudo: qué barra y de dónde sale, con el acceso a su placa */
function textoNace(id) {
  const q = naceEnHormigon(M, id); if (!q) return ''; const l = [...new Set(q.met.map(b => M.nombreBarra(b.id)))], b = M.barra(q.b), hay = geoHor(id);
  return `<p class="sv">${l.length > 1 ? 'Las barras' : 'La barra'} ${yLista(l)} ${l.length > 1 ? 'nacen' : 'nace'} ${LUGAR_HOR[q.t]} ${M.nombreBarra(b.id)}, de hormigón.</p>${hay ? `<button type="button" class="ancho" data-phedit>${hay.length > 1 ? 'Editar las placas de anclaje…' : 'Editar la placa de anclaje…'}</button>` : ''}`;
}
addEventListener('DOMContentLoaded', () => {
  $('#pSel').addEventListener('click', e => { const i = e.target.dataset.hor; if (i === undefined) return; const q = hormigonesObra(M)[i]; sel.nudos.clear(); sel.barras = new Set(q.bs.map(z => z.id)); refrescar(); });
  $('#soloHor').onclick = () => { const { grado, hor } = activa(), z = new Set(piezasSel().filter(q => q.sec.mat === 'hormigon').map(q => q.pz)); hacer(() => M.barras.forEach(b => { if (z.has(b.pz)) b.sec = { ...b.sec, grado, hor: clon(hor || HOR_DEF()) }; })); };
  $('#camposSec').addEventListener('toggle', e => { if (e.target.id === 'horDet') horAbierto = e.target.open; }, true);
});
/* Con elementos de medidas distintas seleccionados, se les cambia solo el hormigón */
function botonSoloHor() { const b = $('#soloHor'), l = mat === 'hormigon' && !edSec ? piezasSel().filter(z => z.sec.mat === 'hormigon') : [], s = secs.hormigon; b.hidden = !l.length || !!errSec; if (l.length) b.textContent = `Cambiar solo el hormigón, a ${designacionHor(fckDe(s), horDe(s))}`; }
