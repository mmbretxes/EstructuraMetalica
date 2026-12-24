# Estructuras 3D

Programa de cálculo de estructuras en 3D para el navegador. HTML, CSS y JavaScript sin dependencias ni compilación: se abre con doble clic en `index.html` (Edge, `file://`). No puede necesitar servidor, internet ni módulos de JavaScript.

Todo en español y con coma decimal: pantallas, mensajes, nombres de archivos y comentarios. Las respuestas al usuario, breves y en palabras sencillas: es técnico de edificación, no programador.

## Al terminar cualquier cambio

1. `python herramientas/pruebas.py` pasa todas las pruebas (`python herramientas/pruebas.py viguetas uniones`, solo esos grupos y las generales). También comprueba que `index.html` arranca sin errores. Tiene que salir sin fallos.
2. Si se ha tocado `js/` o `css/`: `python herramientas/version.py`. Cambia la fecha visible y el `?v=` de `index.html`; sin eso el navegador puede seguir usando los archivos viejos.
3. Decir al usuario qué versión debe ver arriba a la derecha.

Lo que se dibuja y el manejo de la interfaz (ratón, menús, paneles) no lo cubren las pruebas: hay que probarlo en el navegador.

## Código

- Todos los `js/*.js` se cargan con `<script>` y comparten el ámbito global: **no repetir nombres de nivel superior** entre archivos. Un archivo nuevo se añade a `index.html` y a `pruebas.html`.
- Reparto: `modelo.js` (datos y deshacer), `calculo.js` (matricial 3D), `visor.js` (3D general), `vista-union.js` (3D de una unión), `app.js` y `panel-*.js` (interfaz), `pruebas-*.js` (pruebas). El resto son módulos de cálculo por tema: `acero`, `deformada`, `uniones`, `cartelas`, `viguetas`, `articuladas` (vigas articuladas a pilar, sobre el cálculo de `viguetas`), `testa` (viga-pilar con chapa de testa, dentro de `uniones`), `empalmes` (cumbreras y empalmes de vigas, soldados o con chapas de testa, dentro de `uniones`: son uniones sin pilar, con `J.emp`), `celosia`, `anclajes`, `placas`, `cimentacion`, `viento`, `nieve`…
- Vistas por tres nudos (`vistas.js`, `panel-vistas.js`): con «Solo este plano» activo, `vis.aisla` limita el dibujo. Todo lo que se dibuje o se pueda pinchar se filtra con `vis.veNudo(id)` y `vis.veBarra(id)`.
- Los cambios del modelo van dentro de `M.cambiar(fn)`, que guarda para deshacer y vacía `M._memo`.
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
- Placas de anclaje: pernos soldados por defecto y siempre simétricos respecto a la placa; mínimo 4.
- Cimentación: no se contemplan tierras ni deslizamiento.
- Cada barra se dibuja de una sola pieza, solo con sus entallas.

## Orden de trabajo previsto

1. Uniones atornilladas. Hechas: vigas articuladas a pilar; viga-pilar con chapa de testa, con o sin cartela; cumbrera y empalmes con su cartela. Falta: apoyo de cerchas en pilar.
2. Hormigón, madera y aluminio.
3. Memoria, planos y exportación, al final.
