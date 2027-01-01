/* Generadores de las estructuras de la carpeta «ejemplos» (no los usa la aplicación) */
'use strict';
const _perfil = (tipo, perfil) => ({ mat: 'acero', grado: 'S275', tipo, perfil, doble: null }), _redondo = d => ({ mat: 'acero', grado: 'S275', tipo: 'RED', d });

function _constructor(m) {
  const n = p => { const q = m.nudoEn(p); if (!q) throw new Error('Falta el nudo ' + p); return q.id; };
  return {
    n, barra: (a, b, s, x) => m.tender(m.conectar(a).id, m.conectar(b).id, s, x || {}),
    enPlano: (p, nor) => m.enPlano({ p, n: V.norm(nor) }),
    /* crea el plano con las esquinas dadas; la normal se orienta sola hacia arriba o hacia fuera */
    plano: (nombre, esquinas) => { const c = m.contornoDe(new Set(), new Set(esquinas.map(n))), id = m.planos.length + 1; m.planos.push({ id, nombre, cont: c.cont }); return id; },
    sup: (hip, plano, q, dir, ref = 'real') => m.cargas.push({ id: m._idCarga(), hip, t: 'sup', plano, q, dir: { t: dir }, ref }),
    lin: (hip, pz, q) => m.cargas.push({ id: m._idCarga(), hip, t: 'lin', pz, q1: q, q2: q, a: 0, b: 1, dir: { t: 'Z-' } }),
  };
}

/* Edificio de 10 × 8 m y dos plantas: el primer forjado sube de 3 a 4 m y la cubierta de 6 a 8 m */
function ejemploEdificio() {
  const m = new Modelo(), X = [0, 5, 10], Y = [0, 4, 8], Z = [y => 3 + y / 8, y => 6 + y / 4], PILAR = _perfil('HEB', 'HEB 200'), VIGA = _perfil('IPE', 'IPE 300'), VIGUETA = _perfil('IPE', 'IPE 160');
  m.cambiar(() => {
    const u = _constructor(m); m.nombre = 'Edificio de dos plantas con forjados inclinados';
    m.hip = [{ id: 1, nombre: 'Peso propio', tipo: 'perm', pp: 1 }, { id: 2, nombre: 'Forjados y acabados', tipo: 'perm', pp: 0 }, { id: 3, nombre: 'Cerramientos', tipo: 'perm', pp: 0 }, { id: 4, nombre: 'Uso vivienda', tipo: 'usoA', pp: 0 }, { id: 5, nombre: 'Conservación de cubierta', tipo: 'usoG', pp: 0 }, { id: 6, nombre: 'Nieve', tipo: 'nieve', pp: 0 }, { id: 7, nombre: 'Viento +X', tipo: 'viento', pp: 0 }, { id: 8, nombre: 'Viento +Y', tipo: 'viento', pp: 0 }];
    for (const x of X) for (const y of Y) { m.crearNudo([x, y, 0], APOYOS.empotrado.gdl); u.barra([x, y, 0], [x, y, Z[0](y)], PILAR); u.barra([x, y, Z[0](y)], [x, y, Z[1](y)], PILAR); }
    for (const z of Z) {
      for (const y of Y) for (let i = 1; i < 3; i++) u.barra([X[i - 1], y, z(y)], [X[i], y, z(y)], VIGA);
      for (const x of X) for (let j = 1; j < 3; j++) u.barra([x, Y[j - 1], z(Y[j - 1])], [x, Y[j], z(Y[j])], VIGA);
    }
    // cerramiento sobre las vigas de borde del primer forjado
    for (const p of m.piezas()) { const a = m.pos(p.i), b = m.pos(p.j), borde = (a[0] === b[0] && (a[0] === 0 || a[0] === 10)) || (a[1] === b[1] && (a[1] === 0 || a[1] === 8)); if (borde && Math.abs(a[2] - Z[0](a[1])) < TOL && Math.abs(b[2] - Z[0](b[1])) < TOL && (a[0] !== b[0] || a[1] !== b[1])) u.lin(3, p.pz, 7); }
    // viguetas cada metro, según la pendiente
    for (const z of Z) { const e = m.enPlano(m.planoDe([u.n([0, 0, z(0)]), u.n([10, 0, z(0)]), u.n([0, 8, z(8)])])), main = [...e.barras].find(i => m.pos(m.barra(i).i)[1] === 0 && m.pos(m.barra(i).j)[1] === 0); m.crearReparto(m.reparto([...e.barras], main, false, 0, 1), VIGUETA, true, true); }
    const P = Z.map((z, k) => u.plano(k ? 'Cubierta' : 'Forjado 1', [[0, 0, z(0)], [10, 0, z(0)], [10, 8, z(8)], [0, 8, z(8)]]));
    const t = Z[1], fX0 = u.plano('Fachada X=0', [[0, 0, 0], [0, 8, 0], [0, 8, t(8)], [0, 0, t(0)]]), fX1 = u.plano('Fachada X=10', [[10, 0, 0], [10, 8, 0], [10, 8, t(8)], [10, 0, t(0)]]), fY0 = u.plano('Fachada Y=0', [[0, 0, 0], [10, 0, 0], [10, 0, t(0)], [0, 0, t(0)]]), fY1 = u.plano('Fachada Y=8', [[0, 8, 0], [10, 8, 0], [10, 8, t(8)], [0, 8, t(8)]]);
    u.sup(2, P[0], 4, 'Z-'); u.sup(2, P[1], 3, 'Z-'); u.sup(4, P[0], 2, 'Z-', 'planta'); u.sup(5, P[1], 1, 'Z-', 'planta'); u.sup(6, P[1], 0.4, 'Z-', 'planta');
    u.sup(7, fX0, 0.7, 'n'); u.sup(7, fX1, -0.4, 'n'); u.sup(8, fY0, 0.7, 'n'); u.sup(8, fY1, -0.4, 'n');
  });
  return m;
}

/* Nave de 15 × 20 m: cinco pórticos a dos aguas cada 5 m, alero a 5 m y cumbrera a 6,5 m */
function ejemploNave() {
  const m = new Modelo(), A = 15, Y = [0, 5, 10, 15, 20], HA = 5, HC = 6.5, PILAR = _perfil('HEB', 'HEB 220'), DINTEL = _perfil('IPE', 'IPE 330'), LONG = _perfil('IPE', 'IPE 140'), CORREA = _perfil('IPE', 'IPE 120'), T = _redondo(20);
  m.cambiar(() => {
    const u = _constructor(m); m.nombre = 'Nave con pórticos a dos aguas';
    m.hip = [{ id: 1, nombre: 'Peso propio', tipo: 'perm', pp: 1 }, { id: 2, nombre: 'Cubierta de panel', tipo: 'perm', pp: 0 }, { id: 3, nombre: 'Conservación de cubierta', tipo: 'usoG', pp: 0 }, { id: 4, nombre: 'Nieve', tipo: 'nieve', pp: 0 }, { id: 5, nombre: 'Viento +X', tipo: 'viento', pp: 0 }, { id: 6, nombre: 'Viento −X', tipo: 'viento', pp: 0 }, { id: 7, nombre: 'Viento +Y', tipo: 'viento', pp: 0 }];
    for (const y of Y) {
      for (const x of [0, A]) { m.crearNudo([x, y, 0], APOYOS.empotrado.gdl); u.barra([x, y, 0], [x, y, HA], PILAR); }
      u.barra([0, y, HA], [A / 2, y, HC], DINTEL); u.barra([A, y, HA], [A / 2, y, HC], DINTEL);
    }
    for (const y of [0, 20]) { m.crearNudo([A / 2, y, 0], APOYOS.articulado.gdl); u.barra([A / 2, y, 0], [A / 2, y, HC], _perfil('HEB', 'HEB 160'), { rj: 1 }); } // pilar central de los hastiales
    for (const [x, z] of [[0, HA], [A / 2, HC], [A, HA]]) { const b = []; for (let k = 1; k < 5; k++) b.push(...u.barra([x, Y[k - 1], z], [x, Y[k], z], LONG)); m.unirAlineadas(b); }
    const L = Math.hypot(A / 2, HC - HA);
    for (const x of [0, A]) { const e = m.enPlano(m.planoDe([u.n([x, 0, HA]), u.n([A / 2, 0, HC]), u.n([x, 20, HA])])), main = [...e.barras].find(i => { const b = m.barra(i), p = m.pos(b.i), q = m.pos(b.j); return p[1] === 0 && q[1] === 0; }); m.crearReparto(m.reparto([...e.barras], main, false, 0, L / 5), CORREA, true, true); }
    // cruces de San Andrés en los vanos extremos, en cubierta y en fachadas
    for (const [a, b] of [[0, 5], [15, 20]]) for (const x of [0, A]) { m.crearCruz([[x, a, HA], [x, b, HA], [A / 2, b, HC], [A / 2, a, HC]].map(u.n), T); m.crearCruz([[x, a, 0], [x, b, 0], [x, b, HA], [x, a, HA]].map(u.n), T); }
    const c0 = u.plano('Faldón izquierdo', [[0, 0, HA], [A / 2, 0, HC], [A / 2, 20, HC], [0, 20, HA]]), c1 = u.plano('Faldón derecho', [[A, 0, HA], [A / 2, 0, HC], [A / 2, 20, HC], [A, 20, HA]]), f0 = u.plano('Fachada X=0', [[0, 0, 0], [0, 20, 0], [0, 20, HA], [0, 0, HA]]), f1 = u.plano('Fachada X=15', [[A, 0, 0], [A, 20, 0], [A, 20, HA], [A, 0, HA]]);
    const h = y => [[0, y, 0], [A, y, 0], [A, y, HA], [A / 2, y, HC], [0, y, HA]], h0 = u.plano('Hastial Y=0', h(0)), h1 = u.plano('Hastial Y=20', h(20));
    for (const c of [c0, c1]) { u.sup(2, c, 0.15, 'Z-'); u.sup(3, c, 0.4, 'Z-', 'planta'); u.sup(4, c, 0.5, 'Z-', 'planta'); }
    for (const [hp, p] of [[5, [f0, f1, c0, c1]], [6, [f1, f0, c1, c0]]]) [0.75, -0.45, -0.65, -0.4].forEach((q, i) => u.sup(hp, p[i], q, 'n'));
    u.sup(7, h0, 0.75, 'n'); u.sup(7, h1, -0.45, 'n'); u.sup(7, c0, -0.5, 'n'); u.sup(7, c1, -0.5, 'n');
  });
  return m;
}

const _doble = (tipo, perfil, sep) => ({ ..._perfil(tipo, perfil), doble: { disp: 'espalda', sep } }), _soloPP = () => [{ id: 1, nombre: 'Peso propio', tipo: 'perm', pp: 1 }];

/* Viviendas: 2 × 2 vanos de 5,00 × 4,50 m y dos plantas de 3 m. Jácenas en X, viguetas metálicas en Y cada 62,5 cm y vigas de atado en Y */
function ejemploViviendas(S = {}) {
  const m = new Modelo(), X = [0, 5, 10], Y = [0, 4.5, 9], Z = [3, 6]; S = { pil: _perfil('HEB', 'HEB 180'), jac: _perfil('IPE', 'IPE 300'), ata: _perfil('IPE', 'IPE 220'), vig: _perfil('IPE', 'IPE 160'), ...S };
  m.cambiar(() => {
    const u = _constructor(m); m.nombre = 'Viviendas de 2x2 vanos y dos plantas con viguetas metálicas';
    m.hip = [..._soloPP(), { id: 2, nombre: 'Forjado y solado', tipo: 'perm', pp: 0 }, { id: 3, nombre: 'Tabiquería', tipo: 'perm', pp: 0 }, { id: 4, nombre: 'Cerramientos', tipo: 'perm', pp: 0 }, { id: 5, nombre: 'Uso vivienda', tipo: 'usoA', pp: 0 }, { id: 6, nombre: 'Conservación de cubierta', tipo: 'usoG', pp: 0 }];
    for (const x of X) for (const y of Y) { m.crearNudo([x, y, 0], APOYOS.empotrado.gdl); m.unirAlineadas([...u.barra([x, y, 0], [x, y, 3], S.pil), ...u.barra([x, y, 3], [x, y, 6], S.pil)]); }
    for (const z of Z) {
      for (const y of Y) for (let i = 1; i < 3; i++) u.barra([X[i - 1], y, z], [X[i], y, z], S.jac);
      for (const x of X) for (let j = 1; j < 3; j++) u.barra([x, Y[j - 1], z], [x, Y[j], z], S.ata);
    }
    for (const p of m.piezas()) { const a = m.pos(p.i), b = m.pos(p.j), borde = (a[0] === b[0] && a[1] !== b[1] && (a[0] === 0 || a[0] === 10)) || (a[1] === b[1] && a[0] !== b[0] && (a[1] === 0 || a[1] === 9)); if (borde && a[2] === b[2]) u.lin(4, p.pz, a[2] === 3 ? 7 : 2); } // fachada en la primera planta y peto en la cubierta
    for (const z of Z) { const e = m.enPlano(m.planoDe([u.n([0, 0, z]), u.n([10, 0, z]), u.n([0, 9, z])])), main = [...e.barras].find(i => m.pos(m.barra(i).i)[1] === 0 && m.pos(m.barra(i).j)[1] === 0); m.crearReparto(m.reparto([...e.barras], main, false, 0, 0.625), S.vig, true, true); }
    for (const b of m.barras) if (b.sec.perfil === S.vig.perfil) { b.ri = b.rj = 1; b.ac = { lt: 0.6 }; } // biapoyadas en cada vano, con el ala superior sujeta por el forjado
    const r = (z, n) => u.plano(n, [[0, 0, z], [10, 0, z], [10, 9, z], [0, 9, z]]), f1 = r(3, 'Forjado de planta primera'), cu = r(6, 'Cubierta');
    u.plano('Fachada X=0', [[0, 0, 0], [0, 9, 0], [0, 9, 6], [0, 0, 6]]); u.plano('Fachada X=10', [[10, 0, 0], [10, 9, 0], [10, 9, 6], [10, 0, 6]]); u.plano('Fachada Y=0', [[0, 0, 0], [10, 0, 0], [10, 0, 6], [0, 0, 6]]); u.plano('Fachada Y=9', [[0, 9, 0], [10, 9, 0], [10, 9, 6], [0, 9, 6]]);
    u.sup(2, f1, 3, 'Z-'); u.sup(2, cu, 3.5, 'Z-'); u.sup(3, f1, 1, 'Z-'); u.sup(5, f1, 2, 'Z-'); u.sup(6, cu, 1, 'Z-');
    aplicarNieve(m, { ...NIEVE_INICIAL(), zona: '4', alt: 600 }, true); aplicarViento(m, { ...VIENTO_INICIAL(), pisos: 1 }, true);
  });
  return m;
}

/* Base común de las naves de ejemplo: pórticos, correas, atados, cruces y planos del generador de naves; pilares de hastial en las x indicadas, y cargas */
function _naveEjemplo(m, nombre, P, S, hast, cota) {
  m.nombre = nombre; m.hip = [..._soloPP(), { id: 2, nombre: 'Cubierta de panel', tipo: 'perm', pp: 0 }, { id: 3, nombre: 'Conservación de cubierta', tipo: 'usoG', pp: 0 }];
  construirNave(m, { origen: [0, 0, 0], correas: true, cruces: true, planos: true, apoyo: 'empotrado', ...P }, S); const D = (P.porticos - 1) * P.sep, u = _constructor(m);
  for (const y of [0, D]) for (const x of hast) { m.crearNudo([x, y, 0], APOYOS.articulado.gdl); u.barra([x, y, 0], [x, y, cota(x)], S.has, { giro: 90, rj: 1 }); } // con el canto hacia el viento
  for (const p of m.planos.filter(p => /^Fald/.test(p.nombre))) { u.sup(2, p.id, 0.15, 'Z-'); u.sup(3, p.id, 0.4, 'Z-', 'planta'); }
}
const _climaNave = m => { aplicarNieve(m, { ...NIEVE_INICIAL(), zona: '4', alt: 600 }, true); aplicarViento(m, { ...VIENTO_INICIAL() }, true); };

/* Nave de 25 × 24 m con cinco pórticos a dos aguas de viga inclinada y cartelas bajo las vigas, junto a los pilares */
function ejemploNaveCartelas(S = {}, cart = { s: 1, l: 2500, h: 330 }) {
  const m = new Modelo(); S = { ...SECS_NAVE(), pil: _perfil('HEB', 'HEB 300'), din: _perfil('IPE', 'IPE 330'), cor: _perfil('IPE', 'IPE 160'), ata: _perfil('SHS', '□120×120×5'), tir: _redondo(20), has: _perfil('HEB', 'HEB 200'), ...S };
  m.cambiar(() => {
    _naveEjemplo(m, 'Nave a dos aguas de 25 m de luz con cartelas', { luces: [25], alturas: [6, 6], cub: 'v2', h: 2.5, porticos: 5, sep: 6, intereje: 1.6 }, S, [6.25, 12.5, 18.75], x => 6 + 2.5 * (1 - Math.abs(x - 12.5) / 12.5));
    if (cart) for (const b of m.barras) if (b.sec.perfil === S.din.perfil) for (const [k, q] of [['cai', 'i'], ['caj', 'j']]) { const n = m.nudo(b[q]); if (Math.abs(n.z - 6) < TOL && (Math.abs(n.x) < TOL || Math.abs(n.x - 25) < TOL)) b[k] = { ...cart }; }
    for (const b of m.barras) if (b.sec.perfil === S.cor.perfil && Math.abs(Math.abs(m.nudo(b.i).x - 12.5) - 6.25) < TOL) { b.sec = { ...S.ata }; } // las líneas donde se unen las cruces de cubierta trabajan como puntales: de tubo, como los atados
    _climaNave(m);
  });
  return m;
}

/* La misma nave, toda atornillada: vigas a los pilares y cumbreras con chapa de testa y cartela, y las vigas empalmadas a un cuarto de la luz para transportarlas en dos trozos */
function ejemploNaveAtornillada(S = {}) {
  const m = ejemploNaveCartelas(S), din = _perfil('IPE', 'IPE 330').perfil; m.cambiar(() => { m.nombre = 'Nave a dos aguas de 25 m de luz, atornillada, con empalmes'; m.uni = validarUni({ ...m.uni, rig: 'tes', emp: 'tes' });
    for (const b of m.barras) if (b.sec.perfil === din) for (const [k, q] of [['cai', 'i'], ['caj', 'j']]) { const n = m.nudo(b[q]); if (Math.abs(n.x - 12.5) < TOL && !m.nudoEn([n.x, n.y, 0]) /* en los hastiales, la cumbrera va sobre un pilar */) b[k] = { s: 1, l: 900, h: 200 }; if (Math.min(Math.abs(n.x - 6.25), Math.abs(n.x - 18.75)) < TOL) n.emp = 'p' + b.pz; } }); return m;
}

/* Nave de 12 × 10 m con tres pórticos y cercha a dos aguas apoyada en los pilares. doble: barras de dos angulares; si no, de IPN */
function ejemploNaveCercha(doble, S = {}, ats = doble ? [4, 8] : [2, 4, 6, 8, 10]) {
  const m = new Modelo(), s = 8, L = 12; S = { ...SECS_NAVE(), pil: _perfil('HEB', 'HEB 200'), cor: _perfil('IPE', 'IPE 140'), ata: _perfil('SHS', '□100×100×4'), tir: _redondo(16), has: _perfil('HEB', 'HEB 120'), hor: _perfil('SHS', '□80×80×4'),
    ...(doble ? { sup: _doble('L', 'L 80×8', s), inf: _doble('L', 'L 60×6', s), mon: _doble('L', 'L 40×4', s), dia: _doble('L', 'L 50×5', s) } : { sup: _perfil('IPN', 'IPN 180'), inf: _perfil('IPN', 'IPN 180'), mon: _perfil('IPN', 'IPN 80'), dia: _perfil('IPN', 'IPN 140') }), ...S };
  m.cambiar(() => {
    _naveEjemplo(m, doble ? 'Nave con cercha de dobles angulares' : 'Nave con cercha de perfiles IPN', { luces: [L], alturas: [5, 5], cub: 'c:pratt2', h: 1.2, paso: 2, porticos: 3, sep: 5, intereje: 2 }, S, [4, 8], () => 5);
    // la cercha descansa en los pilares: los extremos de los dos cordones, articulados
    const pil = new Set(m.nudos.filter(n => Math.abs(n.z - 5) < TOL && (Math.abs(n.x) < TOL || Math.abs(n.x - L) < TOL)).map(n => n.id)), cord = [S.sup, S.inf].map(q => JSON.stringify(q)); for (const b of m.barras) if (cord.includes(JSON.stringify(b.sec))) { if (pil.has(b.i)) b.ri = 1; if (pil.has(b.j)) b.rj = 1; }
    // cordón inferior sujeto de lado: atados y cruces horizontales, que también recogen el viento de los hastiales
    const u = _constructor(m), n = (x, y) => u.n([x, y, 5]), X = [0, ...ats, L]; for (const x of ats) { const pz = m.sp++; m.tender(n(x, 0), n(x, 5), S.hor, { pz, ri: 1 }); m.tender(n(x, 5), n(x, 10), S.hor, { pz, rj: 1 }); }
    for (const y of [0, 5]) for (let i = 1; i < X.length; i++) m.crearCruz([n(X[i - 1], y), n(X[i], y), n(X[i], y + 5), n(X[i - 1], y + 5)], S.tir);
    _climaNave(m);
  });
  return m;
}

/* La nave de 25 m, con las vigas y sus cartelas atornilladas a los pilares con chapa de testa */
function ejemploNaveTesta() { const m = ejemploNaveCartelas(); m.cambiar(() => { m.nombre = 'Nave a dos aguas de 25 m con cartelas y chapa de testa'; m.uni = validarUni({ ...m.uni, rig: 'tes' }); }); return m; }

/* Planta baja de hormigón con una pantalla de 6 m, planta alta de acero que nace en ella, y una marquesina de cerchas en voladizo cogidas a la pantalla. 12 × 6 m, plantas de 4 y 3 m */
function ejemploMixta() {
  const m = new Modelo(), hor = (b, h, grado, x = {}) => ({ mat: 'hormigon', grado, tipo: 'rect', b, h, hor: { ...HOR_DEF(), ...x } }), PIL = hor(400, 400, 'HA-30'), VIG = hor(300, 550, 'HA-25'), HEB = _perfil('HEB', 'HEB 180'), IPE = _perfil('IPE', 'IPE 300'), ATA = _perfil('IPE', 'IPE 220'), TUBO = _perfil('SHS', '□80×80×5'), FINO = _perfil('SHS', '□50×50×4'), COR = _perfil('IPE', 'IPE 100');
  m.cambiar(() => {
    const u = _constructor(m), una = u.barra; u.barra = (p, q, s, x) => una(p, q, s, { pz: m.sp++, ...x }); /* cada barra, de una pieza */ m.nombre = 'Planta baja de hormigón con pantalla, planta alta de acero y marquesina';
    m.hip = [{ id: 1, nombre: 'Peso propio', tipo: 'perm', pp: 1 }, { id: 2, nombre: 'Forjados y cubierta', tipo: 'perm', pp: 0 }, { id: 3, nombre: 'Uso', tipo: 'usoB', pp: 0 }, { id: 4, nombre: 'Nieve', tipo: 'nieve', pp: 0 }, { id: 5, nombre: 'Viento +X', tipo: 'viento', pp: 0 }, { id: 6, nombre: 'Viento +Y', tipo: 'viento', pp: 0 }];
    crearPantalla(m, { p: [0, 0, 0], largo: 6, esp: 0.25, alto: 7, rumbo: 90, lado: 0 }, hor(300, 300, 'HA-30', { amb: 'XC4' }), true, null); // a la intemperie: otro ambiente
    for (const x of [6, 12]) for (const y of [0, 6]) { m.crearNudo([x, y, 0], APOYOS.empotrado.gdl); u.barra([x, y, 0], [x, y, 4], PIL); }
    for (const y of [0, 6]) u.barra([0, y, 4], [12, y, 4], VIG); for (const x of [6, 12]) u.barra([x, 0, 4], [x, 6, 4], VIG);
    for (const y of [0, 6]) { for (const x of [6, 9, 12]) u.barra([x, y, 4], [x, y, 7], HEB, { giro: 90 }); u.barra([0, y, 7], [12, y, 7], IPE); } // en las cabezas de los pilares y sobre las vigas
    for (const x of [6, 9, 12]) u.barra([x, 0, 7], [x, 6, 7], ATA, { ri: 1, rj: 1 });
    for (const y of [0.5, 3, 5.5]) crearCercha(m, situarCercha('volTri', [0, y, 6], [-3, y, 6], { h: 1, paso: 1, lado: 180 }), { sup: TUBO, inf: TUBO, mon: FINO, dia: FINO }, true);
    for (const x of [-1, -2, -3]) u.lin(2, m.barra(u.barra([x, 0.5, 6], [x, 5.5, 6], COR)[0]).pz, 0.5);
    u.barra([12, 0, 3], [13.5, 0, 3], ATA); const pz = (p, q) => m.piezas().find(z => { const a = m.pos(z.i), b = m.pos(z.j); return Math.min(V.len(V.sub(a, p)) + V.len(V.sub(b, q)), V.len(V.sub(a, q)) + V.len(V.sub(b, p))) < 1e-6; }).pz; // ménsula en el lateral de un pilar
    u.lin(2, pz([12, 0, 3], [13.5, 0, 3]), 3); u.lin(3, pz([12, 0, 3], [13.5, 0, 3]), 3);
    for (const y of [0, 6]) { u.lin(2, pz([0, y, 4], [12, y, 4]), 15); u.lin(3, pz([0, y, 4], [12, y, 4]), 9); u.lin(2, pz([0, y, 7], [12, y, 7]), 6); u.lin(4, pz([0, y, 7], [12, y, 7]), 3); }
    for (const x of [-1, -2, -3]) u.lin(4, pz([x, 0.5, 6], [x, 5.5, 6]), 0.5);
    const lat = (hip, p, q, v, dir) => m.cargas.push({ id: m._idCarga(), hip, t: 'lin', pz: pz(p, q), q1: v, q2: v, a: 0, b: 1, dir: { t: dir } });
    for (const y of [0, 6]) lat(5, [12, y, 4], [12, y, 7], 3, 'X-'); lat(5, [0, 3, 0], [0, 3, 7], 5, 'X-'); for (const x of [6, 9, 12]) lat(6, [x, 0, 4], [x, 0, 7], 3, 'Y+'); lat(6, [6, 0, 0], [6, 0, 4], 3, 'Y+'); lat(6, [12, 0, 0], [12, 0, 4], 3, 'Y+');
  });
  return m;
}
