/* Cruces de San Andrés con tirantes: se eligen dos barras opuestas, el marco o sus cuatro esquinas */
'use strict';
let cru = null, ultTirante = { mat: 'acero', grado: 'S275', tipo: 'RED', d: 16 };
function empezarCruz() {
  if (M.nudos.length < 4) return pista('Para poner una cruz hacen falta al menos cuatro nudos.', true);
  finEdicion(); const n = new Set(sel.nudos), b = new Set(sel.barras), antes = { mat, sec: clon(secs.acero) };
  usar('cruz'); cru = { n, b, antes, hechas: 0 };
  if (!(mat === 'acero' && esTirante(secs.acero))) { mat = 'acero'; secs.acero = clon(ultTirante); errSec = ''; panelSeccion(); }
  if (n.size || b.size) completarCruz();
}
/* Al dejar la herramienta se recupera la sección que había en el panel */
function dejarCruz() { if (!cru) return; if (esTirante(secs.acero) && !errSec) ultTirante = clon(secs.acero); mat = cru.antes.mat; secs.acero = cru.antes.sec; errSec = ''; cru = null; panelSeccion(); }
function panelCruz() {
  sel.nudos = new Set([...cru.n].filter(i => M.nudo(i))); sel.barras = new Set([...cru.b].filter(i => M.barra(i))); completar();
  $('#pSel').innerHTML = `<h2>Cruz de San Andrés</h2><p>Pincha dos barras opuestas del recuadro (por ejemplo, dos pilares) o sus cuatro esquinas. La cruz se crea al completarlo y puedes seguir con el siguiente.</p>
    <p class="sv">Los tirantes llevan la sección del panel de abajo. Trabajan solo a tracción y no se unen en el cruce.</p>
    <p role="status">${cru.hechas ? `${cuenta(cru.hechas, 'cruz creada', 'cruces creadas')}.` : ''}</p><button type="button" data-cruz="fin">Terminar</button>`;
  vis.refrescar();
}
/* Si lo elegido define cuatro esquinas, crea la cruz */
function completarCruz() {
  const ids = new Set([...cru.n].filter(i => M.nudo(i))); [...cru.b].forEach(i => { const p = M.barra(i) && M.pieza(i); if (p) { ids.add(p.i); ids.add(p.j); } });
  const r = M.esquinas([...ids]), fin = () => { cru.n.clear(); cru.b.clear(); };
  if (r.error) { fin(); pista(r.error, true); }
  else if (r.esquinas) {
    const s = errSec ? null : secs[mat];
    if (!s || !esTirante(s)) pista('Elige en el panel una sección de tirante: redondo o chapa.', true);
    else { const x = hacer(() => M.crearCruz(r.esquinas, s)); if (x && x.length) cru.hechas++; else if (x) pista('Ese recuadro ya tiene su cruz.', true); }
    fin();
  }
  refrescar();
}
function pincharCruz(x, y) {
  const n = vis.nudoElegido(x, y), b = !n && vis.barraBajo(x, y, true, q => !esTirante(q.sec)); if (!n && !b) return pista('Ahí no hay ningún nudo ni barra.', true);
  $('#pista').classList.remove('err'); const c = n ? cru.n : cru.b, id = n ? n.id : M.pieza(b.id).id; if (!c.delete(id)) c.add(id); completarCruz();
}
function apuntarCruz(x, y) {
  const n = vis.nudoElegido(x, y), b = !n && vis.barraBajo(x, y, true, q => !esTirante(q.sec));
  vis.previo = n ? { tipo: 'nudo', p: M.pos(n.id) } : null; vis.resalte = b ? b.id : null; $('#cursor').textContent = n ? 'N' + n.id : b ? M.nombreBarra(b.id) : ''; vis.pedir();
}
$('#bCruz').onclick = empezarCruz;
$('#pSel').addEventListener('click', e => { if (e.target.dataset.cruz) usar('sel'); });
