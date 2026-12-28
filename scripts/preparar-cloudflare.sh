#!/bin/sh
# Arma dist/ para Cloudflare Pages. No despliega ni toca alucraft.com.ar.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
DIST="$ROOT/dist"
rm -rf "$DIST"
mkdir -p "$DIST"
cd "$ROOT"

rsync -a \
  index.html \
  gracias.html \
  nav.js \
  catalogo-vitrina.js \
  catalogo-iluminacion.js \
  productos.json \
  style.css \
  Logos \
  armado \
  catalogo \
  fences \
  fotosSeleccionadas \
  manualDeArmado \
  multimedia \
  multimedia-items \
  pagina2 \
  pagina3 \
  pagina4 \
  pagina5 \
  pagina6 \
  productos \
  "$DIST/"

# Cloudflare Pages sirve /seccion/ desde seccion/index.html y conserva la URL pública.
mkdir -p "$DIST/pergolas" "$DIST/contacto" "$DIST/iluminacion" "$DIST/preguntas-frecuentes"
cp "$ROOT/pagina2/pergolas.html" "$DIST/pergolas/index.html"
cp "$ROOT/pagina4/contacto.html" "$DIST/contacto/index.html"
cp "$ROOT/pagina6/iluminacion.html" "$DIST/iluminacion/index.html"
cp "$ROOT/pagina5/preguntas.html" "$DIST/preguntas-frecuentes/index.html"
cp "$ROOT/catalogo/mobiliario.html" "$DIST/catalogo/index.html"

python3 - "$ROOT" "$DIST" <<'PY'
import json, pathlib, sys
root = pathlib.Path(sys.argv[1])
dist = pathlib.Path(sys.argv[2])
data = json.loads((root / "productos.json").read_text())
source = (root / "pagina6" / "producto.html").read_text()
for product in data["productos"]:
    if product.get("grupo") != "iluminacion":
        continue
    handle = product["handle"]
    folder = dist / "iluminacion" / handle
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "index.html").write_text(source)
PY

cp "$ROOT/cloudflare/_redirects" "$DIST/_redirects"
find "$DIST" -name 'shopify-*.js' -delete
find "$DIST" -name '*.php' -delete

if [ ! -f "$ROOT/functions/api/contacto.js" ]; then
  echo "Falta functions/api/contacto.js" >&2
  exit 1
fi

echo "Listo: $DIST"
echo "Las funciones quedan en functions/ y Wrangler las toma desde la raíz del proyecto."
echo "Para previsualizar, sin publicar: npx wrangler pages dev dist"
