/* Anclajes de los tirantes: chapa soldada a una barra del nudo y, en ella, una horquilla con bulón (EN 1993-1-8 3.13) o el propio tirante soldado.
   Cada extremo se resuelve en el plano que forman el tirante y la barra a la que se suelda la chapa: u a lo largo de la barra, desde el nudo hacia el lado del tirante; v hacia fuera; w perpendicular. En N y mm.
   La línea del tirante pasa por el eje de esa barra en el nudo. Bulón, chapa y soldaduras se dimensionan con lo que resiste el tirante; la pared de la barra se comprueba con el esfuerzo del cálculo.
   b.ani y b.anj guardan lo que fija el usuario en cada extremo: {ti, ba, t, dp, a, l, p, ls, as}; lo que falta lo propone el programa */
'use strict';
const TIPOS_ANC = { hor: 'Horquilla y bulón', sol: 'Soldado a la chapa' };
/* t: grosor de la chapa; dp: diámetro del bulón; a: garganta de la chapa a la barra; l: largo soldado a la barra; p: del nudo al bulón, o al comienzo del tirante soldado; ls y as: solape y garganta del tirante soldado */
const RANGO_ANC = { t: [5, 60], dp: [8, 100], a: [3, 20], l: [40, 1200], p: [20, 2000], ls: [20, 600], as: [3, 20] };
function validarAnc(u) {
  if (!u || typeof u !== 'object') return null; const o = {}; if (TIPOS_ANC[u.ti]) o.ti = u.ti; if (Number.isInteger(u.ba) && u.ba > 0) o.ba = u.ba;
  for (const [k, [a, b]] of Object.entries(RANGO_ANC)) if (Number.isFinite(u[k]) && u[k] >= a && u[k] <= b) o[k] = u[k]; return Object.keys(o).length ? o : null;
}
/* Al copiar un tirante, la barra elegida a mano ya no es la misma */
const sinBarra = u => validarAnc({ ...u, ba: 0 }) || undefined;
const ancDe = (b, lado) => (lado ? b.anj : b.ani) || null;
const BULONES = [10, 12, 14, 16, 18, 20, 22, 24, 27, 30, 33, 36, 40, 45, 50, 55, 60, 70, 80, 90, 100], ESP_ANC = [6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 50, 60], AC_BULON = { fy: 355, fu: 490, n: 'S355' }, JUEGO_ANC = 1.5; // juego entre la chapa y cada mordaza

/* ---------- A qué barra se suelda ---------- */
/* Cara de la sección hacia n: distancia v0 del eje a la pared, su grosor t y su ancho libre b0. k: alma, ala, tubo, chs o lapa (la chapa se monta sobre un ala plana). null si no sirve */
function caraAnc(sec, e, n) {
  if (sec.mat !== 'acero' || esTirante(sec)) return null; const p = PERFILES[sec.tipo][sec.perfil], g = propiedades(sec), y = V.dot(n, e.y), z = V.dot(n, e.z), hy = Math.abs(y) >= 0.9, hz = Math.abs(z) >= 0.9, dis = sec.doble && sec.doble.disp, s = sec.doble ? sec.doble.sep : 0, r = p.r || 0;
  if (FAM_I.includes(sec.tipo) && !dis) return hy ? { k: 'alma', v0: p.tw / 2, b0: p.h - 2 * p.tf - 2 * r, t: p.tw } : hz ? { k: 'ala', v0: p.h / 2, b0: p.b, t: p.tw, tf: p.tf, r } : null;
  if (sec.tipo === 'CHS') return { k: 'chs', v0: p.d / 2, b0: p.d, t: p.t };
  if (sec.tipo === 'SHS' || sec.tipo === 'RHS') return hy ? { k: 'tubo', v0: p.b / 2, b0: p.h, t: p.t } : hz ? { k: 'tubo', v0: p.h / 2, b0: p.b, t: p.t } : null;
  if (FAM_U.includes(sec.tipo)) return hy ? { k: 'alma', v0: dis === 'cajon' ? p.b + s / 2 : dis ? s / 2 + p.tw : y < 0 ? -g.y0 : g.y0 + p.tw, b0: p.h - 2 * p.tf - 2 * r, t: p.tw } : null;
  const plana = (v0, w, t, eje, med, f) => ({ k: 'lapa', v0, w, t, b0: w, eje, med, f });
  if (Math.max(Math.abs(y), Math.abs(z)) < 0.985) return null;
  if (sec.tipo === 'L' && (dis === 'espalda' || dis === 'espaldaC')) return hy ? plana(g.y1, (dis === 'espalda' ? p.b : p.h) - p.t - r - 2, p.t, 'z', g.z0 + p.t / 2, -1) : null;
  if (sec.tipo === 'L' && !dis) return hy ? plana(y > 0 ? g.y1 : -g.y0, y > 0 ? p.b - p.t - r - 2 : p.b - 10, p.t, 'z', g.z0 + p.t / 2, -1) : plana(z > 0 ? g.z1 : -g.z0, z > 0 ? p.h - p.t - r - 2 : p.h - 10, p.t, 'y', g.y0 + p.t / 2, -1);
  if (sec.tipo === 'T' && !dis && hy) return plana(p.b / 2, p.b / 2 - 1.5 * p.t - 4, p.t, 'z', g.z1 - p.t / 2, 1); return null;
}
/* Barras que llegan a un nudo, sin los tirantes, con sus ejes, su sección y el plano en que se cortan */
function barrasAnc(m, id) {
  const k = 'barrasAnc'; let C = m._memo && m._memo.get(k); if (!C) { C = new Map(); if (m._memo) m._memo.set(k, C); } if (C.has(id)) return C.get(id); const EN = encuentros(m), pil = tramosPilar(m), O = m.pos(id), L = [], cab = (EN.nudos.get(id) || {}).cab; // cab: una cercha apoya ahí en la cabeza del pilar, que acaba más abajo, bajo su chapa
  for (const b of m.barras) {
    if ((b.i !== id && b.j !== id) || esTirante(b.sec) || m.largo(b) < TOL) continue; const lado = b.i === id ? 0 : 1, e = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), g = V.mul(e.x, lado ? -1 : 1), c0 = corteDe(m, b, lado), q = propiedades(b.sec), c = c0 && cab && cab.col === b.id ? { ...c0, p: V.add(c0.p, V.mul(c0.n, Math.sign(V.dot(c0.n, g)) * cab.baja / 1000)) } : c0;
    L.push({ b, lado, e, g, id: m.pieza(b.id).id, pil: pil.has(b.id), o: V.add(O, EN.desf.get(b.id) || [0, 0, 0]), c: c && Math.abs(V.dot(c.n, g)) > 0.5 ? { p: c.p, n: V.mul(c.n, Math.sign(V.dot(c.n, g))) } : null, pol: geometriaSeccion(b.sec, 2).map(x => x.ext), q, A: q.A, R: Math.hypot(Math.max(-q.y0, q.y1), Math.max(-q.z0, q.z1)), sigue: false });
  }
  for (const a of L) a.sigue = L.some(x => x !== a && V.dot(x.g, a.g) < -0.9995 && JSON.stringify(x.b.sec) === JSON.stringify(a.b.sec) && !(cab && [x.b.id, a.b.id].includes(cab.col))); if (cab) L.losa = losaCabeza(m, id, cab); C.set(id, L); return L;
}
/* Barras a las que se puede soldar la chapa de un tirante que sale del nudo en la dirección d, de mejor a peor; si no hay ninguna, por qué */
function soportesAnc(m, id, d) {
  const L = [], por = new Set(); for (const s of barrasAnc(m, id)) {
    const co = V.dot(d, s.g), n = V.sub(d, V.mul(s.g, co)), se = V.len(n); if (co < -0.8 || (co < 0 && s.sigue)) continue; const fuera = co < -0.17; /* sale hacia fuera del extremo de la barra: solo si no hay otra mejor */ if (s.b.sec.mat !== 'acero') { por.add('la barra a la que llega no es de acero'); continue; } if (se < 0.26) { por.add('va casi en la misma dirección que la barra a la que se soldaría la chapa'); continue; }
    const c = caraAnc(s.b.sec, s.e, V.mul(n, 1 / se)); if (c && ['alma', 'ala', 'tubo'].includes(c.k)) { c.cs = Math.max(Math.abs(V.dot(n, s.e.y)), Math.abs(V.dot(n, s.e.z))) / se; c.v0 /= c.cs; } if (!c || !(c.t >= 2.5) || !(c.w === undefined || c.w >= 15)) { por.add(c ? 'la barra a la que llega tiene la pared demasiado delgada' : 'llega torcido respecto a las caras de las barras del nudo, o su perfil no tiene dónde soldar la chapa'); continue; }
    L.push({ s, c, co, se, fuera, nota: (s.pil && !fuera ? 1e9 : 0) + (fuera ? 0.2 : 1) * s.A * Math.min(1, se / 0.5) * (c.k === 'lapa' ? 0.7 : 1) * (c.cs || 1) ** 6 });
  }
  return { L: L.sort((a, b) => b.nota - a.nota), por: [...por][0] || 'en ese nudo no hay ninguna barra a la que soldar la chapa' };
}

/* ---------- Piezas del tirante ---------- */
/* Lo que resiste el tirante: el redondo, en su rosca; la chapa, en su sección */
function capazTirante(sec) { const A = propiedades(sec).A, a = aceroPl(sec.grado, sec.t || sec.d); return sec.tipo === 'RED' ? Math.min(0.9 * 0.78 * A * a.fu / GM2_AC, A * a.fy / GM0_AC) : A * a.fy / GM0_AC; }
/* Bulón a doble cortadura con mordazas de grosor tm: aprovechamientos con la fuerza F */
function bulonAnc(F, dp, t, tm) {
  const Av = Math.PI * dp * dp / 4, W = Math.PI * dp ** 3 / 32, VR = 0.6 * Av * AC_BULON.fu / GM2_AC, M = F / 8 * (t + 4 * JUEGO_ANC + 2 * tm), MR = 1.5 * W * AC_BULON.fy / GM0_AC; return { V: F / 2, VR, M, MR, comb: (F / 2 / VR) ** 2 + (M / MR) ** 2 };
}
/* Medidas que no dependen del nudo: chapa, bulón y horquilla, o solape soldado. F: fuerza con la que se dimensionan; pl: acero de la chapa */
function piezasAnc(sec, F, u, pl) {
  const red = sec.tipo === 'RED', ti = red ? u.ti || 'hor' : 'sol', D = { ti, red, d: red ? sec.d : sec.h }, f = g => aceroPl(pl, g);
  if (ti === 'hor') {
    const de = dp => { const d0 = dp + (dp > 30 ? 2 : 1), va = t => t >= Math.max(0.7 * Math.sqrt(F * GM0_AC / f(t).fy), d0 / 2.5, F * GM0_AC / (1.5 * dp * Math.min(f(t).fy, AC_BULON.fy))) - 1e-6, t = u.t || ESP_ANC.find(va) || 60, tm = Math.max(5, Math.ceil(0.45 * D.d), Math.ceil(F / 2 * GM0_AC / (1.5 * dp * AC_BULON.fy))); return { dp, d0, t, tm, B: bulonAnc(F, dp, t, tm) }; };
    const x = u.dp ? de(u.dp) : BULONES.filter(q => q >= 0.9 * D.d).map(de).find(q => q.B.V <= q.B.VR && q.B.M <= q.B.MR && q.B.comb <= 1) || de(100); Object.assign(D, { dp: x.dp, d0: x.d0, t: x.t, tm: x.tm });
    const bo = F * GM0_AC / (2 * D.t * f(D.t).fy); D.R = Math.max(multiplo(bo + 2 * D.d0 / 3 + D.d0 / 2, 5), multiplo(1.2 * D.d0, 5)); // tabla 3.9, con la misma orla en todo el contorno
    D.Rh = Math.max(Math.ceil(F * GM0_AC / (4 * D.tm * AC_BULON.fy) + 2 * D.d0 / 3 + D.d0 / 2), Math.ceil(1.1 * D.dp)); D.th = D.t + 2 * JUEGO_ANC + 2 * D.tm; D.xc = D.R + 6; D.xf = D.xc + 3 * D.d; D.db = 1.8 * D.d; // mordaza, ancho total, cuello, final del casquillo y su diámetro
  } else {
    const tt = red ? sec.d : sec.t; D.t = u.t || ESP_ANC.find(t => t >= (red ? 0.5 * sec.d : 0.9 * sec.t)) || 60; D.as = u.as || (red ? Math.max(3, Math.round(0.25 * sec.d * 2) / 2) : Math.max(3, Math.floor(1.2 * sec.t) / 2)); D.ns = red ? 4 : 2;
    D.fw = _debil(aceroPl(sec.grado, tt), f(D.t)).fw / Math.sqrt(3); D.ls = u.ls || multiplo(Math.max(F / (D.ns * D.as * D.fw) + 2 * D.as, red ? 3 * sec.d : sec.h, 40), 5); const s = Math.max(15, 2 * D.as + 5, red ? F * GM0_AC / (2 * D.t * f(D.t).fy) : (F * GM0_AC / (D.t * f(D.t).fy) - sec.h) / 2); D.wp = multiplo(D.d + 2 * s, 5);
  } return D;
}

/* ---------- Colocación ---------- */
const _enPol = (P, x, y) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, e] = P[j]; if ((b > y) !== (e > y) && x < (c - a) * (y - b) / (e - b) + a) d = !d; } return d; };
const _distPol = (P, x, y) => { let r = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[j], u = P[i][0] - a, v = P[i][1] - b, k = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); r = Math.min(r, Math.hypot(x - a - k * u, y - b - k * v)); } return r; };
/* ¿Está el punto X a menos de «mar» mm de las chapas de la cabeza del pilar? */
function tocaLosa(Q, X, mar) { if (!Q) return false; const r = V.mul(V.sub(X, Q.o), 1000), a = V.dot(r, Q.n); return a > Q.a0 - mar && a < Q.a1 + mar && Math.abs(V.dot(r, Q.t)) < Q.hx + mar && Math.abs(V.dot(r, Q.yc)) < Q.hy + mar; }
/* ¿Está el punto X a menos de «mar» mm de la barra s? */
function tocaBarra(s, X, mar) {
  if (s.c ? V.dot(s.c.n, V.sub(X, s.c.p)) * 1000 < -mar : V.dot(s.g, V.sub(X, s.o)) * 1000 < -mar) return false; const r = V.sub(X, s.o), y = V.dot(r, s.e.y) * 1000, z = V.dot(r, s.e.z) * 1000; if (y < s.q.y0 - mar || y > s.q.y1 + mar || z < s.q.z0 - mar || z > s.q.z1 + mar) return false;
  return s.pol.some(P => _enPol(P, y, z) || _distPol(P, y, z) < mar);
}
const enAnc = (A, u, v, w = 0) => V.add(A.O, V.add(V.add(V.mul(A.g, u / 1000), V.mul(A.n, v / 1000)), V.mul(A.w, w / 1000)));
/* Contorno de la chapa: el borde soldado y la cabeza donde agarra el tirante */
function contornoAnc(A, D, ua, l, p) {
  const { co, se } = A, vb = A.c.k === 'lapa' ? A.c.v0 - A.lap : A.c.v0, C = [[ua, vb], [ua + l, vb]]; if (A.c.k === 'lapa') C.push([ua, A.c.v0], [ua + l, A.c.v0]);
  if (D.ti === 'hor') for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; C.push([p * co + D.R * Math.cos(a), p * se + D.R * Math.sin(a)]); } else for (const [x, y] of [[p, -1], [p, 1], [p + D.ls, -1], [p + D.ls, 1]]) C.push([x * co - y * D.wp / 2 * se, x * se + y * D.wp / 2 * co]);
  return envolvente(C);
}
/* Puntos del cuerpo que va de la cabeza de la chapa hacia el tirante: horquilla, casquillo y el primer tramo del tirante */
function puntosCuerpo(A, D, p) {
  const L = [], pon = (x, y, w) => L.push(enAnc(A, x * A.co - y * A.se, x * A.se + y * A.co, w)), tr = D.red ? [D.d / 2, D.d / 2] : [D.d / 2, A.b.sec.t]; if (D.ti === 'hor') for (let x = -D.Rh; x <= D.xf; x += 10) for (const y of x < D.xc ? [-D.Rh, 0, D.Rh] : [-D.db / 2, 0, D.db / 2]) for (const w of [-D.th / 2, D.th / 2]) pon(p + x, y, w);
  const x0 = p + (D.ti === 'hor' ? D.xf : D.ls); for (let x = x0; x < Math.min(x0 + 500, A.L / 2); x += 40) for (const y of [-tr[0], tr[0]]) for (const w of [-tr[1], tr[1]]) pon(x, y, w); return L;
}
/* Recorre el borde y el interior de la chapa hasta que f diga basta */
function recorrePlano(A, P, f) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } y0 = Math.max(y0, A.c.v0 + 1);
  for (let i = 0; i < P.length; i++) { const q = P[i], r = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(r[0] - q[0], r[1] - q[1]) / 12)); for (let k = 0; k < n; k++) { const x = q[0] + (r[0] - q[0]) * k / n, y = q[1] + (r[1] - q[1]) * k / n; if (y >= y0 - 1e-6 && f(x, y)) return true; } }
  for (let x = x0 + 12; x < x1; x += 20) for (let y = y0; y < y1; y += 20) if (_enPol(P, x, y) && f(x, y)) return true; return false;
}
const puntosPlano = (A, P) => { const L = []; recorrePlano(A, P, (x, y) => { L.push([x, y]); return false; }); return L; };
/* ¿Está el punto X a menos de «mar» mm del anclaje Q, ya colocado? */
function tocaAnc(Q, X, mar) {
  const r = V.mul(V.sub(X, Q.A.O), 1000), u = V.dot(r, Q.A.g), v = V.dot(r, Q.A.n), w = Math.abs(V.dot(r, Q.A.w)), D = Q.D; if (w < D.t / 2 + mar && (Q.A.c.k === 'lapa' || v > Q.A.c.v0 - 0.5) && (_enPol(Q.P, u, v) || _distPol(Q.P, u, v) < mar)) return true;
  const x = u * Q.A.co + v * Q.A.se - D.p, y = Math.abs(-u * Q.A.se + v * Q.A.co), f = D.ti === 'hor' ? D.xf : D.ls; if (D.ti === 'hor' && x > -D.Rh - mar && x < f + mar && y < (x < D.xc ? D.Rh : D.db / 2) + mar && w < D.th / 2 + mar) return true; return x >= f && x < f + 500 && y < D.d / 2 + mar && w < (D.red ? D.d / 2 : Q.A.b.sec.t) + mar;
}
/* Casillas de 5 mm del plano de la chapa: ocupada si está a menos de medio grosor y 3 mm de otra barra, del suelo o de otro anclaje. Cada una se mira solo la primera vez */
function rejillaAnc(A, D, puestos) {
  const otras = A.barras.filter(s => s.b.id !== A.s.b.id && !(A.s.sigue && s.id === A.s.id && V.dot(s.g, A.s.g) < -0.9995)), N = 640, C = new Int8Array(N * N), mar = D.t / 2 + 4;
  return (u, v) => { const a = Math.round(u / 5) + 240, b = Math.round(v / 5) + 40; if (a < 0 || b < 0 || a >= N || b >= N) return true; const k = a * N + b; if (!C[k]) { const X = enAnc(A, (a - 240) * 5, (b - 40) * 5); C[k] = ((b - 40) * 5 > A.c.v0 + mar + 2 && otras.some(s => tocaBarra(s, X, mar))) || /* junto a la pared puede coincidir con el alma de otra barra que llega en el mismo plano */ (A.pie && (X[2] - A.pie) * 1000 < 12) || tocaLosa(A.barras.losa, X, mar) || puestos.some(q => tocaAnc(q, X, mar)) ? 1 : 2; } return C[k] === 1; };
}
/* Desde dónde se puede soldar la chapa: pasado el corte de la barra en el nudo o, si la barra sigue y otro tirante sale hacia el otro lado por la misma cara, en su mitad */
function inicioAnc(A) { if (A.s.sigue) return A.par ? 6 : -600; if (!A.s.c) return 10; const X = enAnc(A, 0, A.c.v0), k = V.dot(A.s.c.n, A.g); return V.dot(A.s.c.n, V.sub(A.s.c.p, X)) / k * 1000 + 10; }
/* Busca el sitio de la chapa: el bulón lo más cerca posible y el borde soldado lo más centrado posible con la línea del tirante, sin tocar otras barras ni otros anclajes del nudo */
function colocarAnc(A, D, u, puestos, l) {
  const { co, se, c } = A, vm = c.k === 'lapa' ? c.v0 - A.lap / 2 : c.v0, ul = vm * co / se, orla = D.ti === 'hor' ? D.R : D.wp / 2 * Math.abs(co);
  if (!A.libre) { A.libre = new Map(); A.ocupa = rejillaAnc(A, D, puestos); A.cerca = puestos.map(q => q.X.map(X => { const r = V.mul(V.sub(X, A.O), 1000); return [V.dot(r, A.g), V.dot(r, A.n), Math.abs(V.dot(r, A.w))]; }).filter(x => x[2] < D.t / 2 + 3 && (c.k === 'lapa' || x[1] > c.v0 - 0.5))).flat(); }
  const sirve = p => { if (!A.libre.has(p)) A.libre.set(p, !puntosCuerpo(A, D, p).some(X => A.barras.some(s => tocaBarra(s, X, 4)) || (A.pie && (X[2] - A.pie) * 1000 < 12) || tocaLosa(A.barras.losa, X, 4) || puestos.some(q => tocaAnc(q, X, 4)))); return A.libre.get(p); };
  const u0 = inicioAnc(A), cent = ul - l / 2, ini = Math.max(u0, cent);
  const cabe = (ua, p) => { const P = contornoAnc(A, D, ua, l, p); if (recorrePlano(A, P, A.ocupa)) return null; return A.cerca.some(x => _enPol(P, x[0], x[1]) || _distPol(P, x[0], x[1]) < 3) ? null : P; };
  const pm = Math.max(20, multiplo((c.v0 + 8 + orla) / se, 5)), ps = u.p ? [u.p] : Array.from({ length: 30 }, (_, i) => pm + (i < 15 ? 10 * i : 140 + 25 * (i - 14))); let mejor = null, n = 0;
  for (const p of ps) {
    if (mejor && (n++ > 15 || 0.35 * p >= mejor.coste)) break; if (!u.p && !sirve(p)) continue;
    for (let k = 0; k < 50; k++) { const ua = ini + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 15; if (ua < u0 || ua + l > A.largo) continue; const coste = Math.abs(ua - cent) + 0.35 * p; if (mejor && coste >= mejor.coste) { if (k > 1 && Math.abs(ua - ini) + 0.35 * p > mejor.coste) break; continue; } const P = cabe(ua, p); if (P) { mejor = { ua, p, P, coste }; break; } }
  }
  const x = mejor || (() => { const p = u.p || pm; return { ua: ini, p, P: contornoAnc(A, D, ini, l, p) }; })(); return { ...x, choca: !mejor || !!(u.p && !sirve(u.p)), ul, ec: x.ua + l / 2 - ul, coste: mejor ? mejor.coste : 1e4 };
}

/* ---------- Resistencia ---------- */
/* Esfuerzos en el borde soldado para un tiro N: P perpendicular a la barra, T a lo largo y M por el descentrado */
const bordeAnc = (A, D, N) => ({ P: N * A.se, T: N * Math.abs(A.co), M: N * A.se * Math.abs(D.ec) });
/* Garganta que hace falta entre la chapa y la barra, con dos cordones */
function gargantaAnc(A, D, N) { const { P, T, M } = bordeAnc(A, D, N), L = Math.max(10, D.l - 2 * (D.a || 4)), n = P / (2 * L) + 3 * M / (L * L), s = T / (2 * L); return (A.c.k === 'lapa' ? Math.hypot(n, s) : Math.sqrt((2 * n * n + 3 * s * s) / 3)) / (A.fw / Math.sqrt(3)); }
const chapaAnc = (A, D, N) => { const { P, T, M } = bordeAnc(A, D, N), s = P / (D.l * D.t) + 6 * M / (D.l * D.l * D.t), t = T / (D.l * D.t); return { s, t, e: Math.sqrt(s * s + 3 * t * t) / (aceroPl(A.pl, D.t).fy / GM0_AC) }; };
/* Pared de un tubo, redondo o no, bajo una chapa a lo largo de él (EN 1993-1-8, tablas 7.3 y 7.13). l: alto de la chapa; b0: ancho de la cara; tp: grosor de la chapa; n: compresión del tubo, de 0 a 1.
   c1 y c2: de la chapa a los finales del tubo; si están cerca, las líneas de rotura van hasta el borde libre. ML: momento de lado, con una línea de rotura a cada lado de la chapa */
function paredTubo(chs, f, t, l, b0, tp, n, c1 = Infinity, c2 = Infinity) {
  const g = f * t * t / GM5_AC; if (chs) { const kp = Math.max(0.01, 1 - 0.3 * n * (1 + n)), fin = [c1, c2].reduce((s, c) => s * (0.5 + 0.5 * Math.max(0, Math.min(1, c / b0))), 1), NR = 5 * kp * g * (1 + 0.25 * Math.min(4, l / b0)) * fin; return { NR, MR: l * NR * fin, ML: kp * g * l / 2 }; }
  const k = Math.max(0.01, Math.min(1, 1.3 * (1 - n))), R = lineasRotura(g, l, b0, tp, c1, c2); return { NR: k * R.NR, MR: k * R.MR, ML: k * R.ML };
}
/* Placa sujeta por dos bordes a b0, empujada en un alto l y un ancho b. g: fy·t²; c1 y c2: de la zona empujada a los finales de la placa. El momento, que se apoya en los dos extremos, pierde más que la fuerza */
function lineasRotura(g, l, b0, b, c1 = Infinity, c2 = Infinity) {
  const et = l / b0, be = Math.min(0.85, b / b0), ab = 2 * Math.sqrt(1 - be), N0 = 2 * et + 2 * ab, NR = 2 * et + [c1, c2].reduce((s, c) => s + Math.min(ab, 2 * Math.max(0, c) / b0), 0); return { NR: g * NR, MR: g * l * (1 / (2 * et) + 2 / Math.sqrt(1 - be) + et / (1 - be)) * (NR / N0) ** 2, ML: g * l / 2 };
}
/* Pared de la barra bajo la chapa. n: compresión de la barra en esa pared, de 0 a 1 */
function paredAnc(A, D, N, n) {
  const { P, T, M } = bordeAnc(A, D, N), c = A.c, f = A.as.fy, t = c.t, l = D.l;
  if (c.k === 'ala') { const b = l + 5 * (c.tf + c.r), s = (P / b + 6 * M / (b * b)) / t; return { e: s / f * GM0_AC, ref: 'EN 1993-1-8 6.2.6.3', val: `σ = ${_fx(s, 0)} ≤ ${_fx(f / GM0_AC, 0)} MPa en el alma, en ${_fx(b, 0)} mm` }; }
  if (c.k === 'lapa') { const s = P / (l * t) + 6 * M / (l * l * t), ta = T / (l * t), mo = P / l * (t + D.t) / 2, e = Math.sqrt(s * s + 3 * ta * ta) / f * GM0_AC + mo / (t * t / 4 * f / GM0_AC); /* la chapa va montada: su tiro queda a medio grosor del ala y la dobla */ return { e, ref: 'EN 1993-1-1 6.2.1(5)', val: `σ = ${_fx(s, 0)} y τ = ${_fx(ta, 0)} MPa en ${_fx(l, 0)} × ${_fx(t, 1)} mm, y flexión de ${_fx(mo / 1e3, 2)} kN·mm/mm por ir la chapa montada sobre el ala` }; }
  const { NR, MR } = paredTubo(c.k === 'chs', f, t, l, c.b0, D.t, n);
  return { e: P / NR + M / MR, ref: `EN 1993-1-8 tabla ${c.k === 'chs' ? '7.3' : '7.13'}${c.k === 'alma' ? ', por analogía' : ''}`, val: `${_ekN(P)} de ${_ekN(NR)}${M > 1 ? ` y ${_ekNm(M)} de ${_ekNm(MR)}` : ''}`, q: P / l + 6 * M / (l * l), qR: 2 * t * f / Math.sqrt(3) / GM5_AC };
}
/* Todas las comprobaciones de un anclaje. Fz: [{nombre, N, n}] */
function evaluarAnc(A, D, Fz) {
  const { pon, fin, avisos } = _listaCel(), pl = aceroPl(A.pl, D.t), sec = A.b.sec;
  pon('hue', 'Montaje', 'Sitio para montarlo', 'geometría', D.choca ? 9.99 : 0, () => D.choca ? 'la chapa o la horquilla tocan otra barra u otro anclaje: cambia la distancia al nudo, el largo o la barra a la que se suelda, o lleva el tirante a otro nudo' : 'no toca otras barras ni otros anclajes del nudo', '');
  for (const z of Fz) { const N = z.N; if (!(N > 1)) continue;
    if (D.ti === 'hor') {
      const B = bulonAnc(N, D.dp, D.t, D.tm), bR = 1.5 * D.t * D.dp * Math.min(pl.fy, AC_BULON.fy) / GM0_AC, x = D.R - D.d0 / 2, Ra = 2 * D.t * pl.fy / GM0_AC * Math.max(0, x - 2 * D.d0 / 3), c = 'EN 1993-1-8 tabla ';
      pon('bv', 'Bulón', 'Bulón a cortante', c + '3.10', B.V / B.VR, () => `${_ekN(B.V)} por plano ≤ ${_ekN(B.VR)}`, z.nombre); pon('bm', 'Bulón', 'Bulón a flexión', c + '3.10', B.M / B.MR, () => `${_ekNm(B.M)} ≤ ${_ekNm(B.MR)}, con mordazas de ${_fx(D.tm, 0)} mm`, z.nombre); pon('bc', 'Bulón', 'Bulón a cortante y flexión', c + '3.10', B.comb, () => `(${_fx(B.V / B.VR, 2)})² + (${_fx(B.M / B.MR, 2)})² = ${_fx(B.comb, 2)} ≤ 1`, z.nombre);
      pon('ap', 'Chapa', 'Aplastamiento en el agujero', c + '3.10', N / bR, () => `${_ekN(N)} ≤ ${_ekN(bR)}`, z.nombre); pon('ag', 'Chapa', 'Chapa alrededor del agujero', c + '3.9', Ra > 0 ? N / Ra : 9.99, () => `${_ekN(N)} ≤ ${_ekN(Ra)}, con ${_fx(x, 1)} mm del agujero al borde`, z.nombre);
    } else { const R = D.ns * (D.ls - 2 * D.as) * D.as * D.fw, NR = (D.wp - (D.red ? D.d + 2 : 0)) * D.t * pl.fy / GM0_AC; pon('st', 'Soldaduras', 'Tirante a la chapa', 'EN 1993-1-8 4.5.3.3', R > 0 ? N / R : 9.99, () => `${_ekN(N)} ≤ ${_ekN(R)}, con ${D.ns} cordones de ${_fx(D.ls, 0)} mm y garganta de ${_fx(D.as, 1)} mm`, z.nombre); pon('ct', 'Chapa', 'Chapa junto al tirante', 'EN 1993-1-1 6.2.3', N / NR, () => `${_ekN(N)} ≤ ${_ekN(NR)}, con ${_fx(D.wp, 0)} mm de ancho`, z.nombre); }
    const g = gargantaAnc(A, D, N), q = chapaAnc(A, D, N), w = paredAnc(A, D, N, z.n), M = bordeAnc(A, D, N).M;
    pon('sb', 'Soldaduras', `Chapa a ${A.nom}`, 'EN 1993-1-8 4.5.3', g / D.a, () => `hace falta garganta de ${_fx(g, 1)} mm y tiene ${_fx(D.a, 1)}, en dos cordones de ${_fx(D.l, 0)} mm${M > 1 ? `; M = ${_ekNm(M)} por quedar ${_fx(Math.abs(D.ec), 0)} mm descentrada` : ''}`, z.nombre); pon('cb', 'Chapa', 'Chapa junto a la barra', 'EN 1993-1-1 6.2.1(5)', q.e, () => `σ = ${_fx(q.s, 0)} y τ = ${_fx(q.t, 0)} MPa en ${_fx(D.l, 0)} × ${_fx(D.t, 1)} mm`, z.nombre);
    pon('pa', 'Barra', `${{ alma: 'Alma', ala: 'Alma', tubo: 'Pared', chs: 'Pared', lapa: 'Ala' }[A.c.k]} de ${A.nom} bajo la chapa`, w.ref, w.e, () => w.val, z.nombre); const lo = localAnc(A, D, N); if (z.S && lo.M > 1e4) { const [S, q] = z.S(lo.x), T = [...S]; T[4] = Math.abs(S[4]) + lo.M * Math.abs(V.dot(A.w, A.s.e.y)); if (S[4] < 0) T[4] *= -1; T[5] = Math.abs(S[5]) + lo.M * Math.abs(V.dot(A.w, A.s.e.z)); const v = q ? resistenciaCartela(A.dS, q.c, 0, T) : resistencia(A.dS, T); pon('fl', 'Barra', `${A.nom} entre el nudo y la chapa`, 'EN 1993-1-1 6.2.9', v ? v.eta : 0, () => `el tiro añade ${_ekNm(lo.M)} por agarrar a ${_fx(lo.x, 0)} mm del nudo; con lo que ya tiene la barra: N = ${_ekN(T[0])}, My = ${_ekNm(T[4])}, Mz = ${_ekNm(T[5])}`, z.nombre); } if (w.q) pon('pu', 'Barra', `Punzonamiento de ${A.nom}`, w.ref.replace('7.13', '7.13 (punzonamiento)'), w.q / w.qR, () => `${_fx(w.q, 0)} ≤ ${_fx(w.qR, 0)} N/mm`, z.nombre);
  }
  if (!D.red) { const e = ejesLocales(...[A.b.i, A.b.j].map(i => A.m.pos(i)), A.b.giro); if (Math.abs(V.dot(e.y, A.w)) < 0.7) avisos.add(`La chapa de ${A.tir} queda de canto respecto a su anclaje: gírala 90°.`); } else if (D.ti === 'sol') avisos.add(`${A.tir} necesita un tensor en algún punto para poder tensarlo.`);
  if (A.pie) avisos.add('Es un pie de pilar: comprueba que la chapa no coincide con las cartelas de la placa de anclaje.'); return fin();
}
/* Medidas y comprobaciones de un anclaje. puestos: los que ya hay en el nudo */
function dimensionarAnc(A, Fz, u, puestos) {
  const D0 = A.D0, F = A.F, Ne = Math.max(0, ...Fz.map(z => z.N)), am = Math.max(3, Math.floor(1.4 * D0.t) / 2), Ls = u.l ? [u.l] : Array.from({ length: 30 }, (_, i) => multiplo(Math.max(60, D0.ti === 'hor' ? 2 * D0.R : D0.wp), 10) + 20 * i), u0 = inicioAnc(A), ul = (A.c.k === 'lapa' ? A.c.v0 - A.lap / 2 : A.c.v0) * A.co / A.se; let D = null, mejor = null, usa = null;
  const juzga = D => { const g = Math.max(gargantaAnc(A, { ...D, a: 4 }, F), gargantaAnc(A, { ...D, a: 4 }, Ne)); if (!u.a) D.a = Math.min(am, Math.max(3, _mm5(g))); const w = Math.max(...Fz.map(z => { const q = paredAnc(A, D, z.N, z.n); return Math.max(q.e, q.q ? q.q / q.qR : 0); }), 0); return Math.max(g / D.a, chapaAnc(A, D, F).e, w / 0.98); };
  for (const l of Ls) {
    if (!u.l && l < Ls[Ls.length - 1]) { const pre = D && !D.choca && D.ec > 0 ? Math.max(0, D.ec + (l - D.l) / 2) : Math.max(0, u0 + l / 2 - ul); if (juzga({ ...D0, l, a: u.a || 3, ec: pre }) > 1.0001) continue; } /* con este largo no bastaría: no hace falta buscarle sitio */
    const x = colocarAnc(A, D0, u, puestos, l); D = { ...D0, l, ua: x.ua, p: x.p, ec: x.ec, ul: x.ul, choca: !!x.choca, a: u.a || 3, Pp: x.P }; const e = juzga(D) + (D.choca ? 100 : 0); if (!mejor || e < mejor.e - 1e-6) { mejor = { e, D }; usa = x; } if (e <= 1.0001 || (D.choca && mejor.D.choca)) break;
  }
  D = mejor.D; delete A.libre; delete A.ocupa; delete A.cerca; const r = evaluarAnc(A, D, Fz); return { A, D, P: D.Pp, coste: usa.coste, N: Ne, ...r };
}
/* Momento que mete el tiro en la barra entre el nudo y la chapa, y a qué distancia del nudo: la línea del tirante pasa por el nudo y la chapa queda más allá */
const localAnc = (A, D, N) => ({ x: Math.max(0, D.ua), M: N * A.se * Math.max(0, D.ua) });

/* ---------- En el modelo ---------- */
/* Prepara los dos extremos de un tirante: barra a la que se suelda cada chapa y línea entre los dos anclajes */
function prepararTirante(m, b, gen, elige) {
  const E = [0, 1].map(lado => { const id = lado ? b.j : b.i, o = m.pos(id), d = V.norm(V.sub(m.pos(lado ? b.i : b.j), o)), u = ancDe(b, lado) || {}, S = soportesAnc(m, id, d), x = (u.ba && S.L.find(q => q.s.id === u.ba)) || (elige && S.L.find(q => q.s.id === elige.get(b.id + '/' + lado))) || S.L[0]; return { lado, id, o, u, S, x }; }), F = capazTirante(b.sec);
  for (const e of E) { if (!e.x) { e.O = e.o; continue; } const { s, c } = e.x, pl = gen.ac || (ACERO_PLACA[s.b.sec.grado] ? s.b.sec.grado : 'S275'); e.pl = pl; e.D0 = piezasAnc(b.sec, F, e.u, pl); e.O = s.o; if (c.k === 'lapa') e.O = V.add(e.O, V.mul(s.e[c.eje], (c.med + c.f * (c.t + e.D0.t) / 2) / 1000)); }
  for (const e of E) if (!e.x) { const q = E[1 - e.lado]; if (q.x) e.O = V.add(e.o, V.sub(q.O, q.o)); }
  return E.map(e => {
    if (!e.x) return { n: e.id, b: b.id, por: e.S.por }; const q = E[1 - e.lado], { s, c } = e.x, dd = V.sub(q.O, e.O), L = V.len(dd), d = V.mul(dd, 1 / L), co = V.dot(d, s.g), nn = V.sub(d, V.mul(s.g, co)), se = V.len(nn), n = V.mul(nn, 1 / se), z = aceroPl(s.b.sec.grado, c.t), pe = m.nudo(e.id).ap[2] && s.pil && s.g[2] > 0.8, tir = m.nombreBarra(b.id);
    return { b, lado: e.lado, id: e.id, m, s, c, g: s.g, n, w: V.cross(s.g, n), O: e.O, co, se, L: L * 1000, largo: m.largo(s.b) * 600, lap: c.k === 'lapa' ? Math.floor(c.w) : 0, barras: barrasAnc(m, e.id), pie: pe ? m.pos(e.id)[2] || 1e-9 : 0, u: e.u, D0: e.D0, F, pl: e.pl, as: z, fw: _debil(z, aceroPl(e.pl, e.D0.t)).fw, dS: datosAcero(s.b.sec), nom: m.nombreBarra(s.b.id), tir, fuera: e.x.fuera, ops: e.S.L.map(x => ({ id: x.s.id, sec: x.s.b.sec })) };
  });
}
/* En cada ELU: el tiro, la compresión de la pared donde se suelda la chapa y los esfuerzos de la barra a una distancia del nudo, con su cartela si la hay */
function esfuerzosAnc(A, R) {
  const p = A.s.q, f = A.as.fy, b = A.s.b, z = A.m.pieza(b.id); let x0 = 0; for (const q of z.bs) { if (q.id === b.id) break; x0 += A.m.largo(q); } if (A.s.lado) x0 += A.m.largo(b); const car = cartelasCalculo(A.m).get(b.pz);
  return R.casos.filter(c => c.tipo === 'ELU').map(c => {
    const N = Math.max(0, _alNudo(R, A.b, A.lado, c, 0).N), q = N > 1 && ['alma', 'tubo', 'chs'].includes(A.c.k) ? _alNudo(R, b, A.s.lado, c, 0) : null;
    return { nombre: c.nombre, N, n: q ? Math.max(0, Math.min(1, (-q.N / p.A + (A.c.k === 'alma' ? 0 : Math.abs(q.My) / p.Wy + Math.abs(q.Mz) / p.Wz)) / f)) : 0, S: x => { const k = car ? cartelaEn(car, x0 + (A.s.lado ? -1 : 1) * x / 1000) : null; return [esfuerzoA(R, b, A.s.lado, c, x / 1000), k && k.q]; } };
  });
}
/* Primero los que van a los pilares y, en cada barra, los más tumbados: caben más cerca del nudo */
const ordenAnc = (a, b) => b.s.pil - a.s.pil || a.s.id - b.s.id || a.se - b.se || a.b.id - b.b.id;
function ponerAnc(r, puestos) { r.X = [...puntosPlano(r.A, r.P).map(q => enAnc(r.A, ...q)), ...puntosCuerpo(r.A, r.D, r.D.p)]; puestos.push(r); }
const repartirAnc = l => l.forEach(A => { A.par = l.some(x => x !== A && x.s.id === A.s.id && V.dot(x.n, A.n) > 0.9 && V.dot(x.g, A.g) < -0.99); });
/* Lo que decide el sitio de un anclaje. Con ello se recuerdan los que ya se buscaron, para que cambiar otra parte de la estructura no obligue a repetirlos */
const claveAnc = A => JSON.stringify([A.b.id, A.lado, A.b.sec, A.s.id, A.O, A.g, A.n, A.L, A.largo, A.lap, A.pie, A.c, A.u, A.F, A.pl, A.ops.map(o => o.id), A.barras.map(s => [s.b.id, s.b.sec, s.o, s.g, s.e.y, s.c, s.sigue]), A.barras.losa]), _elegidas = new Map(), _colocados = new Map();
/* A qué barra va cada extremo cuando hay varias posibles: la que deja la chapa más cerca del nudo y sufre menos por ella. No depende del cálculo, para que no cambie con las cargas */
function elegirSoportes(m, gen) {
  const k = 'ancSop'; if (m._memo && m._memo.has(k)) return m._memo.get(k); const R = new Map(), por = new Map();
  for (const b of m.barras) if (esTirante(b.sec) && m.largo(b) > TOL) for (const A of prepararTirante(m, b, gen, null)) if (!A.por) { if (!por.has(A.id)) por.set(A.id, []); por.get(A.id).push(A); }
  for (const l of por.values()) { l.sort(ordenAnc); repartirAnc(l); const cl = l.map(claveAnc).join(), ya = _elegidas.get(cl); if (ya) { l.forEach((A, i) => R.set(A.b.id + '/' + A.lado, ya[i])); continue; } if (_elegidas.size > 3000) _elegidas.clear(); const puestos = []; l.pil = barrasAnc(m, l[0].id).some(s => s.pil); for (const A of l) {
  let w = null; for (const o of A.u.ba ? [A.s.id] : A.ops.slice(0, 3).map(x => x.id)) {
      const B = o === A.s.id ? A : prepararTirante(m, A.b, gen, new Map([[A.b.id + '/' + A.lado, o]]))[A.lado], r = dimensionarAnc(B, [], B.u, puestos), pe = paredAnc(B, r.D, B.F, 0).e, M = localAnc(B, r.D, B.F).M, W = Math.min(...[B.dS.Wely, B.dS.Welz].map((x, i) => x / Math.max(1e-3, Math.abs(V.dot(B.w, i ? B.s.e.z : B.s.e.y))))), nota = M / (W * B.dS.fy) + r.coste / 1500 + 1 - (B.c.cs || 1) + 0.25 * Math.min(1, pe) + 0.8 * Math.max(0, pe - 1) + (B.fuera ? 0.6 : l.pil && !B.s.pil ? 0.3 : 0) + 0.35 * (1 - B.s.A / Math.max(...B.barras.filter(s => B.ops.some(q => q.id === s.id)).map(s => s.A)));
      if (!w || nota < w.nota - 1e-9) w = { nota, r }; if (nota < 0.2) break;
  } R.set(A.b.id + '/' + A.lado, w.r.A.s.id); ponerAnc(w.r, puestos); } _elegidas.set(cl, l.map(A => R.get(A.b.id + '/' + A.lado)));
  } if (m._memo) m._memo.set(k, R); return R;
}
/* Anclajes de todos los tirantes, agrupados por nudo. Sin R, solo sus medidas */
function comprobarAnclajes(m, R) {
  const g = m._memo && m._memo.get('anc'); if (g && g.R === R) return g.v; const gen = validarUni(m.uni), por = new Map(), otras = [], de = new Map(), elige = elegirSoportes(m, gen);
  for (const b of m.barras) if (esTirante(b.sec) && m.largo(b) > TOL) for (const A of prepararTirante(m, b, gen, elige)) { if (A.por) { otras.push(A); continue; } if (!por.has(A.id)) por.set(A.id, []); por.get(A.id).push(A); }
  const lista = [...por].sort((a, b) => a[0] - b[0]).map(([id, l]) => {
    const puestos = []; repartirAnc(l); let cl = ''; for (const A of l.sort(ordenAnc)) {
      cl += claveAnc(A); let r; if (R) r = dimensionarAnc(A, esfuerzosAnc(A, R), A.u, puestos); else if (_colocados.has(cl)) { const D = { ..._colocados.get(cl) }; r = { A, D, P: D.Pp, ...evaluarAnc(A, D, []) }; } else { r = dimensionarAnc(A, [], A.u, puestos); if (_colocados.size > 3000) _colocados.clear(); _colocados.set(cl, { ...r.D }); } ponerAnc(r, puestos); de.set(A.b.id + '/' + A.lado, r); }
    const w = puestos.reduce((a, b) => (!a.cumple === !b.cumple ? b.eta > a.eta : !b.cumple) ? b : a), h = [...l[0].s.g]; h[2] = 0; const zc = V.len(h) > 0.2 ? V.norm(h) : V.norm([l[0].n[0], l[0].n[1], 0].some(Boolean) ? [-l[0].n[1], l[0].n[0], 0] : [1, 0, 0]);
    return { id, J: { anc: true, id, O: m.pos(id), zc, up: [0, 0, 1], yc: V.cross([0, 0, 1], zc), fr: -1 }, L: puestos, eta: w.eta, cumple: puestos.every(r => r.cumple), manda: w.manda, peor: w, zonas: {}, avisos: [...new Set(puestos.flatMap(r => r.avisos))], sin: !R };
  });
  const v = { lista, otras, de, R }; if (m._memo) m._memo.set('anc', { R, v }); return v;
}
/* Los últimos anclajes calculados de este modelo o, si no hay, solo con sus medidas */
const anclajesDe = m => { if (typeof resAnclajes === 'function' && m === M) { const v = resAnclajes(); if (v) return v; } const g = m._memo && m._memo.get('anc'); return g ? g.v : comprobarAnclajes(m, null); };
/* Anclajes iguales: mismo tirante, misma barra y mismo ángulo */
const firmaAnc = r => JSON.stringify([r.A.b.sec, r.A.s.b.sec, r.A.c.k, Math.round(r.A.c.v0), Math.round(r.A.co * 50), !!r.A.pie]);
/* Cara de la chapa sobre la que se suelda una pletina: la misma en sus dos extremos */
const ladoTirante = A => V.dot(A.w, [0.31, 0.53, 0.79]) < 0 ? -1 : 1;
/* Punto donde acaba el tirante dibujado: dentro del casquillo o al comienzo de su solape */
function finTirante(r) { const { A, D } = r, x = D.p + (D.ti === 'hor' ? D.xf - D.d : 0), w = D.red ? 0 : (D.t + A.b.sec.t) / 2 * ladoTirante(A); return enAnc(A, x * A.co, x * A.se, w); }
const extremosTirante = (v, m, b) => [0, 1].map(k => { const r = v.de.get(b.id + '/' + k); return r ? finTirante(r) : V.add(m.pos(k ? b.j : b.i), (q => q ? V.sub(q.A.O, m.pos(q.A.id)) : [0, 0, 0])(v.de.get(b.id + '/' + (1 - k)))); });
const COL_ANC = { chapa: [0.80, 0.56, 0.26], mordaza: [0.50, 0.58, 0.66], cuello: [0.50, 0.58, 0.66], casquillo: [0.50, 0.58, 0.66], bulon: [0.20, 0.24, 0.30] };
/* Color de un anclaje según lo que se aprovecha: rojo si no cumple, ámbar por encima del 90 % */
const colorAnc = (r, tipo, sin) => sin || tipo === 'bulon' ? COL_ANC[tipo] : !r.cumple ? [0.90, 0.42, 0.37] : r.eta > 0.9 ? [0.95, 0.74, 0.30] : COL_ANC[tipo];
/* Cordones de un anclaje: {p0, p1, u, v, a}, con un lado según u y el otro según v */
function cordonesAnc(r) {
  const { A, D } = r, t = D.t / 2, L = [], pon = (a, b, u, v, g) => L.push({ p0: a, p1: b, u, v, a: g }), no = V.mul(A.n, -1); if (A.c.k === 'lapa') { const s = Math.sign(V.dot(A.w, A.s.e[A.c.eje]) * A.c.f) || 1, vb = A.c.v0 - A.lap; pon(enAnc(A, D.ua, vb, -s * t), enAnc(A, D.ua + D.l, vb, -s * t), no, V.mul(A.w, s), D.a); pon(enAnc(A, D.ua, A.c.v0, -s * t), enAnc(A, D.ua + D.l, A.c.v0, -s * t), A.n, V.mul(A.w, -s), D.a); }
  else for (const s of [1, -1]) pon(enAnc(A, D.ua, A.c.v0, s * t), enAnc(A, D.ua + D.l, A.c.v0, s * t), V.mul(A.w, s), A.n, D.a);
  if (D.ti === 'sol') { const nor = V.sub(V.mul(A.n, A.co), V.mul(A.g, A.se)), en = (x, y, w) => enAnc(A, x * A.co - y * A.se, x * A.se + y * A.co, w), lados = D.red ? [1, -1] : [ladoTirante(A)]; for (const w of lados) for (const y of [1, -1]) pon(en(D.p, y * D.d / 2, w * t), en(D.p + D.ls, y * D.d / 2, w * t), V.mul(nor, y), V.mul(A.w, w), D.as); } return L;
}
/* Sólidos de un anclaje, en metros: prismas de base convexa B llevados hasta B + h */
function solidosAnc(r) {
  const { A, D, P } = r, S = [], W = (l, w0, h, tipo) => S.push({ tipo, B: l.map(([u, v]) => enAnc(A, u, v, w0)), h: V.mul(A.w, h / 1000) }), en = (x, y) => [(D.p + x) * A.co - y * A.se, (D.p + x) * A.se + y * A.co]; W(P, -D.t / 2, D.t, 'chapa'); if (D.ti !== 'hor') return S;
  const cir = (R, n = 16) => Array.from({ length: n }, (_, i) => en(R * Math.cos(2 * Math.PI * i / n), R * Math.sin(2 * Math.PI * i / n))), cu = D.xc + 0.8 * D.d, mz = envolvente([...cir(D.Rh), en(cu, -D.db / 2), en(cu, D.db / 2)]), z = D.t / 2 + JUEGO_ANC; for (const s of [1, -1]) W(mz, s > 0 ? z : -z - D.tm, D.tm, 'mordaza');
  W([en(D.xc, -D.db / 2), en(D.xc, D.db / 2), en(cu, D.db / 2), en(cu, -D.db / 2)], -z, 2 * z, 'cuello'); W(cir(D.dp / 2, 12), -D.th / 2 - 4, D.th + 8, 'bulon');
  const eje = V.add(V.mul(A.g, A.co), V.mul(A.n, A.se)), nor = V.sub(V.mul(A.n, A.co), V.mul(A.g, A.se)), c = enAnc(A, ...en(cu, 0)); S.push({ tipo: 'casquillo', B: Array.from({ length: 12 }, (_, i) => V.add(c, V.add(V.mul(nor, D.db / 2000 * Math.cos(i * Math.PI / 6)), V.mul(A.w, D.db / 2000 * Math.sin(i * Math.PI / 6))))), h: V.mul(eje, (D.xf - cu) / 1000) }); return S;
}
