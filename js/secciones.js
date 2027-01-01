/* Biblioteca de materiales, perfiles y cálculo geométrico de secciones.
   Unidades internas: mm. Ejes locales de la sección: y horizontal, z vertical. */
'use strict';

const MATERIALES = {
  acero:    { nombre: 'Acero',    color: [0.36, 0.52, 0.70], densidad: () => 7850,
              grados: { S235: 210000, S275: 210000, S355: 210000, S450: 210000 }, defecto: 'S275' },
  // Ecm = 22000·(fcm/10)^0,3 con fcm = fck + 8 (Código Estructural / EC-2); el árido y lo demás de cada hormigón, en hormigon.js
  hormigon: { nombre: 'Hormigón', color: [0.66, 0.67, 0.65], densidad: () => 2500,
              grados: Object.fromEntries([25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90].map(f => ['HA-' + f, Math.round(22000 * Math.pow((f + 8) / 10, 0.3))])), defecto: 'HA-25' },
  // E0,mean según EN 338 (aserrada) y EN 14080 (laminada encolada)
  madera:   { nombre: 'Madera',   color: [0.80, 0.60, 0.36],
              densidad: g => ({ C16: 370, C18: 380, C24: 420, C30: 460, D30: 640, GL24h: 420, GL28h: 460, GL30h: 480, GL32h: 490 })[g],
              grados: { C16: 8000, C18: 9000, C24: 11000, C30: 12000, D30: 11000, GL24h: 11500, GL28h: 12600, GL30h: 13600, GL32h: 14200 }, defecto: 'GL24h' },
  aluminio: { nombre: 'Aluminio', color: [0.60, 0.74, 0.76], densidad: () => 2700,
              grados: { '6060-T66': 70000, '6063-T6': 70000, '6005A-T6': 70000, '6061-T6': 70000, '6082-T6': 70000 }, defecto: '6063-T6' },
};

/* Dimensiones nominales en mm */
const PERFILES = { IPE: {}, IPN: {}, HEA: {}, HEB: {}, HEM: {}, UPE: {}, UPN: {}, L: {}, T: {}, SHS: {}, RHS: {}, CHS: {}, C: {}, Z: {} };
/* Familias: en I o en H, en U, tubos (EN 10219, conformados en frío) y conformados de chapa fina con labios (EN 1993-1-3) */
const FAM_I = ['IPE', 'IPN', 'HEA', 'HEB', 'HEM'], FAM_U = ['UPE', 'UPN'], FAM_TUBO = ['SHS', 'RHS', 'CHS'], FAM_CONF = ['C', 'Z'];
const SERIES_ACERO = [['IPE', 'IPE'], ['IPN', 'IPN'], ['HEA', 'HEA'], ['HEB', 'HEB'], ['HEM', 'HEM'], ['UPE', 'UPE'], ['UPN', 'UPN'], ['L', 'L (angular)'], ['T', 'T'], ['SHS', 'Tubo cuadrado'], ['RHS', 'Tubo rectangular'], ['CHS', 'Tubo redondo'], ['C', 'Conformado C'], ['Z', 'Conformado Z']];
// h, b, tw, tf, r
const _IPE = `80 46 3.8 5.2 5|100 55 4.1 5.7 7|120 64 4.4 6.3 7|140 73 4.7 6.9 7|160 82 5 7.4 9|180 91 5.3 8 9|200 100 5.6 8.5 12|220 110 5.9 9.2 12|240 120 6.2 9.8 15|270 135 6.6 10.2 15|300 150 7.1 10.7 15|330 160 7.5 11.5 18|360 170 8 12.7 18|400 180 8.6 13.5 21|450 190 9.4 14.6 21|500 200 10.2 16 21|550 210 11.1 17.2 24|600 220 12 19 24`;
const _HEB = `100 100 6 10 12|120 120 6.5 11 12|140 140 7 12 12|160 160 8 13 15|180 180 8.5 14 15|200 200 9 15 18|220 220 9.5 16 18|240 240 10 17 21|260 260 10 17.5 24|280 280 10.5 18 24|300 300 11 19 27|320 300 11.5 20.5 27|340 300 12 21.5 27|360 300 12.5 22.5 27|400 300 13.5 24 27|450 300 14 26 27|500 300 14.5 28 27|550 300 15 29 27|600 300 15.5 30 27`;
const _HEA = `100 96 100 5 8 12|120 114 120 5 8 12|140 133 140 5.5 8.5 12|160 152 160 6 9 15|180 171 180 6 9.5 15|200 190 200 6.5 10 18|220 210 220 7 11 18|240 230 240 7.5 12 21|260 250 260 7.5 12.5 24|280 270 280 8 13 24|300 290 300 8.5 14 27|320 310 300 9 15.5 27|340 330 300 9.5 16.5 27|360 350 300 10 17.5 27|400 390 300 11 19 27|450 440 300 11.5 21 27|500 490 300 12 23 27|550 540 300 12.5 24 27|600 590 300 13 25 27`;
const _HEM = `100 120 106 12 20 12|120 140 126 12.5 21 12|140 160 146 13 22 12|160 180 166 14 23 15|180 200 186 14.5 24 15|200 220 206 15 25 18|220 240 226 15.5 26 18|240 270 248 18 32 21|260 290 268 18 32.5 24|280 310 288 18.5 33 24|300 340 310 21 39 27|320 359 309 21 40 27|340 377 309 21 40 27|360 395 308 21 40 27|400 432 307 21 40 27|450 478 307 21 40 27|500 524 306 21 40 27|550 572 306 21 40 27|600 620 305 21 40 27`;
// alas inclinadas: h, b, tw, tf (espesor medio del ala), r1, r2. IPN al 14 %, UPN al 8 %
const _IPN = `80 42 3.9 5.9 3.9 2.3|100 50 4.5 6.8 4.5 2.7|120 58 5.1 7.7 5.1 3.1|140 66 5.7 8.6 5.7 3.4|160 74 6.3 9.5 6.3 3.8|180 82 6.9 10.4 6.9 4.1|200 90 7.5 11.3 7.5 4.5|220 98 8.1 12.2 8.1 4.9|240 106 8.7 13.1 8.7 5.2|260 113 9.4 14.1 9.4 5.6|280 119 10.1 15.2 10.1 6.1|300 125 10.8 16.2 10.8 6.5|320 131 11.5 17.3 11.5 6.9|340 137 12.2 18.3 12.2 7.3|360 143 13 19.5 13 7.8|380 149 13.7 20.5 13.7 8.2|400 155 14.4 21.6 14.4 8.6|450 170 16.2 24.3 16.2 9.7|500 185 18 27 18 10.8|550 200 19 30 19 11.9|600 215 21.6 32.4 21.6 13`;
const _UPN = `80 45 6 8 8 4|100 50 6 8.5 8.5 4.5|120 55 7 9 9 4.5|140 60 7 10 10 5|160 65 7.5 10.5 10.5 5.5|180 70 8 11 11 5.5|200 75 8.5 11.5 11.5 6|220 80 9 12.5 12.5 6.5|240 85 9.5 13 13 6.5|260 90 10 14 14 7|280 95 10 15 15 7.5|300 100 10 16 16 8`;
// tubos: lados (o diámetro): espesores
const _SHS = `40:2 3 4|50:2 3 4 5|60:2 3 4 5 6|70:3 4 5 6|80:3 4 5 6 8|90:3 4 5 6|100:3 4 5 6 8 10|120:4 5 6 8 10|140:4 5 6 8 10|150:5 6 8 10|160:5 6 8 10|180:6 8 10|200:6 8 10 12|250:8 10 12|300:8 10 12`;
const _RHS = `60 40:2 3 4|80 40:2 3 4|80 60:3 4 5|100 50:3 4 5 6|100 60:3 4 5 6|120 60:3 4 5 6|120 80:4 5 6 8|140 80:4 5 6 8|150 100:4 5 6 8 10|160 80:4 5 6 8|180 100:5 6 8 10|200 100:5 6 8 10|200 120:6 8 10|250 150:6 8 10 12|300 200:8 10 12`;
const _CHS = `33.7:2.6 3.2|42.4:2.6 3.2 4|48.3:2.6 3.2 4 5|60.3:3.2 4 5|76.1:3.2 4 5|88.9:3.2 4 5 6.3|101.6:4 5 6.3|114.3:4 5 6.3 8|139.7:4 5 6.3 8 10|168.3:5 6.3 8 10|193.7:6.3 8 10|219.1:6.3 8 10 12.5|273:8 10 12.5|323.9:8 10 12.5`;
// conformados con labios: h b c (labio): espesores
const _CONF = `100 40 15:1.5 2|120 50 15:1.5 2 2.5|140 50 20:1.5 2 2.5|160 60 20:2 2.5 3|180 60 20:2 2.5 3|200 60 20:2 2.5 3|220 70 20:2 2.5 3|250 70 20:2.5 3|275 80 25:2.5 3|300 80 25:2.5 3`;
const _UPE = `80 50 4 7 10|100 55 4.5 7.5 10|120 60 5 8 12|140 65 5 9 12|160 70 5.5 9.5 12|180 75 5.5 10.5 12|200 80 6 11 13|220 85 6.5 12 13|240 90 7 12.5 15|270 95 7.5 13.5 15|300 100 9.5 15 15|330 105 11 16 18|360 110 12 17 18|400 115 13.5 18 18`;
// ala mayor, ala menor, espesor, radio de acuerdo
const _L = `20 20 3 3.5|25 25 3 3.5|30 30 3 5|30 30 4 5|35 35 4 5|40 40 4 6|40 40 5 6|45 45 4.5 7|50 50 4 7|50 50 5 7|50 50 6 7|60 60 5 8|60 60 6 8|60 60 8 8|65 65 7 9|70 70 6 9|70 70 7 9|75 75 6 9|75 75 8 9|80 80 8 10|80 80 10 10|90 90 7 11|90 90 8 11|90 90 9 11|90 90 10 11|100 100 8 12|100 100 10 12|100 100 12 12|120 120 10 13|120 120 12 13|130 130 12 14|150 150 10 16|150 150 12 16|150 150 15 16|160 160 15 17|180 180 16 18|180 180 18 18|200 200 16 18|200 200 18 18|200 200 20 18|200 200 24 18|30 20 3 4|40 20 4 4|45 30 4 4.5|50 30 5 5|60 30 5 5|60 40 5 6|60 40 6 6|65 50 5 6|70 50 6 7|75 50 6 7|75 50 8 7|80 40 6 7|80 40 8 7|80 60 7 8|100 50 6 8|100 50 8 8|100 65 7 10|100 65 8 10|100 75 8 10|100 75 10 10|120 80 8 11|120 80 10 11|120 80 12 11|150 75 10 12|150 90 10 12|150 90 12 12|150 100 10 12|150 100 12 12|200 100 10 15|200 100 12 15|200 150 12 15`;
// lado (b = h), espesor (alma = ala)
const _T = `30 4|35 4.5|40 5|50 6|60 7|70 8|80 9|100 11|120 13|140 15`;

const _filas = s => s.split('|').map(f => f.split(' ').map(Number));
for (const [fam, txt] of [['IPE', _IPE], ['HEB', _HEB], ['UPE', _UPE]])
  for (const [h, b, tw, tf, r] of _filas(txt)) PERFILES[fam][`${fam} ${h}`] = { h, b, tw, tf, r };
for (const [fam, txt] of [['HEA', _HEA], ['HEM', _HEM]]) for (const [n, h, b, tw, tf, r] of _filas(txt)) PERFILES[fam][`${fam} ${n}`] = { h, b, tw, tf, r };
for (const [fam, txt] of [['IPN', _IPN], ['UPN', _UPN]]) for (const [h, b, tw, tf, r, r2] of _filas(txt)) PERFILES[fam][`${fam} ${h}`] = { h, b, tw, tf, r, r2 };
const _lista = (s, f) => s.split('|').forEach(l => { const [d, e] = l.split(':'); e.split(' ').map(Number).forEach(t => f(d.split(' ').map(Number), t)); });
const _coma = n => String(n).replace('.', ',');
for (const [h, b, t, r] of _filas(_L)) PERFILES.L[h === b ? `L ${h}×${_coma(t)}` : `L ${h}×${b}×${_coma(t)}`] = { h, b, t, r };
for (const [h, t] of _filas(_T)) PERFILES.T[`T ${h}×${_coma(t)}`] = { h, b: h, t };
_lista(_SHS, ([b], t) => { PERFILES.SHS[`□${b}×${b}×${_coma(t)}`] = { h: b, b, t }; });
_lista(_RHS, ([h, b], t) => { PERFILES.RHS[`□${h}×${b}×${_coma(t)}`] = { h, b, t }; });
_lista(_CHS, ([d], t) => { PERFILES.CHS[`Ø${_coma(d)}×${_coma(t)}`] = { d, h: d, b: d, t }; });
_lista(_CONF, ([h, b, c], t) => { for (const f of ['C', 'Z']) PERFILES[f][`${f} ${h}×${b}×${c}×${_coma(t)}`] = { h, b, c, t }; });
/* Radio exterior de las esquinas de los tubos conformados en frío (EN 10219-2) */
const radioTubo = t => (t <= 6 ? 2 : t <= 10 ? 2.5 : 3) * t;

/* Tubos de aluminio: alto, ancho: espesores */
const TUBOS_ALU = {
  cuadrado: `20 20:1.5 2|25 25:1.5 2|30 30:1.5 2 3|35 35:2 3|40 40:1.5 2 3 4|45 45:2 3|50 50:2 3 4 5|60 60:2 3 4 5|70 70:2 3 4|80 80:2 3 4 5|90 90:3 4|100 100:2 3 4 5 6|120 120:3 4 5 6|150 150:3 4 5 6|200 200:4 5 6`,
  rectangular: `30 15:1.5 2|30 20:1.5 2|40 20:1.5 2 3|40 30:2 3|50 20:1.5 2 3|50 25:2 3|50 30:2 3|50 40:2 3|60 20:2 3|60 30:2 3|60 40:2 3 4|80 20:2 3|80 40:2 3 4|80 50:2 3 4|80 60:3 4|100 20:2 3|100 30:2 3|100 40:2 3 4|100 50:2 3 4 5|100 60:3 4|100 80:3 4|120 40:2 3 4|120 50:3 4|120 60:3 4 5|120 80:3 4 5|150 40:2 3 4|150 50:3 4 5|150 100:3 4 5|180 50:3 4|200 50:3 4 5|200 100:3 4 5 6`,
};
for (const k in TUBOS_ALU) TUBOS_ALU[k] = TUBOS_ALU[k].split('|').map(f => {
  const [d, e] = f.split(':'); const [h, b] = d.split(' ').map(Number);
  return { h, b, t: e.split(' ').map(Number) };
});

/* Disposiciones de perfiles dobles por familia */
const DOBLES = {
  IPE: { lado: 'Lado a lado' }, IPN: { lado: 'Lado a lado' }, HEA: { lado: 'Lado a lado' },
  HEB: { lado: 'Lado a lado' }, HEM: { lado: 'Lado a lado' }, UPN: { cajon: 'En cajón [ ]', espalda: 'Espalda con espalda ][' },
  SHS: {}, RHS: {}, CHS: {}, C: {}, Z: {},
  UPE: { cajon: 'En cajón [ ]', espalda: 'Espalda con espalda ][' },
  L:   { espalda: 'En T (ala mayor)', espaldaC: 'En T (ala menor)', cruz: 'En cruz' },
  T:   { cruz: 'En cruz, ala con ala', lado: 'Lado a lado' },
};

/* Tirantes de acero: RED = redondo macizo {d}; PLE = chapa {h: ancho, t: grosor}.
   Trabajan solo a tracción y van siempre articulados en los extremos */
const TIRANTES = { RED: [8, 10, 12, 14, 16, 18, 20, 22, 24, 25, 27, 30, 32, 36, 40, 45, 50], PLE: { h: [20, 30, 40, 50, 60, 70, 80, 100, 120, 150, 200], t: [3, 4, 5, 6, 8, 10, 12, 15, 20, 25] } };
const esTirante = s => s.mat === 'acero' && (s.tipo === 'RED' || s.tipo === 'PLE');
const COLOR_TIRANTE = [0.20, 0.60, 0.55];
const colorSeccion = s => esTirante(s) ? COLOR_TIRANTE : MATERIALES[s.mat].color;

/* ---------- Geometría ---------- */
/* Convierte vértices [y, z, r] en polígono, redondeando los que tienen radio */
function redondear(vs, n) {
  const out = [], N = vs.length;
  vs.forEach((v, k) => {
    const r = v[2] || 0;
    if (!r) { out.push([v[0], v[1]]); return; }
    const a = vs[(k + N - 1) % N], b = vs[(k + 1) % N];
    const u = [a[0] - v[0], a[1] - v[1]], w = [b[0] - v[0], b[1] - v[1]];
    const lu = Math.hypot(...u), lw = Math.hypot(...w);
    u[0] /= lu; u[1] /= lu; w[0] /= lw; w[1] /= lw;
    const ang = Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1])));
    const d = r / Math.tan(ang / 2), m = Math.hypot(u[0] + w[0], u[1] + w[1]), k2 = r / Math.sin(ang / 2) / m;
    const c = [v[0] + (u[0] + w[0]) * k2, v[1] + (u[1] + w[1]) * k2];
    const a0 = Math.atan2(v[1] + u[1] * d - c[1], v[0] + u[0] * d - c[0]);
    let da = Math.atan2(v[1] + w[1] * d - c[1], v[0] + w[0] * d - c[0]) - a0;
    if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    for (let i = 0; i <= n; i++) out.push([c[0] + r * Math.cos(a0 + da * i / n), c[1] + r * Math.sin(a0 + da * i / n)]);
  });
  return out;
}

function contornoPerfil(fam, p, n) {
  if (fam === 'IPN') { // ala inclinada al 14 %; tf es el espesor a b/4 del borde
    const { h, b, tw, tf, r, r2 } = p, H = h / 2, B = b / 2, w = tw / 2, tp = tf - 0.14 * b / 4, ta = tf + 0.14 * (b / 4 - w);
    return redondear([[-B, -H], [B, -H], [B, -H + tp, r2], [w, -H + ta, r], [w, H - ta, r], [B, H - tp, r2], [B, H], [-B, H], [-B, H - tp, r2], [-w, H - ta, r], [-w, -H + ta, r], [-B, -H + tp, r2]], n);
  }
  if (fam === 'UPN') { // ala inclinada al 8 %; tf es el espesor a mitad del ala
    const { h, b, tw, tf, r, r2 } = p, H = h / 2, m = (b + tw) / 2, tp = tf - 0.08 * (b - m), ta = tf + 0.08 * (m - tw);
    return redondear([[0, -H], [b, -H], [b, -H + tp, r2], [tw, -H + ta, r], [tw, H - ta, r], [b, H - tp, r2], [b, H], [0, H]], n);
  }
  if (fam === 'C') { const { h, b, c, t } = p, H = h / 2, ro = 2 * t; return redondear([[0, -H, ro], [b, -H, ro], [b, -H + c], [b - t, -H + c], [b - t, -H + t, t], [t, -H + t, t], [t, H - t, t], [b - t, H - t, t], [b - t, H - c], [b, H - c], [b, H, ro], [0, H, ro]], n); }
  if (fam === 'Z') { const { h, b, c, t } = p, H = h / 2, ro = 2 * t, u = t / 2; return redondear([[-b + u, -H, ro], [u, -H, ro], [u, H - t, t], [b - 3 * u, H - t, t], [b - 3 * u, H - c], [b - u, H - c], [b - u, H, ro], [-u, H, ro], [-u, -H + t, t], [-b + 3 * u, -H + t, t], [-b + 3 * u, -H + c], [-b + u, -H + c]], n); }
  if (FAM_I.includes(fam)) {
    const { h, b, tw, tf, r } = p, H = h / 2, B = b / 2, w = tw / 2;
    return redondear([[-B, -H], [B, -H], [B, -H + tf], [w, -H + tf, r], [w, H - tf, r], [B, H - tf], [B, H], [-B, H], [-B, H - tf], [-w, H - tf, r], [-w, -H + tf, r], [-B, -H + tf]], n);
  }
  if (fam === 'UPE') {
    const { h, b, tw, tf, r } = p, H = h / 2;
    return redondear([[0, -H], [b, -H], [b, -H + tf], [tw, -H + tf, r], [tw, H - tf, r], [b, H - tf], [b, H], [0, H]], n);
  }
  if (fam === 'L') {
    const { h, b, t, r } = p;
    return redondear([[0, 0], [b, 0], [b, t, r / 2], [t, t, r], [t, h, r / 2], [0, h]], n);
  }
  if (fam === 'T') {
    // EN 10055: caras inclinadas al 2 %; el espesor t se mide a b/4 del borde y a h/2
    const { h, b, t } = p, i = 0.02, B = b / 2, ta = t - i * b / 4, wp = t / 2 - i * h / 2;
    const y = (t / 2 + i * (h / 2 - t - i * b / 4)) / (1 - i * i), d = t + i * (b / 4 - y); // encuentro alma-ala
    return redondear([[-B, 0], [-B, -ta, t / 2], [-y, -d, t], [-wp, -h, t / 4], [wp, -h, t / 4], [y, -d, t], [B, -ta, t / 2], [B, 0]], n);
  }
  throw new Error('Familia de perfil desconocida');
}

const _mover = (P, y, z) => P.map(q => [q[0] + y, q[1] + z]);
const _espejo = P => P.map(q => [-q[0], q[1]]).reverse();
const _girar = P => P.map(q => [-q[0], -q[1]]);

function componer(fam, p, doble, n) {
  if (!doble) return [contornoPerfil(fam, p, n)];
  const s = doble.sep, b = p.b;
  if (doble.disp === 'lado') { const P = contornoPerfil(fam, p, n); return [_mover(P, -(b + s) / 2, 0), _mover(P, (b + s) / 2, 0)]; }
  if (FAM_U.includes(fam) && doble.disp === 'cajon') { const P = _mover(contornoPerfil(fam, p, n), -b - s / 2, 0); return [P, _espejo(P)]; }
  if (doble.disp === 'espalda') { const P = _mover(contornoPerfil(fam, p, n), s / 2, 0); return [P, _espejo(P)]; }
  if (doble.disp === 'espaldaC') { const P = _mover(contornoPerfil(fam, { ...p, h: p.b, b: p.h }, n), s / 2, 0); return [P, _espejo(P)]; }
  if (fam === 'L' && doble.disp === 'cruz') { const P = _mover(contornoPerfil(fam, p, n), s / 2, s / 2); return [P, _girar(P)]; }
  if (fam === 'T' && doble.disp === 'cruz') { const P = _mover(contornoPerfil(fam, p, n), 0, -s / 2); return [P, _girar(P)]; }
  throw new Error('Disposición doble no válida');
}

const _rect = (b, h) => [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];

/* Integrales de un polígono antihorario */
function integrales(P) {
  let A = 0, Sy = 0, Sz = 0, Iy = 0, Iz = 0, Iyz = 0;
  for (let i = 0; i < P.length; i++) {
    const [y0, z0] = P[i], [y1, z1] = P[(i + 1) % P.length], c = y0 * z1 - y1 * z0;
    A += c / 2; Sz += (y0 + y1) * c / 6; Sy += (z0 + z1) * c / 6;
    Iy += (z0 * z0 + z0 * z1 + z1 * z1) * c / 12; Iz += (y0 * y0 + y0 * y1 + y1 * y1) * c / 12;
    Iyz += (y0 * z1 + 2 * y0 * z0 + 2 * y1 * z1 + y1 * z0) * c / 24;
  }
  return { A, Sy, Sz, Iy, Iz, Iyz };
}

/* Lanza un error si la sección no es válida */
function validarSeccion(s) {
  const m = MATERIALES[s && s.mat];
  if (!m) throw new Error('Material desconocido');
  if (!(s.grado in m.grados)) throw new Error('Clase de material desconocida');
  const pos = (...v) => { if (!v.every(x => Number.isFinite(x) && x > 0)) throw new Error('Las dimensiones deben ser mayores que cero'); };
  if (esTirante(s)) { if (s.tipo === 'RED') pos(s.d); else pos(s.h, s.t); }
  else if (s.mat === 'acero') {
    if (!(PERFILES[s.tipo] && PERFILES[s.tipo][s.perfil])) throw new Error('Perfil desconocido');
    if (s.doble) {
      if (!(s.doble.disp in DOBLES[s.tipo])) throw new Error('Disposición doble no válida');
      if (!(Number.isFinite(s.doble.sep) && s.doble.sep >= 0)) throw new Error('La separación no puede ser negativa');
    }
  } else if (s.mat === 'aluminio') {
    pos(s.b, s.h, s.t);
    if (2 * s.t >= Math.min(s.b, s.h)) throw new Error('El grosor es excesivo para el tubo');
  } else if (s.tipo === 'circ') pos(s.d);
  else if (s.tipo === 'rect' || (s.tipo === 'pant' && s.mat === 'hormigon')) pos(s.b, s.h); // pant: pantalla, espesor b y largo h
  else throw new Error('Tipo de sección desconocido');
  return s;
}

/* Devuelve polígonos centrados en el centro de gravedad: [{ext, hueco}] */
function geometriaSeccion(s, n = 4) {
  validarSeccion(s);
  let pol;
  if (s.tipo === 'PLE') pol = [{ ext: _rect(s.t, s.h) }];
  else if (s.mat === 'acero' && FAM_TUBO.includes(s.tipo)) { const q = PERFILES[s.tipo][s.perfil], t = q.t;
    if (s.tipo === 'CHS') { const N = Math.max(32, n * 10), c = r => Array.from({ length: N }, (_, i) => [r * Math.cos(2 * Math.PI * i / N), r * Math.sin(2 * Math.PI * i / N)]); pol = [{ ext: c(q.d / 2), hueco: c(q.d / 2 - t) }]; }
    else { const ro = radioTubo(t), R = (b, h, r) => redondear([[-b / 2, -h / 2, r], [b / 2, -h / 2, r], [b / 2, h / 2, r], [-b / 2, h / 2, r]], n); pol = [{ ext: R(q.b, q.h, ro), hueco: R(q.b - 2 * t, q.h - 2 * t, ro - t) }]; } }
  else if (s.mat === 'acero' && s.tipo !== 'RED') pol = componer(s.tipo, PERFILES[s.tipo][s.perfil], s.doble, n).map(ext => ({ ext }));
  else if (s.mat === 'aluminio') pol = [{ ext: _rect(s.b, s.h), hueco: _rect(s.b - 2 * s.t, s.h - 2 * s.t) }];
  else if (s.tipo === 'circ' || s.tipo === 'RED') { const N = Math.max(24, n * 8); pol = [{ ext: Array.from({ length: N }, (_, i) => [s.d / 2 * Math.cos(2 * Math.PI * i / N), s.d / 2 * Math.sin(2 * Math.PI * i / N)]) }]; }
  else pol = [{ ext: _rect(s.b, s.h) }];
  let A = 0, Sy = 0, Sz = 0;
  for (const p of pol) { const g = integrales(p.ext); A += g.A; Sy += g.Sy; Sz += g.Sz; }
  if (pol[0].hueco) return pol; // tubos: ya centrados
  return pol.map(p => ({ ext: _mover(p.ext, -Sz / A, -Sy / A) }));
}

const _cacheProp = new Map();
function propiedades(s) {
  const clave = JSON.stringify(s);
  if (_cacheProp.has(clave)) return _cacheProp.get(clave);
  const pol = geometriaSeccion(s, 32);
  const R = { A: 0, Iy: 0, Iz: 0, Iyz: 0 };
  let y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of pol) {
    const g = integrales(p.ext), q = p.hueco ? integrales(p.hueco) : null;
    for (const k in R) R[k] += g[k] - (q ? q[k] : 0);
    for (const [y, z] of p.ext) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  }
  if (s.tipo === 'circ' || s.tipo === 'RED') { R.A = Math.PI * s.d ** 2 / 4; R.Iy = R.Iz = Math.PI * s.d ** 4 / 64; R.Iyz = 0; }
  if (s.tipo === 'CHS') { const q = PERFILES.CHS[s.perfil], d = q.d - 2 * q.t; R.A = Math.PI * (q.d ** 2 - d * d) / 4; R.Iy = R.Iz = Math.PI * (q.d ** 4 - d ** 4) / 64; R.Iyz = 0; }
  if (Math.abs(R.Iyz) < 1e-6 * R.Iy) R.Iyz = 0;
  const m = (R.Iy + R.Iz) / 2, d = Math.hypot((R.Iy - R.Iz) / 2, R.Iyz);
  Object.assign(R, { b: y1 - y0, h: z1 - z0, y0, y1, z0, z1, Wy: R.Iy / Math.max(-z0, z1), Wz: R.Iz / Math.max(-y0, y1),
    Imax: m + d, Imin: m - d, peso: R.A * 1e-6 * (s.hor ? s.hor.den : MATERIALES[s.mat].densidad(s.grado)), E: s.hor ? ecmHor(fckDe(s), s.hor) : MATERIALES[s.mat].grados[s.grado] });
  _cacheProp.set(clave, R);
  return R;
}

const minus = t => t[0].toLowerCase() + t.slice(1);
const nombreDoble = s => { // en angulares de lados iguales no se distingue el ala
  const p = PERFILES[s.tipo][s.perfil], t = minus(DOBLES[s.tipo][s.doble.disp]);
  return s.tipo === 'L' && p.h === p.b ? t.replace(/ \(.*\)/, '') : t;
};
function nombreSeccion(s) {
  const f = x => _coma(+x.toFixed(2));
  if (esTirante(s)) return s.tipo === 'RED' ? `Tirante Ø ${f(s.d)} mm` : `Tirante chapa ${f(s.h)}×${f(s.t)} mm`;
  if (s.mat === 'acero') return s.doble ? `2 ${s.perfil} · ${nombreDoble(s)}${s.doble.sep ? `, s=${f(s.doble.sep)} mm` : ''}` : s.perfil;
  if (s.mat === 'aluminio') return `Tubo ${f(s.h)}×${f(s.b)}×${f(s.t)}`;
  const u = s.mat === 'hormigon' ? 10 : 1, t = u === 10 ? 'cm' : 'mm';
  return s.tipo === 'circ' ? `Ø ${f(s.d / u)} ${t}` : `${s.tipo === 'pant' ? 'Muro ' : ''}${f(s.b / u)}×${f(s.h / u)} ${t}`;
}
