# Estructuras 3D

Programa de cálculo de estructuras en 3D para el navegador. HTML, CSS y JavaScript sin dependencias ni compilación: se abre con doble clic en `index.html` (Edge, `file://`). No puede necesitar servidor, internet ni módulos de JavaScript.

Todo en español y con coma decimal: pantallas, mensajes, nombres de archivos y comentarios. Las respuestas al usuario, breves y en palabras sencillas: es técnico de edificación, no programador.

## Al terminar cualquier cambio

1. `python herramientas/pruebas.py` pasa todas las pruebas (`python herramientas/pruebas.py viguetas uniones`, solo esos grupos y las generales). También comprueba que `index.html` arranca sin errores. Tiene que salir sin fallos.
2. Si se ha tocado `js/` o `css/`: `python herramientas/version.py`. Cambia la fecha visible y el `?v=` de `index.html`; sin eso el navegador puede seguir usando los archivos viejos.
3. Decir al usuario qué versión debe ver arriba a la derecha.

Lo que se dibuja y el manejo de la interfaz (ratón, menús, paneles) no lo cubren las pruebas: hay que probarlo en el navegador.

## Código

- Todos los `js/*.js` se cargan con `<script>` y comparten el ámbito global: **no repetir nombres de nivel superior** entre archivos (de dos funciones iguales queda la última, sin avisar; `pruebas.py` lo comprueba). Un archivo nuevo se añade a `index.html` y a `pruebas.html`.
- Reparto: `modelo.js` (datos y deshacer), `calculo.js` (matricial 3D), `visor.js` (3D general), `vista-union.js` (3D de una unión), `app.js` y `panel-*.js` (interfaz), `pruebas-*.js` (pruebas). El resto son módulos de cálculo por tema: `acero`, `deformada`, `uniones`, `cartelas`, `viguetas`, `articuladas` (vigas articuladas a pilar, sobre el cálculo de `viguetas`), `testa` (viga-pilar con chapa de testa, dentro de `uniones`), `empalmes` (cumbreras y empalmes de vigas, soldados o con chapas de testa, dentro de `uniones`: son uniones sin pilar, con `J.emp`), `celosia` (nudos de cercha), `cercha-pilar` (apoyo de la cercha en su pilar, dentro de `celosia`: `J.lat`, con cartela al costado, y `r.lados`, un resultado por cada cercha que llega; `J.cab`, sobre la cabeza del pilar, y `r.K`, sus chapas y tornillos), `anclajes`, `placas`, `cimentacion`, `viento`, `nieve`, `hormigon` (características, y quién nace sobre quién), `pantallas`…
- Vistas por tres nudos (`vistas.js`, `panel-vistas.js`): con «Solo este plano» activo, `vis.aisla` limita el dibujo. Todo lo que se dibuje o se pueda pinchar se filtra con `vis.veNudo(id)` y `vis.veBarra(id)`.
- Los cambios del modelo van dentro de `M.cambiar(fn)`, que guarda para deshacer y vacía `M._memo`.
- Hormigón: cada barra lleva el suyo en `sec.hor` (ambiente, consistencia, árido, cemento, recubrimiento…); la designación sale de `nombreGrado(sec)`. `imposibles(m)` dice qué no se puede construir y `M.cambiar` lo rechaza, venga de donde venga el cambio. `naceEnHormigon(m, nudo)` y `arranquesHormigon(m)` dicen dónde arranca el metal; sus nudos salen de `nudosUnion` y `nudosCelosia` en `otras`, con `hor: true`.
- Extremos de barra (`extremos.js`, `panel-extremos.js`): `ri`/`rj` valen 0 empotrado, 1 rótula, 2 deslizante; `exi`/`exj` guardan la dirección del deslizante (`d`) y lo que el usuario fija en su placa (`pl`), y se cambian con `ponerExtremo`. En el cálculo, cada dirección libre es una incógnita más (`e.des`). `sueltaEn` dice si un extremo deja de sujetar en una dirección. Al acabar el cálculo se comprueba que las reacciones cierran con las cargas (`equilibrio`): si no, es un mecanismo y se dice. En un nudo al que todas las barras llegan con rótula no hay brazo rígido. Si lo único que queda suelto es el giro de una barra sobre su eje, se sujeta (`giroEnEje`, `separarGiros`), salvo que alguna carga la haga girar; el par de media alma de una correa articulada no cuenta: lo toma la unión. Solo vale si los nudos que giran no se desplazan más que el brazo de sus propias barras articuladas. Un movimiento de más de medio metro no para el cálculo, pero sale como aviso («casi suelta»). En αcr y segundo orden cuentan también los pilares que nacen sobre una viga (`postesSobreViga`).
- Placas del acero sobre hormigón (`anclaje-hor.js`, `panel-anclaje-hor.js`): usan el mismo cálculo que las de los pilares (`placas.js`), con `zap.cara` (el hormigón tiene medidas fijas), `zap.des` (agujeros rasgados) y `zap.cose` (cono cosido con cercos). Si la placa desliza, se comprueba también corrida, con los pernos en su sitio (presión, tiro, cortante y cono), y el perfil no puede salirse del hormigón. Si dos placas comparten hormigón y el cono de las dos juntas no aguanta, `calcularBases` iguala y alarga los pernos. Lo que no se calcula sale en `otras`, con su motivo.
- Muros de hormigón (`pantallas.js`, `panel-pantalla.js`): en los textos que ve el usuario se llaman «muro», no «pantalla». Son una barra vertical con sección `tipo: 'pant'` (`b` espesor, `h` largo). En el cálculo, los nudos que tocan una pantalla se mueven con su eje como un sólido rígido (`esclavosPantalla`); los nudos `au` son los del eje que se crean para eso: no se dibujan, ni se cuentan, ni se pinchan. La zapata va girada con la pantalla: se calcula en los ejes de la zapata (`giroZapata`, `girarXY`).
- Muros y pilares (`muros.js`, `panel-muros.js`): `avisosPilarMuro` da error si un pilar ocupa el sitio de un muro y ofrece recortar el muro o hacer nacer el pilar encima. `largoMuro(m, id, lado, largo)` mueve un extremo; en la interfaz, asas A y B, medida o «Mover extremo».
- Zapatas (`cimentacion.js`, `zapata-comun.js`): las que se pisan se unen en una común (`unirZapatas`), rectangular o cada una con su forma, a elección en `M.cim.com`. Separadas a la fuerza o a distinta cota, no cumplen. `presionPlana` da la presión del suelo bajo cualquier forma. Los esfuerzos salen del reparto real de la presión, descontado el peso de la zapata (`planoSuelo`, `empujeSuelo`); de través a un muro, por el metro más cargado. El vuelco se comprueba en ELU; si varios muros se tocan y comparten zapata, el del conjunto, no el de cada uno. `calcularCimentacion` da varias pasadas: lo que la centradora de un pilar que tira hacia arriba añade al pilar interior (cada caso se mira con esa carga y sin ella), y los muros que se tocan sin compartir zapata. Al borrar nudos se olvidan sus datos de zapata (`limpiarCim`) y al copiar barras van con ellas (`copiarZapatas`). El panel dice por qué una zapata sale en rojo.
- Pernos en piezas de hormigón (`placas.js`): cono con pieza estrecha (`hefEstrecho`), descascarado lateral de los pernos con cabeza, desconchamiento, tracción y cortante a la vez, conos de placas vecinas, en una misma cara (`conosVecinos`) o en una misma zapata (`conosZapatas`), rasgados en cualquier dirección (`dirRasgado`, `cortantesPerno`) y patillas que no se tropiezan (`patillas`, `molinetes`). Lo que dimensiona el programa cumple todo; lo que fija el usuario se respeta y, si falla, se dice.
- Cerchas en voladizo: en `CERCHAS_VOL`, aparte de `CERCHAS`, para que el generador de naves no las ofrezca. Cualquiera de las dos, con `tipoCercha(k)`.
- `js/ejemplos.js` genera las obras de la carpeta `ejemplos`; si cambia una, hay que volver a escribir su archivo.
- Los módulos de cálculo no usan funciones de la interfaz: para dar formato a números, `_fx(v, d)`, no `fix`.
- Muchas líneas llevan varias sentencias: no insertar `//` en medio, usar `/* */`.
- Unidades: cálculo en kN y m; acero y uniones en N, mm y MPa.
- `mallaBarra` (en `visor.js`) es la única función que dibuja barras en los dos visores 3D.
- `tramosFlecha` y `esVoladizo` (en `acero.js`) deciden qué sostiene una barra y qué es voladizo. Los usan la comprobación de flechas y la deformada: no repetir ese criterio en otro sitio.

## Criterios del programa

- Normas: CTE y Código Estructural con sus anejos (19 hormigón, 22 acero, 26 uniones; equivalen a EN 1992-1-1, EN 1993-1-1 y EN 1993-1-8). Una fórmula o un valor de norma se comprueba en su fuente, no de memoria.
- Acero: solo comprobación, sin dimensionado automático. Lo que no cumple, en rojo.
- El programa propone y el usuario puede editarlo todo, nudo a nudo.
- Las soluciones son generales, no solo para el ejemplo que las motivó.
- Uniones soldadas por defecto. Vigas enrasadas por la cara superior.
- Cerchas en su pilar: al costado con una cartela, soldada o con chapa frontal atornillada; sobre la cabeza, con chapa de cabeza soldada o dos chapas y 4 tornillos, si es de perfiles en I o tiene un montante encima del pilar. Se puede cambiar nudo a nudo. Debajo de la chapa de cabeza el pilar sigue recibiendo lo demás: las vigas que no son de la cercha se unen a él (articuladas, entalladas por arriba; rígidas a esa altura, no cumplen) y los tirantes se anclan por debajo. Unas tornapuntas no son una cercha. Si el empuje de lado dobla el alma de un cordón en I, el programa le propone rigidizadores encima del pilar. Los rigidizadores del pilar, bajo la chapa, no se proponen si una viga o un tirante llega a su alma.
- Placas de anclaje: pernos soldados por defecto y siempre simétricos respecto a la placa; mínimo 4.
- Cimentación: no se contemplan tierras ni deslizamiento.
- Nada de hormigón nace sobre metal: ni pilares, ni muros, ni vigas que solo se sostengan en él. El metal sí nace en hormigón: en cabezas de pilar, sobre vigas, en sus caras y en muros.
- Muros de hormigón: se definen con largo, espesor y alto, y llevan su zapata (calculada o de medidas fijas). Se calculan como un pilar muy ancho. Un pilar no puede quedar metido en un muro. Las zapatas que se pisan pasan a ser una sola.
- Cada barra se dibuja de una sola pieza, solo con sus entallas.

## Orden de trabajo previsto

1. Uniones atornilladas. Hechas: vigas articuladas a pilar; viga-pilar con chapa de testa, con o sin cartela; cumbrera y empalmes con su cartela; apoyo de cerchas en pilar.
2. Hormigón. Hechas: características por elemento, estructuras posibles e imposibles, muros con su zapata, zapatas comunes, placas de anclaje del acero que nace en hormigón, apoyos deslizantes y cerchas en voladizo. Faltan: armado de vigas, pilares y muros; placa de asiento de la viga que pasa por encima de una cabeza; ménsula del extremo que desliza junto a una cara vertical. Después, madera y aluminio.
3. Memoria, planos y exportación, al final.
