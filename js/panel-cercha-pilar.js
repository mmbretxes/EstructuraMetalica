/* Apoyo de una cercha en un pilar: sus datos en el editor del nudo de cercha, sus dibujos y sus piezas en la estructura completa */
'use strict';
const TIPOS_CER_G = { sol: 'Soldadas', tor: 'Atornilladas' }, SITIO_CER = { pilar: 'Al costado del pilar', viga: 'Sobre la cabeza del pilar' };
const conApoyo = r => !!(r.lados || r.K);

/* ---------- Dibujos ---------- */
/* El pilar de lado, bajo su chapa de cabeza, en los ejes del alzado */
function pilarBajoCercha(r) {
  const { J, K } = r, C = J.cab, l = Math.max(1.1 * C.hx, 170), y1 = K.y3, y0 = K.y3 - l, q = p => aPlano(J, p), en = (x, y) => q([C.dc[0] / C.dc[1] * y + x, y]), a = C.hx / 2, tf = C.k === 'I' && !C.gir ? C.q.tf * C.es : 0;
  return { pol: [en(-a, y0), en(a, y0), en(a, y1), en(-a, y1)], lin: tf ? [-1, 1].map(g => [en(g * (a - tf), y0), en(g * (a - tf), y1)]) : [], txt: en(0, y0 + l * (K.rg ? 0.2 : 0.4)) };
}
/* Sección por el apoyo. Sobre la cabeza del pilar, vista a lo largo del cordón; al costado, vista desde arriba */
function corteApoyo(r, W, H) {
  const { J, D, K } = r, car = D.ti === 'car', cab = !!K, eje = cab ? [V.mul(J.yc, -1), J.s] : [J.s, J.yc], pr = p => { const d = V.sub(p, J.O); return [V.dot(d, eje[0]) * 1000, V.dot(d, eje[1]) * 1000]; }, c = J.cor[0], sec = (v, des) => geometriaSeccion(v.b.sec, 4).map(g => { const f = ([y, z]) => { const p = V.add(V.add(V.mul(v.e.y, y), V.mul(v.e.z, z)), V.mul(J.yc, des)); return [V.dot(p, eje[0]), V.dot(p, eje[1])]; }; return { ext: g.ext.map(f), hueco: g.hueco && g.hueco.map(f) }; });
  const AP = solidosApoyo(r).filter(s => !s.tapa).map(s => ({ ...s, P: envolvente([...s.B, ...s.B.map(p => V.add(p, s.h))].map(pr)) })), caj = [], lin = [], cor = sec(c, car && !J.lat ? D.G.des[D.G.des.length - 1] : 0), sold = [], tri = (a, b, d) => sold.push([a, b, d]); let texto;
  if (cab) {
    const C = J.cab, h = C.hy / 2, b = K.y3 - Math.max(0.9 * C.hy, 130), t = C.k === 'I' && C.gir ? C.q.tf : 0; caj.push({ P: [[-h, b], [h, b], [h, K.y3], [-h, K.y3]], c: '#b9cde0' }); if (t) for (const g of [-1, 1]) lin.push([[g * (h - t), b], [g * (h - t), K.y3]]); if (C.k === 'I' && !C.gir) for (const g of [-1, 1]) lin.push([[g * C.q.tw / 2, b], [g * C.q.tw / 2, K.y3], 1]);
    if (car) { const G = D.G, y = G.pol.map(p => p[1]); caj.push({ P: [[-G.yg - D.tp / 2, Math.min(...y)], [-G.yg + D.tp / 2, Math.min(...y)], [-G.yg + D.tp / 2, Math.max(...y)], [-G.yg - D.tp / 2, Math.max(...y)]], c: colUnion(r, 'cart', '#e0b878'), s: '#7a5424' }); }
    const w1 = pieSold(K.a1), w2 = pieSold(K.a2); for (const [z, g] of [[-K.b0, 1], [-K.b1, -1]]) tri([z, K.y1], [z + g * w1, K.y1], [z, K.y1 + w1]); for (const g of [-1, 1]) tri([g * h, K.y3], [g * (h + w2), K.y3], [g * h, K.y3 - w2]); texto = `Sección por el apoyo: ${esc(nombreCorto(c.b.sec))} sobre ${esc(nombreCorto(C.b.sec))}`;
  } else {
    const Z = piezasCel(r); partesCel(r).forEach((q, k) => { const f = q.J.cara, G = q.D.G, y = Math.max(...G.pol.map(p => p[1] * f)), t = q.D.tp / 2, e = q.J.ec, w = pieSold(q.D.acc); caj.push({ P: [[f * e, -t], [f * y, -t], [f * y, t], [f * e, t]], c: colUnion(q, 'cart', '#e0b878'), s: '#7a5424' }); for (const g of [-1, 1]) tri([f * e, g * t], [f * (e + w), g * t], [f * e, g * (t + w)]);
      const z = Z.br.filter(z => z.parte === k).sort((a, b) => b.v.sin - a.v.sin)[0], a = z.ini(0) * z.v.sin, b = Math.max(a + 40, Math.min(z.s * z.v.sin + 60, 2.2 * y)); for (const { ext } of sec(z.v, z.des)) { const T = geometriaSeccion(z.v.b.sec, 4) && ext.map(p => p[1]); caj.push({ P: [[f * a, Math.min(...T)], [f * b, Math.min(...T)], [f * b, Math.max(...T)], [f * a, Math.max(...T)]], c: colUnion(q, z.zonas, '#d5e1ec') }); } }); texto = `Desde arriba: ${esc(nombreCorto(c.b.sec))}${partesCel(r).some(q => q.D.te) ? ', chapa y cartela' : ' y cartela'}`;
  }
  const T = [...caj.flatMap(x => x.P), ...cor.flatMap(g => g.ext), ...AP.flatMap(s => s.P)], xs = T.map(p => p[0]), ys = T.map(p => p[1]), L = lienzoUnion(J, W, H - 24, Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), 14, 10); let s = _svgUnion(J, W, H, cab ? 'Sección por el apoyo de la cercha' : 'Apoyo de la cercha visto desde arriba');
  const cordon = () => cor.map(g => L.pol(g.ext, colUnion(peorParte(r, 'cord'), 'cord', '#8fabc6')) + (g.hueco ? L.pol(g.hueco, '#fff') : '')).join(''); s += caj.map(x => L.pol(x.P, x.c, x.s)).join('') + lin.map(([a, b, t]) => L.lin([a, b], '#5d7d9b', 0.7, t ? TRAZOS : '')).join('') + cordon() + AP.map(x => L.pol(x.P, x.tipo === 'tornillo' ? TORN_2D : colUnion(peorParte(r, x.zonas[0]), x.zonas, '#c98f45'), x.tipo === 'tornillo' ? '#263238' : '#7a5424', 0.8)).join('') + sold.map(t => L.pol(t, NEGRO_SOLD, NEGRO_SOLD, 0.5)).join('');
  return s + `<text x="${W / 2}" y="${H - 6}" text-anchor="middle" font-size="12">${texto}</text></svg>`;
}

/* ---------- Editor ---------- */
function bloqueApoyo(r, us, lista, caja) {
  const { J, K } = r, C = J.cab; if (!J.lat && !C && !J.porCol) return ''; const gen = validarUni(M.uni), de = k => comun(us, u => u[k] ?? '') ?? '', un = comun(une.ids, i => M.nudo(i).un || ''), sigue = J.lat && !J.fin, auto = J.lat ? 'al costado' : C ? 'sobre la cabeza' : 'el encuentro del nudo'; let H = `<h3>Apoyo en el pilar${J.lat ? ` ${J.nom}` : C ? ` ${C.nom}` : ''}</h3>`;
  if (!sigue) H += campo('Cómo llega', `<select data-cepos data-k="cepos">${un === null || !['', 'pilar', 'viga'].includes(un) ? '<option value="*" selected>Fijado en el encuentro</option>' : ''}${opc([['', un ? 'Automático' : `Automático: ${auto}`], ...Object.entries(SITIO_CER)], un)}</select>`); if (!J.lat && !C) return H;
  const tor = K ? K.tor : r.lados.some(q => q.D.te), Ds = tor && !K ? r.lados.filter(q => q.D.te).map(q => q.D.te) : [], P = Ds[0]; H += lista('cx', 'Unión', [['', `General: ${TIPOS_CER[gen.cer].toLowerCase()}`], ...Object.entries(TIPOS_CER)], de('cx')); if (J.lat && J.porTor) return H + (uneCer(us[0], gen) === 'tor' ? `<p class="sv">Va soldada, porque ${esc(J.porTor)}.</p>` : '');
  const tornillos = d => lista('d', 'Tornillos', [['', `Automático: M${d}`], ...Object.keys(TOR_VIG).map(k => [k, 'M' + k])], de('d')) + lista('cl', 'Clase', [['', 'Automática: 8.8'], ...Object.keys(CLASE_VIG).map(k => [k, k])], de('cl'));
  if (P) return H + tornillos(P.d) + `<div class="tres">${caja('pt', 'Chapa (mm)', rangoTxt(Ds.map(q => q.tp), 0))}${caja('by', 'Ancho chapa', rangoTxt(Ds.map(q => q.b), 0))}${caja('nf', 'Filas', rangoTxt(Ds.map(q => q.n), 0))}</div><div class="tres">${caja('wy', 'Entre columnas', rangoTxt(Ds.map(q => q.W), 0))}</div><p class="sv">Cada fila lleva dos tornillos, uno a cada lado de la cartela.</p>`; if (!K) return H;
  if (K.tor) H += tornillos(K.d) + `<div class="tres">${caja('wx', 'Separación a lo largo', K.wx)}${caja('wy', 'Separación a lo ancho', K.wy)}${caja('ps', 'Chapa cercha', K.ts)}</div>`;
  H += `<div class="tres">${caja('pt', K.tor ? 'Chapa pilar' : 'Chapa (mm)', K.tc)}${caja('bx', 'Largo chapa', K.bx)}${caja('by', 'Ancho chapa', K.by)}</div><div class="tres">${caja('a1', 'Garganta cercha', K.a1)}${caja('a2', 'Garganta pilar', K.a2)}</div>`; const de2 = [C.k === 'I' ? ['rg', 'tr', 'Rigidizadores del pilar', 'Sí, bajo el cordón', K.rg, K.tr] : 0, C.M.pan === 'alma' ? ['rc', 'tk', 'Rigidizadores del cordón', 'Sí, encima del pilar', K.rc, K.tk] : 0].filter(Boolean);
  for (const [k, , t, si, hay] of de2) H += lista(k, t, [['', `Automático: ${hay ? 'sí' : 'no'}`], [1, si], [0, 'No']], de(k)); if (de2.some(q => q[4])) H += `<div class="tres">${de2.map(([, g, , , hay, v]) => caja(g, g === 'tr' ? 'Grosor en pilar' : 'Grosor en cordón', hay ? v : 0, !hay)).join('')}</div>`; return H;
}
$('#dUnion').addEventListener('change', e => { if (!('cepos' in e.target.dataset) || e.target.value === '*') return; const v = e.target.value, ids = [...une.ids]; une.error = ''; recalculando(() => ponerUnion(ids.map(i => M.nudo(i)), v)); });

/* ---------- En la estructura completa ---------- */
/* Nudos con apoyo, comprobados si hay resultados; si no, solo sus medidas */
function apoyosM() {
  if (valido()) return resCelosia().lista.filter(conApoyo); const k = 'apoyos'; if (M._memo && M._memo.has(k)) return M._memo.get(k); const gen = validarUni(M.uni), L = nudosCelosia(M).lista.filter(J => J.lat || J.cab).map(J => ({ id: J.id, ...dimensionarCelosia(J, [], M.nudo(J.id).cel, gen), sin: true })); if (M._memo) M._memo.set(k, L); return L;
}
const apoyosVisor = () => { const ve = viendoUniones() && valido(); return apoyosM().filter(r => [...r.J.br, ...r.J.cor].some(v => vis.veBarra(v.b.id))).flatMap(r => [...solidosApoyo(r).map(s => ({ B: s.B, h: s.h, col: s.tipo === 'tornillo' ? COL_VIG.tornillo : ve ? colorZona3D(peorParte(r, s.zonas[0]), s.zonas, CHAPA_3D) : CHAPA_3D })), ...(ve || r.lados || (r.K.sil && r.K.sil.car) ? partesCel(r).flatMap(q => solidosCelosia(q).map(s => ({ ...s, col: ve ? colorZona3D(q, ['cart'], CHAPA_3D) : CHAPA_3D }))) : [])]); };
{ const antes = vis.entallas; vis.entallas = () => new Map([...antes(), ...apoyosM().flatMap(extremosApoyo)]); }
