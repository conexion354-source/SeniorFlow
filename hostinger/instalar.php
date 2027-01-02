<?php
// Instalación de SeniorFlow en Hostinger. Se usa una sola vez: crea las tablas
// y la cuenta de la Consola. Cuando ya hay una cuenta, deja de funcionar solo.
declare(strict_types=1);
require __DIR__ . '/api/sf.php';
header('Content-Type: text/html; charset=utf-8');
header('X-Frame-Options: DENY');

$mensaje = ''; $error = ''; $listo = false; $instalado = false;
try {
  sf_config();
  $pdo = sf_db();
  $sql = file_get_contents(__DIR__ . '/api/esquema.sql');
  foreach (array_filter(array_map('trim', preg_split('/;\s*\n/', preg_replace('/^--.*$/m', '', $sql)))) as $sentencia) $pdo->exec($sentencia);
  $instalado = (int)$pdo->query('SELECT COUNT(*) FROM sf_cuentas')->fetchColumn() > 0;
  if (!$instalado && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $clave = (string)($_POST['clave'] ?? '');
    if ($clave !== (string)($_POST['clave2'] ?? '')) throw new ErrorSF('clave', 'Las dos contraseñas no coinciden.');
    if (strlen($clave) < 8) throw new ErrorSF('clave', 'Usá una contraseña de al menos 8 caracteres.');
    $pdo->beginTransaction();
    $uid = sf_crear_cuenta_db($email, $clave);
    sf_doc_grabar('admins/' . $uid, ['email' => $email, 'creado' => gmdate('c')]);
    $pdo->commit();
    $listo = true; $instalado = true;
  }
} catch (ErrorSF $e) {
  if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
  $error = $e->getMessage();
} catch (Throwable $e) {
  if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
  $error = 'No se pudo conectar con la base de datos. Revisá los datos de api/config.php. (' . htmlspecialchars($e->getMessage()) . ')';
}
$h = fn($t) => htmlspecialchars((string)$t, ENT_QUOTES, 'UTF-8');
?><!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Instalar SeniorFlow</title>
<style>
body{margin:0;background:#f3f3f3;font:15px/1.5 "Segoe UI",system-ui,sans-serif;color:#1b1b1b;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.c{background:#fff;border:1px solid #e5e5e5;border-radius:8px;padding:24px 26px;max-width:440px;width:100%}
h1{font-size:20px;font-weight:600;margin:0 0 6px}p{margin:0 0 14px;color:#4b5563}
label{display:flex;flex-direction:column;gap:4px;margin-bottom:12px;font-size:13px;color:#5f5f5f}
input{font:inherit;font-size:15px;padding:7px 10px;border:1px solid #d1d1d1;border-bottom-color:#8a8a8a;border-radius:4px}
button,a.b{display:inline-block;background:#0067c0;color:#fff;border:0;border-radius:4px;padding:8px 18px;font:inherit;cursor:pointer;text-decoration:none}
.e{background:#fde7e9;color:#a4262c;padding:10px 12px;border-radius:6px;margin-bottom:14px}.ok{background:#dff6dd;color:#0f5a0f;padding:10px 12px;border-radius:6px;margin-bottom:14px}
</style></head><body><div class="c">
<h1>Instalar SeniorFlow</h1>
<?php if ($error): ?><div class="e"><?= $h($error) ?></div><?php endif; ?>
<?php if ($listo): ?>
  <div class="ok">Listo: se crearon las tablas y tu cuenta de la Consola.</div>
  <p>Ahora entrá a la Consola con ese email y contraseña para crear las empresas de tus clientes. Por seguridad, borrá este archivo (instalar.php) del hosting.</p>
  <a class="b" href="./?consola">Abrir la Consola</a>
<?php elseif ($instalado): ?>
  <p>SeniorFlow ya está instalado. Esta página ya no hace nada; podés borrarla del hosting.</p>
  <a class="b" href="./?consola">Abrir la Consola</a>
<?php elseif (!$error || isset($pdo)): ?>
  <p>Creá tu cuenta de la Consola. Con ella das de alta las empresas de tus clientes.</p>
  <form method="post" autocomplete="off">
    <label>Tu email<input type="email" name="email" required value="<?= $h($_POST['email'] ?? '') ?>"></label>
    <label>Contraseña (mínimo 8)<input type="password" name="clave" required minlength="8"></label>
    <label>Repetí la contraseña<input type="password" name="clave2" required minlength="8"></label>
    <button type="submit">Instalar</button>
  </form>
<?php endif; ?>
</div></body></html>
