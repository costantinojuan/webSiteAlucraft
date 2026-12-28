# Envíos Alucraft — qué hacer ahora (SMART + Andreani Bigger)

## Tu checklist (en orden)

1. **Abrí la planilla** `matriz-tarifas-andreani-bigger.csv` en Excel o Google Sheets.
2. En el **cotizador web de Andreani Bigger**, origen = tu depósito (Quilmes / CP que uses).
3. Para **cada fila (zona)**, cotizá con el **`cp_cotizar`** estos 4 (o 5) envíos y pegá el precio en las columnas:
   - `S1_ars` — Sillón 1 cuerpo
   - `S3_ars` — Sillón 3 cuerpos
   - `Mesa_ars` — Mesa ratona
   - `Reposera_ars` — Reposera
   - `Juego_ars` — Juego living (opcional; 2×S1 + 1×S3 + mesa)
4. Usá siempre los **bultos reales** (abajo). Si el cotizador pide un solo bulto, cotizá **cada bulto y sumá**, o el bulto más restrictivo + el resto según te deje Andreani.
5. Cuando la planilla esté completa, en **SMART Shipping Rates**:
   - Creá **1 Shipping Zone por `zona_nombre`**
   - Incluí los CPs de `cp_cotizar` + `cp_alternativos` (con y sin letra, ej. 5000 y X5000)
   - Dentro de cada zona: **1 tarifa fija por producto** (Specific product + Fixed amount)
6. Probá checkout real: S3 a Córdoba (`5000` / `X5022`), S1 a CABA (`1425`), Reposera a Mendoza (`5500`).

## Bultos para cotizar

### Sillón 1 cuerpo (3 bultos, ~19 kg)
- 87 × 67 × 28 cm — 14,5 kg
- 63 × 45 × 18 cm — 2,5 kg
- 82 × 64 × 11 cm — 2 kg

### Mesa ratona (1 bulto)
- 107,5 × 67,5 × 22 cm — 15 kg

### Sillón 3 cuerpos (3 bultos, ~39 kg)
- 187 × 87 × 18,5 cm — 26,5 kg
- 184 × 82 × 12 cm — 6 kg
- 92 × 82 × 17 cm — 6,5 kg

### Reposera (2 bultos, ~30 kg)
- 196 × 73 × 17,5 cm — 24 kg
- 175 × 71 × 23 cm — 6 kg

### Juego (opcional)
- Combinación real: **2× S1 + 1× S3 + 1× mesa** (todos los bultos de arriba)

## Tips

- Si dos CPs de la misma zona dan precios distintos, quedate con el **más alto**.
- Sumá un **buffer 10%** al cargar en SMART si querés margen / redondeo.
- No hace falta cotizar los 98 destinos: con estas **20 zonas** alcanza para arrancar.
- SMART: máximo ~100 zonas; con 20 vas sobrado.
