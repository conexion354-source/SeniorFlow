# SeniorFlow en Hostinger

Una sola instalación para todos tus clientes nuevos. Cada empresa entra con su
email y contraseña y solo ve sus datos. No usa Firebase ni GitHub.

## Qué hay en el paquete

- `index.html`, `app.js`, `*.css`, `assets/`, `icons/`: el sistema.
- `api/`: el servidor (PHP) que guarda los datos en tu base MySQL y controla los permisos.
- `archivos/`: acá se guardan las fotos de productos, una carpeta por empresa.
- `instalar.php`: se usa una sola vez para crear las tablas y tu cuenta de la Consola.

## Instalación (una sola vez)

1. **PHP:** en hPanel → Avanzado → Configuración de PHP, elegí **PHP 8.2 o más nuevo**.
2. **Base de datos:** hPanel → Bases de datos → Administración. Creá una base MySQL nueva.
   Anotá el **nombre de la base**, el **usuario** y la **contraseña**.
3. **Subir el sistema:** hPanel → Archivos → Administrador de archivos. Entrá a
   `public_html` (o a la carpeta del subdominio, por ejemplo `app.tudominio.com.ar`),
   subí `seniorflow-hostinger.zip` y descomprimilo ahí.
4. **Conectar la base:** en la carpeta `api`, copiá `config.ejemplo.php` con el nombre
   `config.php` y completá los tres datos del paso 2. Guardá.
5. **Certificado SSL:** hPanel → Seguridad → SSL. Activalo (es gratis). El sistema
   siempre abre con https.
6. **Instalar:** abrí `https://tudominio/instalar.php`, poné tu email y una contraseña
   (mínimo 8 caracteres). Eso crea las tablas y tu cuenta de la Consola.
   Después **borrá `instalar.php`** del Administrador de archivos.
7. **Consola:** entrá a `https://tudominio/?consola` con esa cuenta y creá la primera
   empresa con «Crear sistema». Copiá los datos de acceso y mandáselos a tu cliente.

## Uso diario

- **Nuevo cliente:** Consola → «Crear sistema». El administrador del cliente después
  crea sus propios usuarios en Ajustes → Usuarios (cada uno con su email).
- **No pagó:** Consola → Estado → «Suspendida». Puede consultar pero no cargar nada.
  Volvé a «Activa» cuando pague.
- **Se olvidó la contraseña:** Consola → «Contraseña nueva».
- **Módulos:** en la Consola se prenden y apagan (Sucursales, Facturación ARCA, App de celular).

## Actualizar a una versión nueva

Subí y reemplazá los archivos del paquete nuevo **sin tocar** `api/config.php` ni la
carpeta `archivos/`. No hace falta volver a correr `instalar.php`.

## Respaldos

Con los planes Unlimited o Pro Hostinger hace copias diarias (hPanel → Archivos →
Copias de seguridad). Además, conviene bajar una copia de la base una vez por semana
desde hPanel → Bases de datos → phpMyAdmin → Exportar.

## Seguridad

- Las contraseñas se guardan cifradas (no se pueden leer, ni siquiera desde la base).
- Cada pedido al servidor revisa quién es y de qué empresa es: una empresa nunca puede
  leer ni modificar datos de otra.
- Tras 5 intentos fallidos de contraseña, la cuenta espera 5 minutos.
- `api/config.php` y los archivos internos no se pueden abrir desde el navegador.
