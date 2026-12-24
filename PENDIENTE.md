# Pendiente

## Rediseño (elegido: variante B, menú flotante)
- Blanco, fondo de puntos, 4 pestañas: **Recordar**, **Colección**, **Comprar**, **Conciertos**; Ajustes en un botón de la cabecera.
- Se quitan Estadísticas y Ranking. Del ranking solo se conserva Recordar (antes «Olvidados»).
- Prototipo: https://claude.ai/artifact/K4DhC5WejNdomExc1KzCRB
- Por decidir: qué pasa con las ofertas de tienda y los avisos de stock de Comprar.

## Importar tu biblioteca de Discogs
- Traer a la app la colección de Discogs (solo importar; no escribe en Discogs).
- Vista de colección con cada disco como funda con el vinilo asomando, del color de la edición, y filtros: Picture disc, Coloreado, Limitado / numerado, RSD, Negro estándar. Precio por disco.
- Ideas técnicas: API de Discogs `GET /users/{usuario}/collection/folders/0/releases` (100 por página, con el token que ya se guarda en Ajustes); el color sale del campo `formats[].text` y los filtros de `formats[].descriptions`; evitar duplicados con la colección que ya hay (`isOwned`); precio de forma perezosa con `marketplace/stats`.

- **Conciertos** (desactivado en 2.3.0, no es viable sin Ticketmaster/Songkick): el código sigue en `js/concertsview.js` y `js/concerts.js`; para volver a activarlo hay que devolver la pestaña en `index.html` y `js/app.js`.
