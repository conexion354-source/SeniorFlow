#!/usr/bin/env bash
# Arma el paquete de SeniorFlow para Hostinger (carpeta dist/ y un .zip para subir).
# Uso: bash hostinger/construir.sh [salida.zip]
set -euo pipefail
H="$(cd "$(dirname "$0")" && pwd)"
SF="$(cd "$H/.." && pwd)"
DIST="$H/dist"
TMP="$H/.build"
ZIP="${1:-$H/seniorflow-hostinger.zip}"
rm -rf "$DIST" "$TMP"; mkdir -p "$DIST" "$TMP"
for f in app.source.jsx select-sf.jsx CompraExcelModal.jsx compra-importacion.js compra-precios.js venta-precios.mjs sf-fluent.css tailwind-sf.css index.html; do cp "$SF/$f" "$TMP/"; done
cp "$H/company-runtime-config.js" "$H/firebase-config.js" "$TMP/"
C="$H/cliente"
(cd "$TMP" && npx --yes esbuild@0.28.1 app.source.jsx --bundle --format=esm --target=es2020 --minify \
  '--define:process.env.NODE_ENV="production"' \
  --alias:firebase/app="$C/app.js" --alias:firebase/auth="$C/auth.js" \
  --alias:firebase/firestore="$C/firestore.js" --alias:firebase/storage="$C/storage.js" \
  --outfile="$DIST/app.js" --log-level=error)
cp "$TMP/sf-fluent.css" "$TMP/tailwind-sf.css" "$TMP/index.html" "$DIST/"
# Web de presentación (va en la raíz del dominio; el sistema queda en /app).
if [ -d "$H/web" ]; then mkdir -p "$DIST/_web"; cp -r "$H/web/." "$DIST/_web/"; fi
# Flyer: en Hostinger guarda solo a través de SeniorFlow (sin la conexión de Firebase de otra empresa).
python3 - "$SF/ofertas.html" "$DIST/ofertas.html" <<'PY'
import re, sys
s = open(sys.argv[1], encoding='utf-8').read()
s = s.replace('const SOLO_PUENTE = false;', 'const SOLO_PUENTE = true;', 1)
s = re.sub(r'const firebaseConfig = \{.*?\};', 'const firebaseConfig = {};', s, count=1, flags=re.S)
# El logo de cada empresa sale de sus Ajustes, no del logo fijo de la instalación original.
s = re.sub(r'const COMPANY_LOGO_LIGHT = "[^"]*";', 'const COMPANY_LOGO_LIGHT = "";', s, count=1)
s = re.sub(r'const COMPANY_LOGO_DARK = "[^"]*";', 'const COMPANY_LOGO_DARK = "";', s, count=1)
assert 'const SOLO_PUENTE = true;' in s and 'mundoledcontrol' not in s and 'const COMPANY_LOGO_LIGHT = "";' in s
open(sys.argv[2], 'w', encoding='utf-8').write(s)
PY
VERSION_SF=$(grep -o "seniorflow-flyer-gestion-[0-9]\{8\}-[0-9]\+" "$SF/index.html" | head -1)
sed "s/__SF_VERSION__/$VERSION_SF/" "$H/sw.js" > "$DIST/sw.js"
cp "$SF/manifest.json" "$SF/manifest-movil.json" "$DIST/"
mkdir -p "$DIST/icons" "$DIST/assets"; cp "$SF"/icons/icon-*.png "$DIST/icons/"; cp "$SF"/assets/* "$DIST/assets/"
mkdir -p "$DIST/api" "$DIST/archivos"
cp "$H/api/index.php" "$H/api/sf.php" "$H/api/esquema.sql" "$H/api/config.ejemplo.php" "$H/api/.htaccess" "$DIST/api/"
cp "$H/archivos/.htaccess" "$DIST/archivos/.htaccess"
cp "$H/instalar.php" "$DIST/instalar.php"
cp "$H/raiz.htaccess" "$DIST/.htaccess"
cp "$H/LEEME.md" "$DIST/LEEME.md" 2>/dev/null || true
python3 - "$DIST/index.html" <<'PY'
import sys, re
p = sys.argv[1]; s = open(p, encoding='utf-8').read()
s = s.replace('<title>SeniorFlow</title>', '<title>SeniorFlow</title>')
open(p, 'w', encoding='utf-8').write(s)
PY
rm -rf "$TMP"
rm -f "$ZIP"; (cd "$DIST" && zip -qr "$ZIP" . -x '*.DS_Store')
echo "Paquete listo: $DIST y $ZIP"
