#!/bin/bash
# Instala o actualiza SeniorFlow en un VPS con Ubuntu 24.04.
# Uso:  sudo bash instalar-vps.sh tudominio.com
# Se puede volver a correr para actualizar: no toca la base, config.php ni las fotos.
set -euo pipefail

DOMINIO="${1:-}"
PAQUETE_URL="https://raw.githubusercontent.com/conexion354-source/SeniorFlow/modo-sucursales/hostinger/paquete/seniorflow-hostinger.zip"
DIR=/var/www/seniorflow
WEB=/var/www/seniorflow-web
BASE=seniorflow
USUARIO_BASE=sf

paso() { printf '\n\033[1;34m==> %s\033[0m\n' "$1"; }
error() { printf '\n\033[1;31mERROR: %s\033[0m\n' "$1"; exit 1; }

[ "$(id -u)" -eq 0 ] || error "Corré el instalador con sudo (o como root)."
if [ -z "$DOMINIO" ]; then read -rp "Dominio (ej: seniorflows.shop): " DOMINIO; fi
DOMINIO="${DOMINIO#http://}"; DOMINIO="${DOMINIO#https://}"; DOMINIO="${DOMINIO%%/*}"
[[ "$DOMINIO" =~ ^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]] || error "El dominio '$DOMINIO' no parece válido."

paso "Instalando servidor web, PHP y base de datos (tarda unos minutos)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q apache2 libapache2-mod-php php-mysql php-mbstring php-xml mariadb-server \
  certbot python3-certbot-apache unzip curl rsync ufw dnsutils openssl
a2enmod -q rewrite headers
# Apache trae una carpeta propia en /icons/ que tapa los íconos de SeniorFlow: se desactiva.
if [ -f /etc/apache2/mods-available/alias.conf ]; then
  sed -i -E 's|^([[:space:]]*)Alias /icons/|\1# Alias /icons/|; /<Directory "\/usr\/share\/apache2\/icons">/,/<\/Directory>/ s|^([[:space:]]*)([^#[:space:]])|\1# \2|' /etc/apache2/mods-available/alias.conf
fi
systemctl enable --now apache2 mariadb

if ss -ltnp | grep -E ':80\s' | grep -qv apache2; then
  error "Otro programa está usando el puerto 80 (puede ser un contenedor de Docker). Detenelo o reinstalá el VPS con Ubuntu 24.04 sin plantilla."
fi

PHPV=$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')
cat > "/etc/php/$PHPV/apache2/conf.d/99-seniorflow.ini" <<'INI'
upload_max_filesize = 8M
post_max_size = 10M
expose_php = Off
INI

paso "Descargando SeniorFlow"
TMP=$(mktemp -d)
curl -fsSL "$PAQUETE_URL" -o "$TMP/sf.zip" || error "No se pudo descargar el paquete."
unzip -q "$TMP/sf.zip" -d "$TMP/sf"
mkdir -p "$DIR/archivos"
rsync -a --exclude 'api/config.php' --exclude 'archivos/*/' --exclude '_web/' "$TMP/sf/" "$DIR/"
rm -rf "$DIR/_web"
if [ -d "$TMP/sf/_web" ]; then mkdir -p "$WEB"; rsync -a --delete "$TMP/sf/_web/" "$WEB/"; chown -R root:root "$WEB"; fi
rm -rf "$TMP"

paso "Preparando la base de datos"
if [ ! -f "$DIR/api/config.php" ]; then
  CLAVE=$(openssl rand -hex 20)
  mysql <<SQL
CREATE DATABASE IF NOT EXISTS \`$BASE\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$USUARIO_BASE'@'localhost' IDENTIFIED BY '$CLAVE';
ALTER USER '$USUARIO_BASE'@'localhost' IDENTIFIED BY '$CLAVE';
GRANT ALL PRIVILEGES ON \`$BASE\`.* TO '$USUARIO_BASE'@'localhost';
FLUSH PRIVILEGES;
SQL
  cat > "$DIR/api/config.php" <<PHP
<?php
return [
  'db_host' => 'localhost',
  'db_nombre' => '$BASE',
  'db_usuario' => '$USUARIO_BASE',
  'db_clave' => '$CLAVE',
  'dias_sesion' => 30,
];
PHP
  echo "Base creada. La clave quedó guardada solo en $DIR/api/config.php"
else
  echo "Ya estaba configurada: no se toca."
fi
# Si ya se instaló antes, instalar.php no debe quedar en el servidor.
CUENTAS=$(mysql -N "$BASE" -e "SELECT COUNT(*) FROM sf_cuentas" 2>/dev/null || echo 0)
if [ "${CUENTAS:-0}" -gt 0 ]; then rm -f "$DIR/instalar.php"; fi

chown -R root:root "$DIR"
chown root:www-data "$DIR/api/config.php"; chmod 640 "$DIR/api/config.php"
chown -R www-data:www-data "$DIR/archivos"
find "$DIR" -type d -exec chmod 755 {} +

paso "Configurando el sitio $DOMINIO"
# La web de presentación en la raíz y el sistema en /app (si no hay web, el sistema queda en la raíz).
if [ -d "$WEB" ] && [ -f "$WEB/index.html" ]; then RAIZ="$WEB"; ALIAS_APP="Alias /app $DIR"; URL_APP="/app"; else RAIZ="$DIR"; ALIAS_APP=""; URL_APP=""; fi
SITIO="  ServerName $DOMINIO
  ServerAlias www.$DOMINIO
  DocumentRoot $RAIZ
  $ALIAS_APP
  <Directory $RAIZ>
    AllowOverride All
    Require all granted
  </Directory>
  <Directory $DIR>
    AllowOverride All
    Require all granted
  </Directory>
  ErrorLog \${APACHE_LOG_DIR}/seniorflow-error.log
  CustomLog \${APACHE_LOG_DIR}/seniorflow-acceso.log combined"
printf '<VirtualHost *:80>\n%s\n</VirtualHost>\n' "$SITIO" > /etc/apache2/sites-available/seniorflow.conf
# Con certificado ya sacado, la versión https se escribe igual que la http (así toma los cambios).
if [ -f "/etc/letsencrypt/live/$DOMINIO/fullchain.pem" ]; then
  a2enmod -q ssl >/dev/null
  OPC=""; [ -f /etc/letsencrypt/options-ssl-apache.conf ] && OPC="  Include /etc/letsencrypt/options-ssl-apache.conf"
  printf '<IfModule mod_ssl.c>\n<VirtualHost *:443>\n%s\n  SSLCertificateFile /etc/letsencrypt/live/%s/fullchain.pem\n  SSLCertificateKeyFile /etc/letsencrypt/live/%s/privkey.pem\n%s\n</VirtualHost>\n</IfModule>\n' "$SITIO" "$DOMINIO" "$DOMINIO" "$OPC" > /etc/apache2/sites-available/seniorflow-le-ssl.conf
  a2ensite -q seniorflow-le-ssl >/dev/null
fi
a2dissite -q 000-default >/dev/null 2>&1 || true
a2ensite -q seniorflow
apache2ctl configtest
systemctl reload apache2

paso "Firewall"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
echo "Abiertos: SSH, 80 y 443."

paso "Certificado SSL (candado)"
IP=$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
DOMINIOS=()
apunta() { dig +short A "$1" @8.8.8.8 | grep -E '^[0-9.]+$' | grep -qx "$IP"; }
apunta "$DOMINIO" && DOMINIOS+=(-d "$DOMINIO")
apunta "www.$DOMINIO" && DOMINIOS+=(-d "www.$DOMINIO")
if [ ${#DOMINIOS[@]} -eq 0 ]; then
  printf '\n\033[1;33mEl dominio %s todavía no apunta a este servidor (%s).\033[0m\n' "$DOMINIO" "$IP"
  echo "Creá el registro A en la zona DNS del dominio, esperá unos minutos y volvé a correr este instalador."
  exit 0
fi
# El paso a https lo hace el .htaccess de SeniorFlow: certbot solo pone el certificado.
if [ -d "/etc/letsencrypt/live/$DOMINIO" ] && grep -rqs "ServerName $DOMINIO" /etc/apache2/sites-enabled/*-le-ssl.conf; then
  echo "El certificado ya estaba puesto (se renueva solo)."
elif ! certbot --apache "${DOMINIOS[@]}" --non-interactive --agree-tos --register-unsafely-without-email --no-redirect --expand --cert-name "$DOMINIO"; then
  apache2ctl configtest && systemctl reload apache2 || true
  printf '\n\033[1;33mEl certificado no se pudo renovar ahora; el sitio sigue con el que tenía.\033[0m\n'
fi

printf '\n\033[1;32mListo. SeniorFlow está instalado.\033[0m\n'
if [ -f "$DIR/instalar.php" ]; then
  echo "Último paso: abrí https://$DOMINIO$URL_APP/instalar.php y creá tu cuenta de la Consola."
else
  echo "Actualizado. Web: https://$DOMINIO  ·  Sistema: https://$DOMINIO$URL_APP/  ·  Consola: https://$DOMINIO$URL_APP/?consola"
fi
