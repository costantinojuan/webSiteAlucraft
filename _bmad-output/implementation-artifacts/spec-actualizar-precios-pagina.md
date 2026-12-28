---
title: 'Actualizar precios de la página'
type: 'feature'
created: '2026-12-28'
status: 'done'
review_loop_iteration: 0
baseline_commit: '7300c512c0b28291c778c92e20fe3adef2617e2d'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Los precios de mobiliario en la home siguen copiados de Shopify y el hero aplica 25% off con “6 cuotas sin interés”. Eso no coincide con la lista del 14-10-26, donde el contado y el financiado a 6 meses son valores distintos y los productos van siempre con almohadones.

**Approach:** Poner en la página, para los productos que ya se venden, el precio de contado con almohadones como precio principal, y mostrar en el hero el contado junto al total financiado a 6 meses de esa misma lista.

## Boundaries & Constraints

**Always:**
- Usar solo precios C/Almoha de la lista del 14-10-26, en pesos, sin redondear.
- Actualizar únicamente: Juego de Living Exterior, Sillón 1 Cuerpo, Sillón 3 Cuerpos, Reposera y Mesa Ratona.
- Mapeo: juego = “Juego de Sillones 2/1C, 1/3C y 1/MR”; reposera = “Reposera 1 Cuerpo”; mesa = “Mesa Ratona 3 Cuerpos”.
- Precio de ficha y de tarjeta = contado. Hero = contado como monto principal y total financiado a 6 meses en la nota.
- Cada `variante.precio` de un producto debe coincidir con su `precioLista`. El financiado vive en un campo propio, igual en todas las variantes de ese producto.
- Sacar el 25% off y el texto “sin interés”, porque el financiado de la lista es más alto que el contado.

**Ask First:**
- Cambiar productos, medidas, fotos, WhatsApp o sumar ítems que hoy no están en la home.
- Tocar precios de iluminación, pérgolas o cercos.

**Never:**
- Publicar precios sin almohadones.
- Inventar un porcentaje de descuento para recrear el contado.
- Agregar sillón 2 cuerpos, comedor, camastros u otras piezas de la planilla.
- Cambiar IDs, handles o el flujo de consulta por WhatsApp.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Hero del juego | Home carga `productos.json` | Monto principal `$ 4.152.393` de contado; nota con `$ 5.345.302` en 6 cuotas | Si falta precio, ocultar el bloque de precio |
| Tarjeta del juego | Cualquier variante | Precio del juego completo = `$ 4.152.393` | N/A |
| Piezas | Sillón 1 / 3, reposera, mesa | `$ 956.231` / `$ 1.778.087` / `$ 1.263.129` / `$ 528.849` | N/A |
| Copy comercial | Home | No queda “25% off”, “Transferencia o efectivo” ni “sin interés” | N/A |
| Iluminación | Postes sin precio | Siguen sin precio visible | N/A |

</frozen-after-approval>

## Code Map

- `productos.json` -- única fuente de precios. Hoy `descuentoTransferenciaSet: 0.25` (L5), notas L7-8, y `precioLista` + todas las `variantes[].precio`: juego `5100000` L33/L67+, sillón 1 `1167000` L163+, sillón 3 `2170000` L292+, reposera `1520000` L414+, mesa `645000` L489+. Postes L532/L585 quedan `null`.
- `catalogo-vitrina.js` -- `cashPrice` L32-35 aplica el 25%. `priceOf` L149-155 lee `variante.precio` y si no `precioLista`. `renderHeroPrice` L157-184 arma label de 25% y nota de 6 cuotas con el precio de lista. `renderJuego` L305-309 y `renderPiezas` L343-347 muestran ese precio. `mount` L413-421 solo toma `grupo === "mobiliario"`. Fetch `/productos.json` L448 sin cache-bust.
- `index.html` -- copy “6 cuotas sin interés” L40 y L81; placeholder del hero L91; script `catalogo-vitrina.js?v=local1` L237.
- `catalogo-iluminacion.js` -- lee `productos.json` pero no renderiza precios. No tocar.
- Read-only: iluminación, FAQ, catálogo PDF, `shopify-inventory-sync/`.

## Tasks & Acceptance

**Execution:**
- [x] `productos.json` -- reemplazar `precioLista` y cada `variante.precio` por el contado C/Almoha; agregar el total financiado a 6 meses en producto y variantes; quitar `descuentoTransferenciaSet`; actualizar notas -- deja la fuente alineada a la lista.
- [x] `catalogo-vitrina.js` -- mostrar contado en hero y tarjetas; hero usa el financiado para la nota de 6 cuotas; eliminar `cashPrice` y el label de 25% -- el cliente ve los dos valores de la lista.
- [x] `index.html` -- cambiar “6 cuotas sin interés” por copy de contado / 6 cuotas; subir cache-bust de `catalogo-vitrina.js` -- evita copy viejo y JS cacheado.

**Acceptance Criteria:**
- Given la home cargada, when se ve el hero, then el monto grande es `$ 4.152.393` y la nota nombra `$ 5.345.302` en 6 cuotas.
- Given las tarjetas de mobiliario, when se mira el precio, then coinciden con el contado C/Almoha de la lista y no aparece un precio tachado ni un 25% off.
- Given la home, when se lee la barra superior y el hero, then no dice “sin interés” ni “Transferencia o efectivo”.
- Given iluminación, when se abre el catálogo, then los postes siguen sin precio.

## Design Notes

Valores a publicar:

| Producto | Contado | 6 meses |
|---|---|---|
| Juego living | 4152393 | 5345302 |
| Sillón 1 | 956231 | 1230939 |
| Sillón 3 | 1778087 | 2288900 |
| Reposera | 1263129 | 1626003 |
| Mesa ratona | 528849 | 680778 |

Campo nuevo sugerido: `precioFinanciado` junto a `precioLista`. El hero puede seguir mostrando el total en 6 cuotas, como hoy, no el valor de cada cuota.

## Verification

**Manual checks (if no CLI):**
- Abrir `/` y confirmar hero, tarjeta del juego y las 4 piezas con los montos de la tabla.
- Confirmar que no queda “25% off” ni “sin interés”.
- Abrir `/iluminacion/` y confirmar que no aparecen precios nuevos.

## Suggested Review Order

**Fuente de precios**

- El juego pasa a contado y financiado de la lista, siempre con almohadones.
  [`productos.json:32`](../../productos.json#L32)

- El sillón 1 usa el mismo par contado / 6 meses.
  [`productos.json:171`](../../productos.json#L171)

- El sillón 3 queda alineado a la misma lista.
  [`productos.json:309`](../../productos.json#L309)

- La reposera toma el valor de 1 cuerpo con almohadón.
  [`productos.json:440`](../../productos.json#L440)

- La mesa ratona usa el precio de 3 cuerpos.
  [`productos.json:520`](../../productos.json#L520)

**Hero y tarjetas**

- El hero muestra contado y el total financiado, sin el 25% anterior.
  [`catalogo-vitrina.js:199`](../../catalogo-vitrina.js#L199)

- El financiado de producto solo entra si el precio está confirmado.
  [`catalogo-vitrina.js:152`](../../catalogo-vitrina.js#L152)

- La tarjeta del juego sigue mostrando el contado de la variante.
  [`catalogo-vitrina.js:338`](../../catalogo-vitrina.js#L338)

- Las piezas muestran el contado unitario.
  [`catalogo-vitrina.js:376`](../../catalogo-vitrina.js#L376)

- El catálogo se pide con versión para no mezclar precios viejos.
  [`catalogo-vitrina.js:479`](../../catalogo-vitrina.js#L479)

**Copy y presentación**

- La barra superior deja de decir 6 cuotas sin interés.
  [`index.html:40`](../../index.html#L40)

- El hero anuncia contado o 6 cuotas.
  [`index.html:81`](../../index.html#L81)

- La nota del hero gana ancho para el total financiado.
  [`style.css:334`](../../pagina3/style.css#L334)
