#!/usr/bin/env node
/**
 * Pasa el stock actual a Inclinado.
 * - Tienda: lo que quedó en Recto (variantes originales) va a Inclinado.
 * - Depósito: laterales del producto viejo LAT-SIL van a LAT-SIL-INC.
 *
 * Uso: node scripts/move-current-stock-to-inclinado.js
 */

require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const { getSyncConfig } = require("../lib/config");
const {
  shopifyGraphQL,
  fetchAllProductsCatalog,
  resolveLocationId,
  getAvailableQuantities,
  setAvailableQuantity,
} = require("../lib/shopifyAdmin");
const { productGid } = require("../lib/gids");

function comboKey(variant) {
  const color = variant.selectedOptions.find((o) => o.name === "Color")?.value || "";
  const fabric = variant.selectedOptions.find((o) => o.name === "Almohadones")?.value || "";
  return `${color} / ${fabric}`;
}

function styleOf(variant) {
  return variant.selectedOptions.find((o) => o.name === "Respaldo")?.value || "";
}

async function moveFinishedStock(productId, locationId) {
  const data = await shopifyGraphQL(
    `
    query ($id: ID!) {
      product(id: $id) {
        title
        variants(first: 50) {
          nodes {
            id
            title
            selectedOptions { name value }
            inventoryItem { id }
          }
        }
      }
    }
  `,
    { id: productGid(productId) }
  );

  const product = data.product;
  const variants = product.variants.nodes;
  const itemGids = variants.map((v) => v.inventoryItem.id);
  const levels = await getAvailableQuantities(itemGids, locationId);

  const byCombo = new Map();
  for (const variant of variants) {
    const key = comboKey(variant);
    if (!byCombo.has(key)) byCombo.set(key, {});
    byCombo.get(key)[styleOf(variant)] = variant;
  }

  console.log(`\n${product.title}`);
  for (const [combo, pair] of byCombo.entries()) {
    const recto = pair.Recto;
    const inclinado = pair.Inclinado;
    if (!recto || !inclinado) {
      console.log(`  SKIP ${combo} (falta Recto o Inclinado)`);
      continue;
    }

    const fromQty = levels.get(recto.inventoryItem.id) ?? 0;
    const toQty = levels.get(inclinado.inventoryItem.id) ?? 0;
    const nextInclinado = fromQty + toQty;

    if (fromQty === 0) {
      console.log(`  ${combo}: Recto ya en 0, Inclinado ${toQty}`);
      continue;
    }

    await setAvailableQuantity(inclinado.inventoryItem.id, locationId, nextInclinado);
    await setAvailableQuantity(recto.inventoryItem.id, locationId, 0);
    console.log(`  ${combo}: Recto ${fromQty} → 0, Inclinado ${toQty} → ${nextInclinado}`);
  }
}

async function moveOldLaterals(locationId) {
  const catalog = await fetchAllProductsCatalog();
  const old = catalog.find((p) => p.title === "Pieza Lateral sillón");
  const inc = catalog.find((p) => p.title === "Pieza Lateral sillón inclinado");
  if (!old || !inc) {
    throw new Error("No encontré Pieza Lateral sillón y/o Pieza Lateral sillón inclinado");
  }

  const itemGids = [...old.variants, ...inc.variants].map((v) => v.inventoryItemGid).filter(Boolean);
  const levels = await getAvailableQuantities(itemGids, locationId);

  console.log("\nLaterales depósito");
  for (const skuSuffix of ["NM", "AR"]) {
    const from = old.variants.find((v) => v.sku === `LAT-SIL-${skuSuffix}`);
    const to = inc.variants.find((v) => v.sku === `LAT-SIL-INC-${skuSuffix}`);
    if (!from || !to) {
      console.log(`  SKIP ${skuSuffix}`);
      continue;
    }
    const fromQty = levels.get(from.inventoryItemGid) ?? 0;
    const toQty = levels.get(to.inventoryItemGid) ?? 0;
    const next = fromQty + toQty;
    if (fromQty === 0) {
      console.log(`  LAT-SIL-${skuSuffix}: 0, INC ya ${toQty}`);
      continue;
    }
    await setAvailableQuantity(to.inventoryItemGid, locationId, next);
    await setAvailableQuantity(from.inventoryItemGid, locationId, 0);
    console.log(`  LAT-SIL-${skuSuffix} ${fromQty} → 0, LAT-SIL-INC-${skuSuffix} ${toQty} → ${next}`);
  }
}

async function main() {
  const config = getSyncConfig();
  const catalog = await fetchAllProductsCatalog();
  const sample = catalog.flatMap((p) => p.variants).find((v) => v.inventoryItemGid);
  const locationId = await resolveLocationId(config.locationId, sample.inventoryItemGid);

  await moveFinishedStock(config.productIds.sillon1, locationId);
  await moveFinishedStock(config.productIds.sillon3, locationId);
  await moveFinishedStock(config.productIds.juego, locationId);
  await moveOldLaterals(locationId);
  console.log("\nListo: el stock quedó en Inclinado. Recto en 0.");
}

main().catch((error) => {
  console.error("\nERROR:", error.message || error);
  process.exit(1);
});
