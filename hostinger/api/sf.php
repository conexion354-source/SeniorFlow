<?php
// SeniorFlow en Hostinger: base de datos, sesiones, permisos y documentos.
// El sistema guarda "documentos" (como Firestore) en una tabla de MariaDB/MySQL.
// Cada empresa trabaja en empresas/{id}/… y este archivo controla que nadie lea
// ni escriba fuera de su empresa.

declare(strict_types=1);

final class ErrorSF extends Exception {
  public string $codigo;
  public int $http;
  public function __construct(string $codigo, string $mensaje, int $http = 400) {
    parent::__construct($mensaje);
    $this->codigo = $codigo;
    $this->http = $http;
  }
}

function sf_config(): array {
  static $cfg = null;
  if ($cfg === null) {
    $ruta = __DIR__ . '/config.php';
    if (!is_file($ruta)) throw new ErrorSF('sin-config', 'Falta api/config.php (copiá config.ejemplo.php y completá los datos de la base).', 500);
    $cfg = require $ruta;
  }
  return $cfg;
}

function sf_db(): PDO {
  static $pdo = null;
  if ($pdo === null) {
    $c = sf_config();
    $dsn = $c['db_dsn'] ?? sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $c['db_host'], $c['db_nombre']);
    $pdo = new PDO($dsn, $c['db_usuario'] ?? null, $c['db_clave'] ?? null, [
      PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
      PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
      PDO::ATTR_EMULATE_PREPARES => false,
    ]);
  }
  return $pdo;
}

function sf_ahora(): string { return gmdate('Y-m-d H:i:s'); }

// JSON → PHP sin perder la diferencia entre {} y []: un objeto vacío queda como stdClass.
function sf_a_php($v) {
  if ($v instanceof stdClass) {
    $a = get_object_vars($v);
    if (!$a) return new stdClass();
    $o = [];
    foreach ($a as $k => $x) $o[$k] = sf_a_php($x);
    return $o;
  }
  if (is_array($v)) return array_map('sf_a_php', $v);
  return $v;
}
function sf_json_decode(?string $t) { if ($t === null || $t === '') return null; return sf_a_php(json_decode($t, false, 64, JSON_THROW_ON_ERROR)); }
function sf_json_encode($v): string { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR); }
function sf_es_mapa($v): bool { return $v instanceof stdClass || (is_array($v) && ($v === [] || !array_is_list($v))); }

// ---------- Rutas ----------
function sf_validar_ruta(string $ruta, bool $esDoc): array {
  $ruta = trim($ruta, '/');
  if ($ruta === '' || strlen($ruta) > 650) throw new ErrorSF('ruta', 'Ruta inválida.');
  $partes = explode('/', $ruta);
  foreach ($partes as $p) {
    if ($p === '' || $p === '.' || $p === '..' || !preg_match('/^[A-Za-z0-9_\-\.~:@+]{1,200}$/', $p)) throw new ErrorSF('ruta', 'Ruta inválida.');
  }
  $par = count($partes) % 2 === 0;
  if ($esDoc !== $par) throw new ErrorSF('ruta', $esDoc ? 'Se esperaba un documento.' : 'Se esperaba una colección.');
  return $partes;
}
function sf_coleccion_de(string $ruta): string { $p = explode('/', $ruta); array_pop($p); return implode('/', $p); }

// ---------- Documentos ----------
function sf_doc_leer(string $ruta, bool $paraActualizar = false): ?array {
  $sql = 'SELECT ruta, id, datos, version, seq, borrado FROM sf_docs WHERE ruta = ?' . ($paraActualizar ? ' FOR UPDATE' : '');
  $st = sf_db()->prepare($sql);
  $st->execute([$ruta]);
  $f = $st->fetch();
  if (!$f || (int)$f['borrado'] === 1) return null;
  $datos = sf_json_decode($f['datos'] ?? '{}');
  return ['ruta' => $f['ruta'], 'id' => $f['id'], 'datos' => is_array($datos) ? $datos : [], 'version' => (int)$f['version'], 'seq' => (int)$f['seq']];
}
function sf_version_actual(string $ruta): int {
  $st = sf_db()->prepare('SELECT version, borrado FROM sf_docs WHERE ruta = ?');
  $st->execute([$ruta]);
  $f = $st->fetch();
  return $f ? ((int)$f['borrado'] === 1 ? 0 : (int)$f['version']) : 0;
}
function sf_siguiente_seq(): int {
  $pdo = sf_db();
  $pdo->exec('UPDATE sf_secuencia SET valor = LAST_INSERT_ID(valor + 1) WHERE id = 1');
  return (int)$pdo->query('SELECT LAST_INSERT_ID()')->fetchColumn();
}
function sf_doc_grabar(string $ruta, ?array $datos): array {
  $seq = sf_siguiente_seq();
  $partes = explode('/', $ruta);
  $id = array_pop($partes);
  $col = implode('/', $partes);
  $json = $datos === null ? null : ($datos === [] ? '{}' : sf_json_encode($datos));
  if ($json !== null && strlen($json) > 900000) throw new ErrorSF('muy-grande', 'El documento es demasiado grande.');
  $st = sf_db()->prepare('INSERT INTO sf_docs (ruta, coleccion, id, datos, version, seq, borrado, actualizado) VALUES (?, ?, ?, ?, 1, ?, ?, ?)
    ON DUPLICATE KEY UPDATE datos = VALUES(datos), version = version + 1, seq = VALUES(seq), borrado = VALUES(borrado), actualizado = VALUES(actualizado)');
  $st->execute([$ruta, $col, $id, $json, $seq, $datos === null ? 1 : 0, sf_ahora()]);
  return ['ruta' => $ruta, 'version' => sf_version_actual($ruta), 'seq' => $seq];
}

// Valores especiales que manda el sistema: sumar, agregar a lista, quitar de lista, borrar campo, hora.
function sf_es_op($v): bool { return is_array($v) && isset($v['__sfOp']); }
function sf_aplicar($actual, $v) {
  if (sf_es_op($v)) {
    switch ($v['__sfOp']) {
      case 'inc': return (is_numeric($actual) ? $actual + 0 : 0) + (float)($v['x'] ?? 0);
      case 'union':
        $arr = is_array($actual) && array_is_list($actual) ? $actual : [];
        foreach (($v['x'] ?? []) as $i) { if (!in_array($i, $arr, false)) $arr[] = $i; }
        return $arr;
      case 'remove':
        $arr = is_array($actual) && array_is_list($actual) ? $actual : [];
        return array_values(array_filter($arr, fn($a) => !in_array($a, $v['x'] ?? [], false)));
      case 'delete': return ['__sfBorrar' => true];
      case 'ts': return gmdate('Y-m-d\TH:i:s.v\Z');
    }
  }
  return sf_limpiar($v);
}
function sf_limpiar($v) {
  if ($v instanceof stdClass || !is_array($v)) return $v;
  if (array_is_list($v)) return array_map('sf_limpiar', $v);
  $out = [];
  foreach ($v as $k => $x) { $r = sf_aplicar(null, $x); if (!(is_array($r) && isset($r['__sfBorrar']))) $out[$k] = $r; }
  return $out;
}
function sf_fusionar(array $base, array $cambios, bool $profundo): array {
  $out = $base;
  foreach ($cambios as $k => $v) {
    $k = (string)$k;
    if (str_contains($k, '.')) {
      $partes = explode('.', $k);
      $ultimo = array_pop($partes);
      $ref = &$out;
      foreach ($partes as $p) { if (!isset($ref[$p]) || !sf_es_mapa($ref[$p])) $ref[$p] = []; if ($ref[$p] instanceof stdClass) $ref[$p] = []; $ref = &$ref[$p]; }
      $r = sf_aplicar($ref[$ultimo] ?? null, $v);
      if (is_array($r) && isset($r['__sfBorrar'])) unset($ref[$ultimo]); else $ref[$ultimo] = $r;
      unset($ref);
      continue;
    }
    if ($profundo && is_array($v) && !array_is_list($v) && !sf_es_op($v) && isset($out[$k]) && is_array($out[$k]) && $out[$k] !== [] && !array_is_list($out[$k])) {
      $out[$k] = sf_fusionar($out[$k], $v, true);
      continue;
    }
    $r = sf_aplicar($out[$k] ?? null, $v);
    if (is_array($r) && isset($r['__sfBorrar'])) unset($out[$k]); else $out[$k] = $r;
  }
  return $out;
}

// ---------- Sesión y contexto ----------
function sf_token_de_pedido(): string {
  $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (!$h && function_exists('getallheaders')) { foreach (getallheaders() as $k => $v) { if (strtolower($k) === 'authorization') $h = $v; } }
  if (stripos($h, 'Bearer ') === 0) return trim(substr($h, 7));
  return '';
}
function sf_contexto(bool $obligatorio = true): ?array {
  static $ctx = false;
  if ($ctx !== false) return $ctx;
  $token = sf_token_de_pedido();
  $ctx = null;
  if ($token !== '') {
    $st = sf_db()->prepare('SELECT s.uid, c.email FROM sf_sesiones s JOIN sf_cuentas c ON c.uid = s.uid WHERE s.token_hash = ? AND s.expira > ?');
    $st->execute([hash('sha256', $token), sf_ahora()]);
    $f = $st->fetch();
    if ($f) {
      $ctx = ['uid' => $f['uid'], 'email' => $f['email']];
      $ctx['super'] = sf_doc_leer('admins/' . $f['uid']) !== null;
      $indice = sf_doc_leer('usuariosEmpresa/' . $f['uid']);
      $ctx['indice'] = $indice ? $indice['datos'] : null;
      $ctx['empresa'] = $indice['datos']['empresaId'] ?? '';
    }
  }
  if ($obligatorio && !$ctx) throw new ErrorSF('sin-sesion', 'La sesión venció. Volvé a ingresar.', 401);
  return $ctx;
}
function sf_empresa_activa(string $e): bool {
  static $cache = [];
  if (!array_key_exists($e, $cache)) { $d = sf_doc_leer('empresas/' . $e); $cache[$e] = $d && in_array($d['datos']['estado'] ?? 'activa', ['activa', 'prueba'], true); }
  return $cache[$e];
}
function sf_es_miembro(array $ctx, string $e): bool { return $e !== '' && $ctx['empresa'] === $e; }
function sf_es_admin_de(array $ctx, string $e): bool {
  if (!sf_es_miembro($ctx, $e)) return false;
  $uid = (string)($ctx['indice']['usuarioId'] ?? '');
  if ($uid === '') return false;
  $u = sf_doc_leer("empresas/$e/usuarios/$uid");
  return $u && strtolower((string)($u['datos']['rol'] ?? '')) === 'admin';
}

// ---------- Permisos (lo mismo que las reglas de Firebase) ----------
// $modo: leer | crear | modificar | borrar
function sf_permiso(array $ctx, string $ruta, string $modo, ?array $actual = null, ?array $nuevo = null): bool {
  $p = explode('/', $ruta);
  $n = count($p);
  $leer = $modo === 'leer';
  switch ($p[0]) {
    case 'admins':
      return $leer && $n === 2 && $p[1] === $ctx['uid'];
    case 'usuariosEmpresa':
      if ($n !== 2) return false;
      if ($leer) return $p[1] === $ctx['uid'] || $ctx['super'] || ($ctx['empresa'] !== '' && ($actual['empresaId'] ?? null) === $ctx['empresa']);
      if ($modo === 'crear') { $e = (string)($nuevo['empresaId'] ?? ''); return $ctx['super'] || ($e !== '' && sf_es_admin_de($ctx, $e) && sf_empresa_activa($e)); }
      if ($modo === 'modificar') return $ctx['super'];
      if ($modo === 'borrar') return $ctx['super'] || ($ctx['empresa'] !== '' && ($actual['empresaId'] ?? null) === $ctx['empresa'] && sf_es_admin_de($ctx, $ctx['empresa']) && $p[1] !== $ctx['uid']);
      return false;
    case 'empresas':
      if ($n < 2) return false;
      $e = $p[1];
      if ($n === 2) return $leer ? ($ctx['super'] || sf_es_miembro($ctx, $e)) : $ctx['super'];
      if ($leer) return $ctx['super'] || sf_es_miembro($ctx, $e);
      if ($p[2] === 'usuarios') return $ctx['super'] || (sf_es_admin_de($ctx, $e) && sf_empresa_activa($e));
      return $ctx['super'] || (sf_es_miembro($ctx, $e) && sf_empresa_activa($e));
  }
  return false;
}

// ---------- Cuentas ----------
function sf_nuevo_uid(): string { return 'u' . bin2hex(random_bytes(10)); }
function sf_email_valido(string $email): bool { return (bool)filter_var($email, FILTER_VALIDATE_EMAIL) && strlen($email) <= 190; }
function sf_crear_cuenta_db(string $email, string $clave): string {
  $email = strtolower(trim($email));
  if (!sf_email_valido($email)) throw new ErrorSF('auth/invalid-email', 'El email no es válido.');
  if (strlen($clave) < 6) throw new ErrorSF('auth/weak-password', 'La contraseña tiene que tener al menos 6 caracteres.');
  $st = sf_db()->prepare('SELECT 1 FROM sf_cuentas WHERE email = ?');
  $st->execute([$email]);
  if ($st->fetchColumn()) throw new ErrorSF('auth/email-already-in-use', 'Ese email ya tiene una cuenta.');
  $uid = sf_nuevo_uid();
  sf_db()->prepare('INSERT INTO sf_cuentas (uid, email, clave_hash, creado) VALUES (?, ?, ?, ?)')
    ->execute([$uid, $email, password_hash($clave, PASSWORD_DEFAULT), sf_ahora()]);
  return $uid;
}
