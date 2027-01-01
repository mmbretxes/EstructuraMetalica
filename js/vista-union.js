/* Vista 3D de un nudo: el pilar, si lo hay, y las barras que llegan, recortados, con sus chapas y sus cordones a tamaño real */
'use strict';

const CHAPA_3D = [0.80, 0.56, 0.26], SOLD_3D = [0.12, 0.15, 0.19], GRIS_3D = [0.74, 0.78, 0.82];
/* Color de una pieza según lo que se aprovecha: rojo si no cumple, ámbar por encima del 90 % */
function colorZona3D(r, zonas, base) { const e = r.sin ? 0 : Math.max(0, ...zonas.map(k => r.zonas[k] || 0)); return e > 1.0001 ? [0.90, 0.42, 0.37] : e > 0.9 ? [0.95, 0.74, 0.30] : base; }

/* Piezas básicas de la malla de un nudo, en metros: triángulos y aristas (posición, normal, color), con la lista de chapas y cordones */
function mallador(r) {
  const { J } = r, k = 1e-3, T = [], A = [], rot = [], dirs = [], cordones = [], chapas = [];
  const P = (x, t, y) => V.add(J.O, V.add(V.add(V.mul(J.zc, x * k), V.mul(J.up, t * k)), V.mul(J.yc, y * k)));
  const tri = (a, b, c, n, col) => T.push(...a, ...n, ...col, ...b, ...n, ...col, ...c, ...n, ...col), arista = (a, b, n, col) => A.push(...a, ...n, ...col, ...b, ...n, ...col);
  // prisma de base plana y convexa B, llevada hasta B + h
  const prisma = (B, h, col) => {
    const N = B.length, G = V.add(V.mul(B.reduce(V.add), 1 / N), V.mul(h, 0.5)), H = B.map(p => V.add(p, h)), osc = V.mul(col, 0.5);
    const cara = L => { let n = V.norm(V.cross(V.sub(L[1], L[0]), V.sub(L[2], L[1]))); if (V.dot(n, V.sub(L[0], G)) < 0) n = V.mul(n, -1); for (let i = 1; i < L.length - 1; i++) tri(L[0], L[i], L[i + 1], n, col); L.forEach((p, i) => arista(p, L[(i + 1) % L.length], n, osc)); };
    cara(B); cara(H); B.forEach((p, i) => { const j = (i + 1) % N; cara([p, B[j], H[j], H[i]]); });
  };
  const chapa = (tipo, B, h, zonas) => { prisma(B, h, colorZona3D(r, zonas, CHAPA_3D)); chapas.push({ tipo, B, h }); };
  // cordón en ángulo de p0 a p1: garganta a, con un lado según u y el otro según v
  const cordon = (tipo, p0, p1, u, v, a) => { const l = V.len(V.sub(p1, p0)), w = a * Math.SQRT2 * k; if (l < 1e-4 || !(a > 0)) return; prisma([p0, V.add(p0, V.mul(u, w)), V.add(p0, V.mul(v, w))], V.sub(p1, p0), SOLD_3D); cordones.push({ tipo, l: l / k, a }); };
  const barra = (...x) => mallaBarra(tri, arista, ...x);
  return { T, A, rot, dirs, cordones, chapas, P, prisma, chapa, cordon, barra };
}
/* Barras de un nudo que no se comprueban en él, en gris */
/* Uniones articuladas de un nudo, como estén calculadas, y sus extremos de viga: 'barra/lado' → {p, n, q, quita} */
function articuladasDe(m, id) { const g = m._memo && m._memo.get('art'); return (g ? g.v : comprobarArticuladas(m, null)).de.get(id) || []; }
function restoNudo(m, J, { rot, dirs, barra, prisma }, hechas, alcance, vista, anota, titulo, color = () => GRIS_3D) {
  const O = J.O, ent = new Map([...articuladasDe(m, J.id).flatMap(r => r.J.v.map((v, i) => [v.b.id + '/' + v.lado, extremoVig(r.J, r.D, i)])), ...(J.extremos || [])]), cor = (c, k) => (c && ent.get(k)) || c;
  for (const b of m.barras) {
    if ((b.i !== J.id && b.j !== J.id) || hechas.has(b.id) || m.largo(b) < TOL) continue; const z = m.pieza(b.id), ti = esTirante(b.sec) ? extremosTirante(anclajesDe(m), m, b) : null, e = ti ? ejesLocales(ti[0], ti[1], b.giro) : ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), s = b.i === J.id ? 1 : -1, c = Math.min(alcance, m.largo(b)); let fin = null; dirs.push(V.mul(e.x, s)); anota(b); if (!vista(b)) continue;
    if (ti && J.anc === undefined) { const r = anclajesDe(m).de.get(b.id + '/' + (s > 0 ? 0 : 1)); if (r) for (const q of solidosAnc(r)) prisma(q.B, q.h, GRIS_3D); }
    for (const tz of ti ? [{ a: ti[0], b: ti[1], ci: null, cj: null }] : trozosBarra(m, z)) {
      const L = V.dot(V.sub(tz.b, tz.a), e.x), so = V.dot(V.sub(O, tz.a), e.x), x0 = s > 0 ? so : so - c, x1 = s > 0 ? so + c : so, s0 = x0 < 1e-6 ? 0 : x0, s1 = x1 > L - 1e-6 ? L : x1; if (s1 - s0 < 1e-3) continue; const nudo = ti ? 'dibujo' : '', en = x => V.add(tz.a, V.mul(e.x, x));
      barra(b.sec, e, en(s0), en(s1), s0 === 0 ? cor(tz.ci, tz.ki) : null, s1 === L ? cor(tz.cj, tz.kj) : null, s0 === 0 ? 'real' : s > 0 ? nudo : 'dibujo', s1 === L ? 'real' : s < 0 ? nudo : 'dibujo', () => color(b)); /* si la barra pasa, su otra mitad sigue desde el nudo */ fin = en(s > 0 ? s1 : s0);
    }
    if (fin) { const h = propiedades(b.sec).h / 2000; rot.push({ p: V.add(fin, V.mul(e.z, h * (e.z[2] < 0 ? -1 : 1))), q: V.sub(fin, V.mul(e.z, h * (e.z[2] < 0 ? -1 : 1))), t: titulo(b), gris: J.anc && J.act ? b.id !== J.act : color(b) === GRIS_3D }); }
  }
}
/* Malla del nudo en metros: triángulos y aristas (posición, normal, color), rótulos de las barras, direcciones de las que llegan y lista de chapas y cordones. fuera: barras completas que no se dibujan, para ver lo que tapan */
function mallaUnion(r, m, fuera = new Set()) {
  const { J, D } = r, q = J.d.q, k = 1e-3, { T, A, rot, dirs, cordones, chapas, P, prisma, chapa, cordon, barra } = mallador(r), G3 = { rot, dirs, barra, prisma };
  /* --- recorte --- */
  const todas = todasUnion(J), tm = Math.max(...todas.map(v => v.sup)), tb = Math.min(...todas.map(v => v.inf)), hm = tm - tb, vuelo = Math.max(0.8 * hm, 150), hw2 = q.h / 2 - q.tf, tw2 = q.tw / 2, O = J.O, desf = encuentros(m).desf, hechas = new Set([J.ab, J.ar].filter(Boolean).map(b => b.id));
  const titulo = b => `B${m.pieza(b.id).id} · ${nombreSeccion(b.sec)}`, vista = b => !fuera.has(m.pieza(b.id).id), barras = new Map(), anota = b => { const i = m.pieza(b.id).id; barras.set(i, 'B' + i); }; if (J.base && !J.emp) barras.set(m.pieza(J.base.id).id, `Pilar B${m.pieza(J.base.id).id}`);
  /* --- pilar: se separa el tramo entre las alas de las vigas para darle su color --- */
  const zAla = s => ['ppan', ...J.vigas.flatMap((v, i) => v.s === s ? ['ala-sup' + i, 'ala-inf' + i] : [])], zAlma = ['panel', ...J.vigas.flatMap((v, i) => ['alma-sup' + i, 'alma-inf' + i]), ...J.alma.flatMap((v, i) => ['pcar-sup' + i, 'pcar-inf' + i])];
  for (const id of new Set([...hechas].map(i => m.pieza(i).id))) {
    const z = m.pieza(id), b = z.bs[0], sec = b.sec, e = ejesLocales(m.pos(z.i), m.pos(z.j), b.giro), base = colorSeccion(sec), g = Math.sign(V.dot(e.x, J.up)), ez = Math.sign(V.dot(e.z, J.zc)) || 1, Q = FAM_I.includes(sec.tipo) && !sec.doble ? datosAcero(sec).q : null, zf = Q ? (Q.h / 2 - Q.tf) * k - 1e-6 : 1e9; const baja = !!J.ab && z.bs.some(x => x.id === J.ab.id); let pie = null;
    if (!barras.has(id)) barras.set(id, `Pilar B${id}`); if (fuera.has(id)) continue;
    for (const tz of trozosBarra(m, z)) {
      const L = V.dot(V.sub(tz.b, tz.a), e.x), so = V.dot(V.sub(O, tz.a), e.x), lim = [tb - 0.75 * hm, tm + 0.55 * hm].map(t => so + g * t * k).sort((a, c) => a - c), s0 = Math.max(0, lim[0]), s1 = Math.min(L, lim[1]); if (s1 - s0 < 1e-3) continue;
      const cor = [s0, ...[tb, tm].map(t => so + g * t * k).sort((a, c) => a - c).filter(s => s > s0 + 0.02 && s < s1 - 0.02), s1], en = s => V.add(tz.a, V.mul(e.x, s));
      for (let i = 0; i < cor.length - 1; i++) {
        const t = g * ((cor[i] + cor[i + 1]) / 2 - so) / k, medio = t > tb && t < tm, pri = !i, ult = i === cor.length - 2;
        barra(sec, e, en(cor[i]), en(cor[i + 1]), pri && s0 === 0 ? tz.ci : null, ult && s1 === L ? tz.cj : null, pri ? (s0 === 0 ? 'real' : 'dibujo') : '', ult ? (s1 === L ? 'real' : 'dibujo') : '', p => !medio ? base : Math.abs(p[1]) >= zf ? colorZona3D(r, zAla(Math.sign(p[1]) * ez), base) : p[0] || p[1] ? colorZona3D(r, zAlma, base) : base);
      }
      const s = (g > 0) === baja ? s0 : s1, t = g * (s - so) * (baja ? -1 : 1); if (!pie || t > pie.t) pie = { t, p: en(s) }; // extremo libre del pilar, para su rótulo
    }
    if (pie) rot.push({ p: pie.p, t: titulo(b), pilar: baja ? 1 : -1 });
  }
  /* --- vigas que se comprueban: su extremo va a la cara del ala o del alma, o al borde de la chapa --- */
  const viga = (v, ini, n, zonas, sigue = {}) => { // sigue: {q, quita}, si entra entallada más allá de ini
    const b = v.b, e = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), s = v.lado ? -1 : 1, S = V.add(O, desf.get(b.id) || [0, 0, 0]), lar = v.ca ? v.ca.luz * k : m.largo(b), c = Math.min((v.al ? q.b / 2 + vuelo : q.h / 2 + Math.max(vuelo, v.ca ? 1.15 * v.ca.L * v.co : 0)) * k / v.co, lar), F = V.add(S, V.mul(e.x, s * c)), plano = { p: V.add(O, V.mul(n, v.s * ini * k)), n, ...sigue }, base = colorSeccion(b.sec), zf = (v.d.q.h / 2 - v.d.q.tf) * k - 1e-6, sz = Math.sign(V.dot(e.z, J.up)) || 1, f = c < lar - 1e-6 ? 'dibujo' : 'real';
    const color = p => Math.abs(p[1]) >= zf ? colorZona3D(r, zonas[p[1] * sz > 0 ? 'sup' : 'inf'], base) : p[0] || p[1] ? colorZona3D(r, zonas.alma, base) : base; hechas.add(b.id); dirs.push(V.mul(e.x, s)); anota(b); if (!vista(b)) return; rot.push({ p: V.add(F, V.mul(J.up, v.d.q.h / 2 * k)), q: V.sub(F, V.mul(J.up, v.d.q.h / 2 * k)), t: titulo(b) });
    if (s > 0) barra(b.sec, e, S, F, plano, null, 'real', f, color); else barra(b.sec, e, F, S, null, plano, f, 'real', color);
  };
  J.vigas.forEach((v, i) => {
    const w = D.v[i], p = v.d.q, te = D.te && D.te[i], tp = te ? te.tp : D.me ? D.tm / 2 : 0, x = v.s * (q.h / 2 + tp), u = V.norm(V.add(V.mul(J.zc, v.s), V.mul(J.up, v.tan))), y0 = Math.max(v.xo - p.b / 2, te ? v.xo - te.b / 2 : J.emp ? -1e9 : -q.b / 2), y1 = Math.min(v.xo + p.b / 2, te ? v.xo + te.b / 2 : J.emp ? 1e9 : q.b / 2);
    const ca = v.ca, sup = v.sup + v.tan * tp, inf0 = v.inf0 + v.tan * tp, inf = v.inf + (ca ? ca.tani : v.tan) * tp, u2 = ca ? V.norm(V.add(V.mul(J.zc, v.s), V.mul(J.up, ca.tani))) : u;
    viga(v, q.h / 2 + tp, J.zc, { sup: ['viga-sup' + i, 'sol-sup' + i, 'cvig' + i], inf: ca ? ['cvig' + i] : ['viga-inf' + i, 'sol-inf' + i], alma: ['solv' + i, 'cpun' + i] });
    for (const [t, g, tv, af, ux, r0] of [[sup, 1, v.tf, w.af, u, p.tw / 2 + p.r], ca ? [inf, -1, v.tfi, w.afi, u2, ca.tw / 2] : [inf, -1, v.tf, w.af, u, p.tw / 2 + p.r]]) {
      const ti = t - g * tv, arr = V.mul(J.up, g), aba = V.mul(J.up, -g);
      if (D.sa) { const a = Math.min(t, ti) - 1, h = tv + 2; prisma([P(x, a, y0), P(x, a, y1), P(x, a + h, y1), P(x, a + h, y0)], V.mul(ux, 4 * k), SOLD_3D); cordones.push({ tipo: 'ala-tope', l: y1 - y0, a: 0 }); continue; }
      cordon('ala', P(x, t, y0), P(x, t, y1), ux, arr, af); cordon('ala', P(x, ti, y0), P(x, ti, v.xo - r0), ux, aba, af); cordon('ala', P(x, ti, v.xo + r0), P(x, ti, y1), ux, aba, af);
    }
    for (const h of [-1, 1]) cordon('alma', P(x, inf0 + v.tf + p.r, v.xo + h * p.tw / 2), P(x, sup - v.tf - p.r, v.xo + h * p.tw / 2), V.mul(J.zc, v.s), V.mul(J.yc, h), w.aw);
    if (J.emp && !w.aw) { prisma([[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([h, z]) => P(x, z ? sup - v.tf : inf0 + v.tf, v.xo + h * (p.tw / 2 + 1))), V.mul(u, 4 * k), SOLD_3D); cordones.push({ tipo: 'alma-tope', l: v.sup - v.inf0 - 2 * v.tf, a: 0 }); }
    if (!ca) return;
    // cartela: alma y ala, con sus cordones contra el pilar, la viga y entre sí; el ala de la viga que queda en medio se suelda como el alma
    const ct = contornoCartela(v, w.rp ? w.trp : 0), en = (c, y) => P(v.s * (q.h / 2 + c[0]), c[1], y), base = colorSeccion(v.b.sec), ver = vista(v.b), [sAlma, sAla] = ct.alma ? solidosCartela(J, v) : [null, solidosCartela(J, v)[0]], ab = V.mul(J.up, -1), nv = V.mul(V.norm(V.sub(J.up, V.mul(u, V.dot(J.up, u)))), -1), na = V.norm(V.sub(J.up, V.mul(u2, V.dot(J.up, u2))));
    if (ver) { if (sAlma) prisma(sAlma.B, sAlma.h, colorZona3D(r, ['calm' + i], base)); prisma(sAla.B, sAla.h, colorZona3D(r, ['viga-inf' + i, 'sol-inf' + i], base)); }
    for (const h of [-1, 1]) { const yw = v.xo + h * ca.tw / 2, ht = V.mul(J.yc, h); cordon('ala-media', P(x, inf0, yw), P(x, inf0, h > 0 ? y1 : y0), u, ab, w.aw); cordon('ala-media', P(x, inf0 + v.tf, v.xo + h * (p.tw / 2 + p.r)), P(x, inf0 + v.tf, h > 0 ? y1 : y0), u, J.up, w.aw); if (!ct.alma) continue; const [c0, c1, c2] = ct.alma; cordon('alma', P(x, c0[1] + ca.tani * tp, yw), P(x, c2[1] + v.tan * tp, yw), V.mul(J.zc, v.s), ht, w.aw); cordon('cartela-viga', en(c2, yw), en(c1, yw), nv, ht, ca.al); cordon('cartela-ala', en(c0, yw), en(c1, yw), na, ht, ca.al); }
    { const g = ct.ala[1], [y2, y3] = [v.xo - ca.b / 2, v.xo + ca.b / 2]; cordon('punta', en(g, y2), en(g, y3), u, V.mul(u2, -1), w.apu * 0.7); }
    if (ct.ch) for (const h of [-1, 1]) { const B = ct.ch.map(c => en(c, v.xo + h * p.tw / 2)), l = V.mul(J.yc, h * (p.b - p.tw) / 2 * k); chapa('punta', B, l, ['cpun' + i]); for (const [a, b2, s] of [[0, 3, -1], [1, 2, 1]]) { const w2 = V.mul(u, s); cordon('chapa-punta', B[a], B[b2], w2, V.mul(J.yc, h), w.arp); for (const [n, d] of [[B[a], V.mul(nv, -1)], [B[b2], nv]]) cordon('chapa-punta', n, V.add(n, l), w2, d, w.arp); } }
  });
  if (D.me) { const { o, a, b, c } = chapaMedia(r); chapa('media', [o, V.add(o, a), V.add(V.add(o, a), b), V.add(o, b)], c, ['med']); }
  for (const x of solidosTesta(r)) if (vista(J.vigas[x.i].b)) { if (x.tipo === 'testa') chapa('testa', x.B, x.h, ['tes' + x.i]); else prisma(x.B, x.h, COL_VIG.tornillo); }
  J.alma.forEach((v, i) => {
    const w = D.w[i], p = v.d.q, a0 = tw2 + (D.wp > 1 || (D.wp && v.s > 0) ? D.wt : 0), lib = hw2 - q.r, x0 = Math.max(v.xo - p.b / 2, -lib), x1 = Math.min(v.xo + p.b / 2, lib), cabe = Math.abs(v.xo) + p.b / 2 <= hw2, r0 = p.tw / 2 + p.r, borde = Math.max(a0, tw2 + D.bst), hay = [D.rs, D.ri], u = V.norm(V.add(V.mul(J.yc, v.s), V.mul(J.up, v.tan)));
    const ini = Math.max(D.rs || D.ri ? borde : a0, cabe ? 0 : q.b / 2 + 2), en = (y, t) => t + v.tan * (y - tw2), quita = [];
    // entre el alma del pilar y el borde de la chapa la viga sigue sin las alas que ya tienen chapa a su altura, y con las demás recortadas a lo que cabe entre las del pilar
    if (ini > a0 + 0.5) { const en2 = (x, t) => P(x, en(ini, t), v.s * ini); if (hay[0]) quita.push({ p: en2(v.xo, v.sup - v.tf), d: J.up }); if (hay[1]) quita.push({ p: en2(v.xo, v.inf + v.tf), d: V.mul(J.up, -1) }); if (x0 > v.xo - p.b / 2) quita.push({ p: en2(x0, v.sup), d: V.mul(J.zc, -1) }); if (x1 < v.xo + p.b / 2) quita.push({ p: en2(x1, v.sup), d: J.zc }); }
    viga(v, ini, J.yc, { sup: ['pala-sup' + i], inf: ['pala-inf' + i], alma: ['psolv' + i] }, quita.length ? { q: P(0, 0, v.s * a0), quita } : {});
    for (const [a, z, t, g] of [[0, 'sup', v.sup, 1], [1, 'inf', v.inf, -1]]) {
      const ti = t - g * v.tf; if (hay[a]) { const c = Math.min(en(borde, t), en(borde, ti)) - 1; prisma([P(v.xo - p.b / 2, c, v.s * (borde - 1)), P(v.xo + p.b / 2, c, v.s * (borde - 1)), P(v.xo + p.b / 2, c + v.tf + 2, v.s * (borde - 1)), P(v.xo - p.b / 2, c + v.tf + 2, v.s * (borde - 1))], V.mul(u, 5 * k), SOLD_3D); cordones.push({ tipo: 'pala-tope', l: p.b, a: 0 }); continue; }
      const y = v.s * a0, arr = V.mul(J.up, g), aba = V.mul(J.up, -g), T0 = en(a0, t), T1 = en(a0, ti);
      cordon('pala', P(x0, T0, y), P(x1, T0, y), u, arr, w.af); cordon('pala', P(x0, T1, y), P(v.xo - r0, T1, y), u, aba, w.af); cordon('pala', P(v.xo + r0, T1, y), P(x1, T1, y), u, aba, w.af);
    }
    for (const h of [-1, 1]) cordon('palma', P(v.xo + h * p.tw / 2, v.inf + v.tf + p.r, v.s * a0), P(v.xo + h * p.tw / 2, v.sup - v.tf - p.r, v.s * a0), V.mul(J.yc, v.s), V.mul(J.zc, h), w.aw);
  });
  for (const x of articuladasDe(m, J.id)) if (x.J.v.some(v => vista(v.b))) for (const p of solidosVig(x)) prisma(p.B, p.h, COL_VIG[p.tipo]);
  restoNudo(m, J, G3, hechas, (Math.hypot(q.h, q.b) / 2 + vuelo) * k, vista, anota, titulo); // lo demás que llega al nudo, en gris: no se comprueba aquí
  /* --- chapas y sus cordones --- */
  const refz = todas.reduce((a, b) => b.z > a.z ? b : a), tc = (refz.sup + refz.inf) / 2, arrW = Math.min(D.lsw / 2, J.fin(0) - tc), conW = g => D.wp > 1 || (D.wp && g > 0);
  for (const n of nivelesUnion(J, D)) for (const g of [1, -1]) {
    const t = x => n.t - n.tan * (q.h / 2 - n.s * x), c = D.cl, y1 = g * (tw2 + D.bst), w = tw2 + (conW(g) && Math.abs(n.t - tc) < D.lsw / 2 ? D.wt : 0), yw = g * Math.max(w, tw2 + c);
    chapa('continuidad', [[-hw2 + c, g * tw2], [hw2 - c, g * tw2], [hw2, g * (tw2 + c)], [hw2, y1], [-hw2, y1], [-hw2, g * (tw2 + c)]].map(([x, y]) => P(x, t(x) - D.tr / 2, y)), V.mul(J.up, D.tr * k), ['cont-' + n.a]);
    for (const h of [1, -1]) {
      const tt = x => t(x) + h * D.tr / 2, v = V.mul(J.up, h); if (h > 0 && J.fin(0) - tt(0) < D.ar) continue; // en cabeza, la cara de arriba queda enrasada con el pilar
      cordon('chapa-alma', P(-hw2 + c, tt(-hw2 + c), g * w), P(hw2 - c, tt(hw2 - c), g * w), v, V.mul(J.yc, g), D.ar); for (const f of [1, -1]) cordon('chapa-ala', P(f * hw2, tt(f * hw2), yw), P(f * hw2, tt(f * hw2), y1), v, V.mul(J.zc, -f), D.ar);
    }
  }
  if (D.dg) {
    const [a, b] = diagonalUnion(J, r.vigas.filter(v => !v.perp).reduce((x, v) => Math.abs(v.M) > Math.abs(x) ? v.M : x, 0)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1] * D.dt / 2, d[0] * D.dt / 2], c = Math.min(1.5 * D.cl, l / 4);
    for (const g of [1, -1]) { chapa('diagonal', [[-1, a], [-1, b], [1, b], [1, a]].map(([s, z]) => P(z[0] + s * n[0], z[1] + s * n[1], g * tw2)), V.mul(J.yc, g * D.bst * k), []); for (const s of [1, -1]) { const N = V.norm(V.add(V.mul(J.zc, s * n[0]), V.mul(J.up, s * n[1]))); cordon('diagonal', P(a[0] + d[0] * c + s * n[0], a[1] + d[1] * c + s * n[1], g * tw2), P(b[0] - d[0] * c + s * n[0], b[1] - d[1] * c + s * n[1], g * tw2), N, V.mul(J.yc, g), D.ad); } }
  }
  if (D.wp) for (const g of D.wp > 1 ? [1, -1] : [1]) {
    const t0 = tc - D.lsw / 2, t1 = tc + arrW, x = D.bs / 2, y = g * tw2, a = Math.min(D.awp || 3, D.wt / Math.SQRT2), v = V.mul(J.yc, g); chapa('alma', [P(-x, t0, y), P(x, t0, y), P(x, t1, y), P(-x, t1, y)], V.mul(v, D.wt * k), ['panel']);
    for (const h of [1, -1]) cordon('chapa-refuerzo', P(h * x, t0, y), P(h * x, t1, y), V.mul(J.zc, h), v, a); cordon('chapa-refuerzo', P(-x, t0, y), P(x, t0, y), V.mul(J.up, -1), v, a); if (J.fin(0) - t1 > a) cordon('chapa-refuerzo', P(-x, t1, y), P(x, t1, y), J.up, v, a);
  }
  return { T, A, rot, dirs, barras, cordones, chapas };
}

/* Malla de un nudo de cercha: cordón y barras recortados, la cartela si la hay y todos los cordones */
function mallaCelosia(r, m, fuera = new Set()) {
  const { J, D } = r, k = 1e-3, G3 = mallador(r), { T, A, rot, dirs, cordones, chapas, prisma, chapa, cordon, barra } = G3, car = D.ti === 'car', G = D.G, c = J.cor[0], Z = piezasCel(r), N3 = v => V.add(V.mul(J.t, v.n[0]), V.mul(J.s, v.n[1])), hechas = new Set(), barras = new Map(), piezaDe = b => m.pieza(b.id).id, titulo = b => `B${piezaDe(b)} · ${nombreCorto(b.sec)}`, vista = b => !fuera.has(piezaDe(b)), anota = b => { if (!barras.has(piezaDe(b))) barras.set(piezaDe(b), 'B' + piezaDe(b)); };
  J.cor.forEach(v => barras.set(piezaDe(v.b), `${J.lat ? 'Pilar' : 'Cordón'} B${piezaDe(v.b)}`)); if (car) barras.set(0, J.lat && r.lados.length > 1 ? 'Cartelas' : 'Cartela'); const ap = r.K || J.lat, PA = partesCel(r); if (J.cab) barras.set(piezaDe(J.cab.b), `Pilar B${piezaDe(J.cab.b)}`); if (ap && solidosApoyo(r).length) barras.set(-1, 'Chapas y tornillos');
  const pieza = (z, corte, real) => { // del nudo hacia fuera; corte: plano en que acaba junto al nudo
    const { v } = z, d = V.mul(v.e.x, v.lado ? -1 : 1), O = aEspacio(J, z.o, z.des), S = V.add(O, V.mul(d, z.ini(0) * k)), F = V.add(O, V.mul(d, z.fin * k)), base = colorSeccion(v.b.sec), col = () => colorZona3D(z.r || peorParte(r, z.zonas[0]), z.zonas, base); hechas.add(v.b.id); dirs.push(d); anota(v.b); if (!vista(v.b)) return;
    if (v.lado) barra(v.b.sec, v.e, F, S, null, corte, 'dibujo', real, col); else barra(v.b.sec, v.e, S, F, corte, null, real, 'dibujo', col);
    const y = V.dot(d, J.up), alto = Math.max(v.h, v.B) / 2 * k; rot.push(Math.abs(y) > 0.7 ? { p: F, t: titulo(v.b), pilar: y > 0 ? -1 : 1 } : { p: V.add(F, V.mul(J.up, alto)), q: V.sub(F, V.mul(J.up, alto)), t: titulo(v.b) });
  };
  Z.cor.forEach(z => pieza(z, J.fin ? null : { p: J.O, n: J.t }, J.fin || J.quiebro > 0.5 ? 'real' : ''));
  Z.br.forEach(z => { const v = z.v; if (car) return pieza(z, Math.abs(z.ini(v.hi) - z.ini(v.lo)) > 0.5 ? { p: aEspacio(J, [z.ini(0) * v.u[0], z.ini(0) * v.u[1]], z.des), n: J.s } : null, 'real'); const n3 = N3(v), d = V.add(V.mul(J.t, v.u[0]), V.mul(J.s, v.u[1])), O = aEspacio(J, z.o); pieza(z, { en: p => { const q = V.add(V.mul(v.e.y, p[0]), V.mul(v.e.z, p[1])); return V.add(V.add(O, q), V.mul(d, z.ini(V.dot(q, n3) / k, V.dot(q, J.yc) / k) * k)); } }, 'real'); });
  if (!car) Z.br.forEach(z => { // cordón en todo el contorno de la barra, sobre el cordón o sobre la barra en que se monta
    const v = z.v, n3 = N3(v), d = V.add(V.mul(J.t, v.u[0]), V.mul(J.s, v.u[1])), O = aEspacio(J, z.o), cy = [V.dot(v.e.y, n3), V.dot(v.e.y, J.yc)], cz = [V.dot(v.e.z, n3), V.dot(v.e.z, J.yc)], a = D.so ? Math.min(3, v.t / 2) : D.ag[z.i], R = c.h / 2; if (!vista(v.b)) return;
    for (const { ext } of geometriaSeccion(v.b.sec, 4)) {
      const Q = ext.map(([y, w]) => [y * cy[0] + w * cz[0], y * cy[1] + w * cz[1]]), area = Q.reduce((s, p, i) => { const q = Q[(i + 1) % Q.length]; return s + p[0] * q[1] - p[1] * q[0]; }, 0), P3 = p => V.add(O, V.add(V.mul(d, z.ini(p[0], p[1]) * k), V.add(V.mul(n3, p[0] * k), V.mul(J.yc, p[1] * k))));
      Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.3) return; const f = Math.sign(area), fuera2 = V.add(V.mul(n3, f * (q[1] - p[1]) / l), V.mul(J.yc, -f * (q[0] - p[0]) / l)), me = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], so = z.sobre(...me), nor = so ? V.mul(N3(so.q), so.sg) : c.k === 'CHS' ? V.norm(V.add(V.mul(J.s, v.cara * Math.sqrt(Math.max(0, R * R - me[1] * me[1]))), V.mul(J.yc, me[1]))) : V.mul(J.s, v.cara); let u = V.cross(V.sub(P3(q), P3(p)), nor); if (V.len(u) < 1e-9) return; u = V.norm(u); if (V.dot(u, fuera2) < 0) u = V.mul(u, -1); cordon(D.so ? 'barra-tope' : 'barra', P3(p), P3(q), u, d, a); });
    }
  });
  else for (const [i, q] of PA.entries()) {
    const { J, D } = q, G = D.G, zp = s => G.yg + s * D.tp / 2; if (!fuera.has(0)) { prisma(G.pol.map(p => aEspacio(J, p, zp(-1))), V.mul(J.yc, D.tp * k), colorZona3D(q, ['cart'], CHAPA_3D)); chapas.push({ tipo: 'cartela', B: G.pol.map(p => aEspacio(J, p, zp(-1))), h: V.mul(J.yc, D.tp * k) }); }
    Z.br.filter(z => (z.parte || 0) === i).forEach(z => { const v = z.v, n3 = N3(v), tubo = v.k === 'CHS' || v.k === 'RHS'; if (!vista(v.b)) return; for (const s of v.k === 'L' || v.k === 'U' ? [v.sb] : [1, -1]) for (const [w, g] of [[v.lo, -1], [v.hi, 1]]) { const en = x => aEspacio(J, [x * v.u[0] + w * v.n[0], x * v.u[1] + w * v.n[1]], zp(s)); cordon('barra', en(z.ini(w)), en(z.s), tubo ? V.mul(J.yc, s) : V.mul(n3, g), tubo ? V.mul(n3, g) : V.mul(J.yc, s), D.b[z.i].a); } });
    if (!J.suelto && vista(c.b)) {
      if (G.solapa) for (const s of c.k === 'L' || c.k === 'U' ? [c.sb] : [1, -1]) for (const [y, g] of [[G.cy[0], -1], [G.cy[1], 1]]) cordon('cordon', aEspacio(J, [G.x0, y], zp(s)), aEspacio(J, [G.x1, y], zp(s)), V.mul(J.s, g), V.mul(J.yc, s), D.acc);
      else { const f = J.br[0].cara, B = G.borde; for (let i = 1; i < B.length; i++) if (D.alma) { prisma([aEspacio(J, B[i - 1], zp(-1.15)), aEspacio(J, B[i], zp(-1.15)), aEspacio(J, [B[i][0], B[i][1] + 4 * f], zp(-1.15)), aEspacio(J, [B[i - 1][0], B[i - 1][1] + 4 * f], zp(-1.15))], V.mul(J.yc, 1.15 * D.tp * k), SOLD_3D); cordones.push({ tipo: 'cordon-tope', l: Math.hypot(B[i][0] - B[i - 1][0], B[i][1] - B[i - 1][1]), a: 0 }); } else for (const s of [1, -1]) cordon('cordon', aEspacio(J, B[i - 1], zp(s)), aEspacio(J, B[i], zp(s)), V.mul(J.yc, s), V.mul(J.s, f), D.acc); }
    }
  }
  if (ap && !fuera.has(-1)) { for (const s of solidosApoyo(r)) { prisma(s.B, s.h, colorZona3D(peorParte(r, s.zonas[0]), s.zonas, s.tipo === 'tornillo' ? COL_VIG.tornillo : CHAPA_3D)); chapas.push(s); } for (const c of cordonesApoyo(r)) cordon(c.tipo, c.p0, c.p1, c.u, c.v, c.a); }
  const un = car ? [...D.todas, ...(J.suelto ? [] : J.cor)].filter(v => v.k === 'L' || v.k === 'U').reduce((s, v) => s + v.sb, 0) : 0; J.mira = Math.sign(un); // con perfiles simples, la vista empieza por el lado en que están
  restoNudo(m, { ...J, extremos: extremosApoyo(r) }, G3, hechas, Math.max(...Z.br.map(z => z.fin), ...Z.cor.map(z => z.fin)) * 0.8 * k, vista, anota, titulo, b => J.cab && m.pieza(b.id).id === piezaDe(J.cab.b) ? colorSeccion(b.sec) : GRIS_3D); return { T, A, rot, dirs, barras, cordones, chapas };
}
/* Malla de los anclajes de un nudo: sus tirantes, las barras a las que se sueldan las chapas y, en gris, lo demás */
function mallaAnclaje(r, m, fuera = new Set()) {
  const J = { ...r.J, act: r.act }, G3 = mallador(r), { T, A, rot, dirs, cordones, chapas, prisma, cordon } = G3, barras = new Map(), piezaDe = b => m.pieza(b.id).id, titulo = b => esTirante(b.sec) ? 'B' + piezaDe(b) : `B${piezaDe(b)} · ${nombreCorto(b.sec)}`, vista = b => !fuera.has(piezaDe(b)), anota = b => barras.set(piezaDe(b), `${esTirante(b.sec) ? 'Tirante ' : ''}B${piezaDe(b)}`), sop = new Set(r.L.map(q => q.A.s.b.id));
  for (const q of r.L) if (vista(q.A.b)) { for (const s of solidosAnc(q)) { prisma(s.B, s.h, colorAnc(q, s.tipo, r.sin)); chapas.push({ ...s, b: q.A.b.id }); } if (vista(q.A.s.b)) for (const c of cordonesAnc(q)) cordon('anclaje', c.p0, c.p1, c.u, c.v, c.a); }
  restoNudo(m, J, G3, new Set(), Math.min(1.5, Math.max(0.35, ...r.L.map(q => (Math.max(q.D.ua + q.D.l, q.D.p + (q.D.ti === 'hor' ? q.D.xf : q.D.ls)) + 180) / 1000))), vista, anota, titulo, b => esTirante(b.sec) ? COLOR_TIRANTE : sop.has(b.id) ? colorSeccion(b.sec) : GRIS_3D); return { T, A, rot, dirs, barras, cordones, chapas };
}
/* Malla de las vigas que llegan al alma de otra: cada una con su entalla, y las chapas, tornillos y cordones que las unen */
function mallaViguetas(r, m, fuera = new Set()) {
  const { J, D } = r, G3 = mallador(r), { T, A, rot, dirs, cordones, chapas, prisma, cordon, barra } = G3, k = 1e-3, barras = new Map(), piezaDe = b => m.pieza(b.id).id, titulo = b => `B${piezaDe(b)} · ${nombreSeccion(b.sec)}`, vista = b => !fuera.has(piezaDe(b)), anota = b => { if (!barras.has(piezaDe(b))) barras.set(piezaDe(b), 'B' + piezaDe(b)); }, hechas = new Set(J.v.map(v => v.b.id)), desf = encuentros(m).desf;
  barras.set(piezaDe(J.base), `Jácena B${piezaDe(J.base)}`); const cerca = Math.max(...D.v.map(w => D.gh + w.ln), D.bp || 0, D.la || 0, ...D.k.map(K => K && K.l ? K.x0 + K.l : 0));
  restoNudo(m, J, G3, hechas, Math.max(0.28, 0.95 * J.q.h * k), vista, anota, titulo, b => b.id === J.base.id || b.pz === J.base.pz ? colorZona3D(r, ['jac'], colorSeccion(b.sec)) : GRIS_3D);
  J.v.forEach((v, i) => {
    const b = v.b, e = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), s = v.lado ? -1 : 1, S = V.add(m.pos(J.id), desf.get(b.id) || [0, 0, 0]), lar = m.largo(b), c = Math.min((J.q.tw / 2 + cerca + Math.max(140, 0.9 * v.p.h)) * k / v.co, lar), F = V.add(S, V.mul(e.x, s * c)), plano = extremoVig(J, D, i), col = colorZona3D(r, ['v' + i], colorSeccion(b.sec)), f = c < lar - 1e-6 ? 'dibujo' : 'real';
    anota(b); dirs.push(V.mul(e.x, s)); if (!vista(b)) return; rot.push({ p: V.add(F, V.mul(J.up, v.p.h / 2 * k)), q: V.sub(F, V.mul(J.up, v.p.h / 2 * k)), t: titulo(b) }); if (s > 0) barra(b.sec, e, S, F, plano, null, 'real', f, () => col); else barra(b.sec, e, F, S, null, plano, f, 'real', () => col);
  });
  for (const q of solidosVig(r)) { prisma(q.B, q.h, colorVig(r, q)); chapas.push(q); } for (const c of cordonesVig(r)) cordon(c.tipo, c.p0, c.p1, c.u, c.v, c.a);
  J.mira = D.ti === 'cha' ? -caraChapa(J.v[0]) : 0; return { T, A, rot, dirs, barras, cordones, chapas };
}
/* Malla de las vigas articuladas de un pilar: todas las del nudo, con sus chapas, y las chapas de su unión rígida si la tiene. En color, el pilar y las vigas de la que se mira */
function mallaArticulada(r, m, fuera = new Set()) {
  const { J, D } = r, G3 = mallador(r), { T, A, rot, dirs, cordones, chapas, prisma, cordon, barra } = G3, k = 1e-3, barras = new Map(), piezaDe = b => m.pieza(b.id).id, titulo = b => `B${piezaDe(b)} · ${nombreSeccion(b.sec)}`, vista = b => !fuera.has(piezaDe(b)), anota = b => { if (!barras.has(piezaDe(b))) barras.set(piezaDe(b), 'B' + piezaDe(b)); }, todas = r.nudo || [r], hechas = new Set(todas.flatMap(q => q.J.v.map(v => v.b.id))), desf = encuentros(m).desf, pil = [J.ab, J.ar].filter(Boolean), V0 = todas.flatMap(q => q.J.v), rig = r.rig;
  pil.forEach(b => barras.set(piezaDe(b), `Pilar B${piezaDe(b)}`)); J.v.forEach(v => anota(v.b)); const alto = Math.max(...V0.flatMap(v => [Math.abs(v.sup), Math.abs(v.inf)])), lejos = Math.max(...todas.map(q => Math.max(...q.J.v.map((v, i) => v.x0 + Math.max(q.D.gh + q.D.v[i].ln, q.D.bp || 0, q.D.la || 0) + Math.max(140, 0.8 * v.p.h)))));
  restoNudo(m, J, G3, hechas, Math.max(alto + 160, lejos) * k, vista, anota, titulo, b => pil.some(p => p.id === b.id || p.pz === b.pz) ? colorZona3D(r, ['jac'], colorSeccion(b.sec)) : GRIS_3D);
  for (const q of todas) {
    q.J.v.forEach((v, i) => {
      const b = v.b, e = ejesLocales(m.pos(b.i), m.pos(b.j), b.giro), s = v.lado ? -1 : 1, S = V.add(m.pos(J.id), desf.get(b.id) || [0, 0, 0]), lar = m.largo(b), c = Math.min(lejos * k / v.co, lar), F = V.add(S, V.mul(e.x, s * c)), plano = extremoVig(q.J, q.D, i), col = q === r ? colorZona3D(r, ['v' + i], colorSeccion(b.sec)) : GRIS_3D, f = c < lar - 1e-6 ? 'dibujo' : 'real', h = V.mul(J.up, v.p.h / 2 * k);
      anota(b); dirs.push(V.mul(e.x, s)); if (!vista(b)) return; rot.push({ p: V.add(F, h), q: V.sub(F, h), t: titulo(b), gris: q !== r }); if (s > 0) barra(b.sec, e, S, F, plano, null, 'real', f, () => col); else barra(b.sec, e, F, S, null, plano, f, 'real', () => col);
    });
    for (const x of solidosVig(q)) { prisma(x.B, x.h, colorVig(q, x)); if (q === r) chapas.push(x); } for (const c of cordonesVig(q)) if (q === r) cordon(c.tipo, c.p0, c.p1, c.u, c.v, c.a); else prisma([c.p0, V.add(c.p0, V.mul(c.u, c.a * Math.SQRT2 * k)), V.add(c.p0, V.mul(c.v, c.a * Math.SQRT2 * k))], V.sub(c.p1, c.p0), SOLD_3D);
  }
  if (rig) { for (const { o, a, b, c } of solidosUnion(rig)) prisma([o, V.add(o, a), V.add(V.add(o, a), b), V.add(o, b)], c, CHAPA_3D); for (const x of solidosTesta(rig)) if (vista(rig.J.vigas[x.i].b)) prisma(x.B, x.h, x.tipo === 'testa' ? CHAPA_3D : COL_VIG.tornillo); for (const v of rig.J.vigas) if (v.ca && vista(v.b)) for (const x of solidosCartela(rig.J, v)) prisma(x.B, x.h, GRIS_3D); }
  J.mira = D.ti === 'cha' ? -caraChapa(J.v[0]) : 0; return { T, A, rot, dirs, barras, cordones, chapas };
}
/* Malla de las placas sobre hormigón de un nudo: el hormigón, solo con sus aristas para que se vean los pernos; en color, las barras de la placa que se mira */
function mallaHor(r, m, fuera = new Set()) {
  const { J } = r, G3 = mallador(r), { T, A, rot, dirs, cordones, chapas, prisma } = G3, barras = new Map(), piezaDe = b => m.pieza(b.id).id, vista = b => !fuera.has(piezaDe(b)), anota = b => { if (b.sec.mat !== 'hormigon') barras.set(piezaDe(b), 'B' + piezaDe(b)); }, act = new Set(r.act.J.L.map(x => x.b.id)), osc = [0.42, 0.46, 0.5];
  const cerca = Math.max(...r.L.map(q => q.p ? Math.max(q.p.Bx, q.p.By, (q.C.length ? q.p.hc : 0) + 100) / 1000 : 0.3));
  restoNudo(m, J, G3, new Set(m.barras.filter(b => b.sec.mat === 'hormigon').map(b => b.id)), Math.max(...r.L.flatMap(q => q.J.L.map(x => x.cara))) + Math.min(1.2, Math.max(0.4, 1.3 * cerca)), vista, anota, b => `B${piezaDe(b)} · ${nombreSeccion(b.sec)}`, b => act.has(b.id) ? colorSeccion(b.sec) : GRIS_3D);
  const hechos = new Set(); for (const q of r.L) {
    const { lim: l, zap: z } = q.J, P = (x, y, k) => puntoHor(q, x, y, k), p = q.p || { px: 0, py: 0, Bx: 300, By: 300, L: 200 }, c = (v, a, b) => Math.max(a, Math.min(b, v)), x = [c(p.px - p.Bx / 2 - 250, z.x0, z.x1), c(p.px + p.Bx / 2 + 250, z.x0, z.x1)], y = [c(p.py - p.By / 2 - 250, z.y0, z.y1), c(p.py + p.By / 2 + 250, z.y0, z.y1)], h = -Math.min(z.h, p.L + 200), v = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [x[a], y[b]]); if (hechos.has(q.J.so.pz + JSON.stringify(q.J.n))) continue; hechos.add(q.J.so.pz + JSON.stringify(q.J.n));
    v.forEach(([a, b], i) => { const [a2, b2] = v[(i + 1) % 4]; A.push(...P(a, b, 0), ...q.J.n, ...osc, ...P(a2, b2, 0), ...q.J.n, ...osc, ...P(a, b, h), ...q.J.n, ...osc, ...P(a2, b2, h), ...q.J.n, ...osc, ...P(a, b, 0), ...q.J.n, ...osc, ...P(a, b, h), ...q.J.n, ...osc); }); if (mismaCara(q, r.act)) /* el fondo, solo el de la placa que se edita: los de las otras la taparían */ T.push(...[P(x[0], y[0], h), P(x[1], y[0], h), P(x[1], y[1], h), P(x[0], y[0], h), P(x[1], y[1], h), P(x[0], y[1], h)].flatMap(k => [...k, ...q.J.n, 0.88, 0.89, 0.87]));
  }
  for (const q of r.L) if (q.J.L.some(x => vista(x.b))) for (const s of solidosHor(q)) { prisma(s.B, s.h, colorHor(q, s.tipo, q === r.act || q.k === r.act.k)); chapas.push({ ...s, k: q.k }); }
  return { T, A, rot, dirs, barras, cordones, chapas };
}
const colorHor = (r, tipo, act = true) => { const base = tipo === 'placa' || tipo === 'cartela' ? CHAPA_3D : [0.36, 0.4, 0.45]; return !act ? GRIS_3D : r.sin || r.cumple ? !r.sin && r.eta > 0.9 && tipo === 'placa' ? [0.95, 0.74, 0.30] : base : tipo === 'placa' ? [0.90, 0.42, 0.37] : base; };
const mallaNudo = (r, m, fuera) => (r.J.hor ? mallaHor : r.J.pil ? mallaArticulada : r.J.vig ? mallaViguetas : r.J.anc ? mallaAnclaje : r.J.cel ? mallaCelosia : mallaUnion)(r, m, fuera);

/* Visor propio del editor de uniones: gira alrededor del nudo recortado */
class VisorUnion extends Visor {
  constructor(a, b) { super(a, b, null); this.malla = null; this.J = null; this.op.rejilla = false; this.pedida = ''; this.movida = false; this._t = ''; this.fuera = new Set(); }
  queAct(r) { return r.act && r.act.k ? r.act.k : r.act; } // una placa recalculada sigue siendo la misma: no se mueve la vista
  poner(r, m) { const O = m.pos(r.J.id), otro = !this.J || this.J.id !== r.J.id || V.len(V.sub(O, this.O)) > 1e-6 || this.queAct(this.r) !== this.queAct(r) || !this.J.anc !== !r.J.anc; if (!this.J || this.J.id !== r.J.id) this.fuera.clear(); this.J = r.J; this.O = O; this.r = r; this.mod = m; this.malla = mallaNudo(r, m, this.fuera); this._lim = null; if (otro) this.pedida = '3D'; this.refrescar(); }
  ocultar(id, si) { if (si) this.fuera.add(id); else this.fuera.delete(id); this.malla = mallaNudo(this.r, this.mod, this.fuera); this.refrescar(); }
  limites() {
    if (!this._lim) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], T = this.malla ? this.malla.T : []; for (let i = 0; i < T.length; i += 9) for (let c = 0; c < 3; c++) { a[c] = Math.min(a[c], T[i + c]); b[c] = Math.max(b[c], T[i + c]); } this._lim = T.length ? [a, b] : [[-1, -1, -1], [1, 1, 1]]; }
    return this._lim;
  }
  /* frente: como el alzado; lado: como la vista lateral; 3D: desde el cuadrante con menos barras delante */
  vista(v) {
    const J = this.J, c = this.cam, giro = r => Math.atan2(-r[0], r[1]) * 180 / Math.PI, fr = giro(J.zc); this.movida = false; c.orto = v !== '3D'; c.pitch = v === 'planta' ? 90 : v === '3D' ? 28 : 0; c.yaw = v === 'lado' ? giro(V.mul(J.yc, -J.fr)) : fr;
    const q = v === '3D' && J.anc && this.r.L.find(x => x.A.b.id === this.r.act); // un anclaje se ve desde el lado de la pared en que está su chapa
    if (q) { const R = Math.PI / 180, ve = y => { const d = [Math.cos(y * R) * 0.88, Math.sin(y * R) * 0.88, 0.47]; return Math.min(0.7, V.dot(d, q.A.n)) + 0.7 * Math.abs(V.dot(d, q.A.w)) - 0.25 * this.malla.dirs.reduce((s, x) => s + Math.max(0, V.dot(d, x)), 0); }; c.yaw = Array.from({ length: 24 }, (_, i) => fr + 8 + 15 * i).reduce((a, b) => ve(b) > ve(a) + 1e-6 ? b : a); } else
    if (v === '3D' && J.pil) { const R = Math.PI / 180, ve = y => { const d = [Math.cos(y * R), Math.sin(y * R), 0]; return (J.v.length < 2 ? 1.2 * J.v[0].s * V.dot(d, J.n) : 0) - 0.8 * J.mira * V.dot(d, J.yc) - this.malla.dirs.reduce((s, x) => s + (J.v.some(v => Math.abs(V.dot(x, V.mul(J.n, v.s))) > 0.9) ? 0 : Math.max(0, V.dot(d, x))), 0) + 0.01 * d[0]; }, g = J.so.ti === 'alma' ? 66 : 42; c.yaw = [-g, g, 180 - g, 180 + g].map(k => fr + k).reduce((a, b) => ve(b) > ve(a) + 1e-6 ? b : a); } else // desde donde menos tapan las demás vigas
    if (v === '3D' && J.vig) { const R = Math.PI / 180, ve = y => { const d = [Math.cos(y * R), Math.sin(y * R), 0]; return (J.v.length < 2 ? 1.5 * J.v[0].s * V.dot(d, J.n) : 0) - J.mira * V.dot(d, J.yc) + 0.01 * d[0]; }; c.yaw = [-42, 42, 138, 222].map(k => fr + k).reduce((a, b) => ve(b) > ve(a) + 1e-6 ? b : a); } else // desde el lado de la vigueta y de su chapa
    if (v === '3D') { const tapa = y => this.malla.dirs.reduce((s, d) => s + Math.max(0, d[0] * Math.cos(y * Math.PI / 180) + d[1] * Math.sin(y * Math.PI / 180)), 0); c.yaw = (J.mira ? J.mira > 0 ? [-38, 38] : [142, 218] : [-38, 38, 142, 218]).map(k => fr + k).reduce((a, b) => tapa(b) < tapa(a) - 1e-6 ? b : a); }
    this.encuadrar();
  }
  encuadrar() {
    const [a, b] = this.limites(), c = this.cam, [w, h] = this.tam, T = this.malla.T; c.obj = V.mul(V.add(a, b), 0.5); const B = this.base(); let d = 0.1;
    for (let i = 0; i < T.length; i += 9) { const p = [T[i] - c.obj[0], T[i + 1] - c.obj[1], T[i + 2] - c.obj[2]]; d = Math.max(d, Math.max(Math.abs(V.dot(p, B.u)) * h / Math.max(40, h - 96), Math.abs(V.dot(p, B.r)) * h / Math.max(40, w - 90)) / this.tanF - (c.orto ? 0 : V.dot(p, B.f))); }
    c.dist = d; this.pedir();
  }
  orbitar(dx, dy) { this.movida = true; this.cam.orto = false; super.orbitar(dx, dy); }
  desplazar(dx, dy) { this.movida = true; super.desplazar(dx, dy); }
  zoom(...a) { this.movida = true; super.zoom(...a); }
  dibujar() {
    const [w, h] = this.tam; if (!this.malla || w < 20 || h < 20) return; const t = w + 'x' + h;
    if (this.pedida) { const v = this.pedida; this.pedida = ''; this.vista(v); } else if (t !== this._t && !this.movida) this.encuadrar(); this._t = t; super.dibujar();
  }
  _construir() { const gl = this.gl; for (const [k, d] of [['tri', this.malla.T], ['ari', this.malla.A], ['rej', []]]) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[k][0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); this.buf[k][1] = d.length / 9; } this.sucio = false; }
  _capa2D(dpr, w, h) {
    const g = this.ctx, B = this._B, txt = (t, x, y, c, al = 'center') => { g.textAlign = al; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.92)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = 'round'; g.textBaseline = 'middle'; g.font = '12px "Segoe UI", system-ui, sans-serif'; const puestos = [];
    const alto = this.cam.pitch >= 0; for (const r of this.malla.rot) { const p = this.proyectar(r.q && !alto ? r.q : r.p); if (!p) continue; const an = g.measureText(r.t).width / 2 + 5, x = Math.max(an, Math.min(w - an, p[0])); let y = Math.max(44, Math.min(h - 12, p[1] + 12 * (r.pilar || (alto ? -1 : 1)))); while (puestos.some(q => Math.abs(q.x - x) < q.an + an && Math.abs(q.y - y) < 15) && y < h - 12) y += 15; puestos.push({ x, y, an }); txt(r.t, x, y, r.gris ? '#536575' : '#17232e'); }
    const o = [34, h - 34]; g.font = '600 11px "Segoe UI", system-ui, sans-serif'; for (const [k, c] of [[0, '#c62828'], [1, '#2e7d32'], [2, '#1565c0']]) { const x = B.r[k] * 20, y = -B.u[k] * 20; if (Math.hypot(x, y) < 3) continue; g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(...o); g.lineTo(o[0] + x, o[1] + y); g.stroke(); txt('XYZ'[k], o[0] + x * 1.4, o[1] + y * 1.4, c); }
  }
}
