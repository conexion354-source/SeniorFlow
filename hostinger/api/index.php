<?php
// Punto de entrada de la API de SeniorFlow en Hostinger.
// Recibe pedidos JSON por POST: {"accion": "...", ...} con la sesión en
// "Authorization: Bearer <token>".
declare(strict_types=1);
require __DIR__ . '/sf.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function responder(array $datos, int $http = 200): void {
  http_response_code($http);
  echo sf_json_encode($datos);
  exit;
}

try {
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') throw new ErrorSF('metodo', 'Usá POST.', 405);
  $cuerpo = file_get_contents('php://input');
  if (strlen($cuerpo) > 12 * 1024 * 1024) throw new ErrorSF('muy-grande', 'El pedido es demasiado grande.', 413);
  $in = sf_json_decode($cuerpo);
  if (!is_array($in)) throw new ErrorSF('pedido', 'Pedido inválido.');
  $accion = (string)($in['accion'] ?? '');
  $pdo = sf_db();

  switch ($accion) {
    // ---------- Sesión ----------
    case 'ingresar': {
      $email = strtolower(trim((string)($in['email'] ?? '')));
      $clave = (string)($in['clave'] ?? '');
      $st = $pdo->prepare('SELECT uid, email, clave_hash, intentos, bloqueado_hasta FROM sf_cuentas WHERE email = ?');
      $st->execute([$email]);
      $c = $st->fetch();
      if ($c && $c['bloqueado_hasta'] && $c['bloqueado_hasta'] > sf_ahora()) throw new ErrorSF('auth/too-many-requests', 'Demasiados intentos. Esperá unos minutos.', 429);
      if (!$c || !password_verify($clave, $c['clave_hash'])) {
        if ($c) {
          $intentos = (int)$c['intentos'] + 1;
          $bloqueo = $intentos >= 5 ? gmdate('Y-m-d H:i:s', time() + 300) : null;
          $pdo->prepare('UPDATE sf_cuentas SET intentos = ?, bloqueado_hasta = ? WHERE uid = ?')->execute([$bloqueo ? 0 : $intentos, $bloqueo, $c['uid']]);
        }
        usleep(300000);
        throw new ErrorSF('auth/invalid-credential', 'Email o contraseña incorrectos.', 401);
      }
      if (password_needs_rehash($c['clave_hash'], PASSWORD_DEFAULT)) {
        $pdo->prepare('UPDATE sf_cuentas SET clave_hash = ? WHERE uid = ?')->execute([password_hash($clave, PASSWORD_DEFAULT), $c['uid']]);
      }
      $pdo->prepare('UPDATE sf_cuentas SET intentos = 0, bloqueado_hasta = NULL WHERE uid = ?')->execute([$c['uid']]);
      $token = bin2hex(random_bytes(32));
      $dias = (int)(sf_config()['dias_sesion'] ?? 30);
      $pdo->prepare('INSERT INTO sf_sesiones (token_hash, uid, creado, expira) VALUES (?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $c['uid'], sf_ahora(), gmdate('Y-m-d H:i:s', time() + $dias * 86400)]);
      $pdo->prepare('DELETE FROM sf_sesiones WHERE expira < ?')->execute([sf_ahora()]);
      responder(['ok' => true, 'token' => $token, 'uid' => $c['uid'], 'email' => $c['email']]);
    }
    case 'yo': {
      $ctx = sf_contexto();
      responder(['ok' => true, 'uid' => $ctx['uid'], 'email' => $ctx['email']]);
    }
    case 'salir': {
      $token = sf_token_de_pedido();
      if ($token) $pdo->prepare('DELETE FROM sf_sesiones WHERE token_hash = ?')->execute([hash('sha256', $token)]);
      responder(['ok' => true]);
    }
    case 'crearCuenta': {
      // Da de alta la cuenta de otra persona: la consola, o el administrador de una empresa.
      $ctx = sf_contexto();
      $puede = $ctx['super'] || ($ctx['empresa'] !== '' && sf_es_admin_de($ctx, $ctx['empresa']) && sf_empresa_activa($ctx['empresa']));
      if (!$puede) throw new ErrorSF('permiso', 'No tenés permiso para crear usuarios.', 403);
      if (!$ctx['super']) {
        // Tope de usuarios del plan de la empresa.
        $emp = sf_doc_leer('empresas/' . $ctx['empresa']);
        $max = (int)($emp['datos']['maxUsuarios'] ?? 0);
        if ($max > 0) {
          $usados = 0;
          $st = $pdo->query("SELECT datos FROM sf_docs WHERE coleccion = 'usuariosEmpresa' AND borrado = 0");
          while ($f = $st->fetch()) { $d = sf_json_decode($f['datos']); if (is_array($d) && ($d['empresaId'] ?? '') === $ctx['empresa']) $usados++; }
          if ($usados >= $max) throw new ErrorSF('limite-usuarios', "Tu plan permite hasta $max usuarios. Para sumar más, pedile a SeniorFlow que te pase a un plan mayor.", 403);
        }
      }
      $uid = sf_crear_cuenta_db((string)($in['email'] ?? ''), (string)($in['clave'] ?? ''));
      responder(['ok' => true, 'uid' => $uid, 'email' => strtolower(trim((string)$in['email']))]);
    }
    case 'cambiarClave': {
      $ctx = sf_contexto();
      $st = $pdo->prepare('SELECT clave_hash FROM sf_cuentas WHERE uid = ?');
      $st->execute([$ctx['uid']]);
      if (!password_verify((string)($in['actual'] ?? ''), (string)$st->fetchColumn())) throw new ErrorSF('auth/wrong-password', 'La contraseña actual no es correcta.', 401);
      $nueva = (string)($in['nueva'] ?? '');
      if (strlen($nueva) < 6) throw new ErrorSF('auth/weak-password', 'La contraseña tiene que tener al menos 6 caracteres.');
      $pdo->prepare('UPDATE sf_cuentas SET clave_hash = ? WHERE uid = ?')->execute([password_hash($nueva, PASSWORD_DEFAULT), $ctx['uid']]);
      responder(['ok' => true]);
    }
    case 'restablecerClave': {
      // La consola pone una contraseña nueva; el administrador de una empresa, a los usuarios de su empresa.
      $ctx = sf_contexto();
      $email = strtolower(trim((string)($in['email'] ?? '')));
      $nueva = (string)($in['clave'] ?? '');
      if (strlen($nueva) < 6) throw new ErrorSF('auth/weak-password', 'La contraseña tiene que tener al menos 6 caracteres.');
      $st = $pdo->prepare('SELECT uid FROM sf_cuentas WHERE email = ?');
      $st->execute([$email]);
      $uid = (string)$st->fetchColumn();
      if ($uid === '') throw new ErrorSF('auth/user-not-found', 'No existe una cuenta con ese email.', 404);
      $puede = $ctx['super'];
      if (!$puede && $ctx['empresa'] !== '' && sf_es_admin_de($ctx, $ctx['empresa'])) {
        $idx = sf_doc_leer('usuariosEmpresa/' . $uid);
        $puede = $idx && ($idx['datos']['empresaId'] ?? '') === $ctx['empresa'];
      }
      if (!$puede) throw new ErrorSF('permiso', 'No tenés permiso para cambiar esa contraseña.', 403);
      $pdo->prepare('UPDATE sf_cuentas SET clave_hash = ?, intentos = 0, bloqueado_hasta = NULL WHERE uid = ?')->execute([password_hash($nueva, PASSWORD_DEFAULT), $uid]);
      $pdo->prepare('DELETE FROM sf_sesiones WHERE uid = ?')->execute([$uid]);
      responder(['ok' => true]);
    }

    // ---------- Consola ----------
    case 'resumenEmpresas': {
      // Números de cada empresa para la Consola: usuarios, productos, última actividad y último ingreso.
      $ctx = sf_contexto();
      if (!$ctx['super']) throw new ErrorSF('permiso', 'Solo la Consola puede ver esto.', 403);
      $res = [];
      $st = $pdo->query("SELECT SUBSTRING_INDEX(SUBSTRING_INDEX(ruta, '/', 2), '/', -1) AS emp,
          COUNT(*) AS docs, MAX(actualizado) AS ultima,
          SUM(SUBSTRING_INDEX(coleccion, '/', -1) = 'usuarios' AND coleccion LIKE 'empresas/%/usuarios' AND (LENGTH(coleccion) - LENGTH(REPLACE(coleccion, '/', ''))) = 2) AS usuarios,
          SUM(SUBSTRING_INDEX(coleccion, '/', -1) = 'productos' AND (LENGTH(coleccion) - LENGTH(REPLACE(coleccion, '/', ''))) = 2) AS productos
        FROM sf_docs WHERE borrado = 0 AND ruta LIKE 'empresas/%/%' GROUP BY emp");
      while ($f = $st->fetch()) {
        $res[$f['emp']] = ['documentos' => (int)$f['docs'], 'usuarios' => (int)$f['usuarios'], 'productos' => (int)$f['productos'], 'ultimaActividad' => $f['ultima'], 'ultimoIngreso' => null];
      }
      $miembros = [];
      $st = $pdo->query("SELECT id, datos FROM sf_docs WHERE coleccion = 'usuariosEmpresa' AND borrado = 0");
      while ($f = $st->fetch()) { $d = sf_json_decode($f['datos']); if (is_array($d) && !empty($d['empresaId'])) $miembros[$f['id']] = (string)$d['empresaId']; }
      $st = $pdo->query('SELECT uid, MAX(creado) AS ult FROM sf_sesiones GROUP BY uid');
      while ($f = $st->fetch()) {
        $emp = $miembros[$f['uid']] ?? '';
        if ($emp === '') continue;
        if (!isset($res[$emp])) $res[$emp] = ['documentos' => 0, 'usuarios' => 0, 'productos' => 0, 'ultimaActividad' => null, 'ultimoIngreso' => null];
        if ($res[$emp]['ultimoIngreso'] === null || $f['ult'] > $res[$emp]['ultimoIngreso']) $res[$emp]['ultimoIngreso'] = $f['ult'];
      }
      responder(['ok' => true, 'empresas' => $res ?: new stdClass()]);
    }
    case 'cambiarAdminEmpresa': {
      // Cambia el email (y nombre) del administrador de una empresa: la cuenta de ingreso y sus fichas.
      $ctx = sf_contexto();
      if (!$ctx['super']) throw new ErrorSF('permiso', 'Solo la Consola puede hacer esto.', 403);
      $empId = (string)($in['empresaId'] ?? '');
      if (!preg_match('/^[A-Za-z0-9_\-]{1,120}$/', $empId)) throw new ErrorSF('pedido', 'Empresa inválida.');
      $email = strtolower(trim((string)($in['email'] ?? '')));
      if (!sf_email_valido($email)) throw new ErrorSF('auth/invalid-email', 'El email no es válido.');
      $nombre = trim((string)($in['nombre'] ?? ''));
      $pdo->beginTransaction();
      try {
        $emp = sf_doc_leer("empresas/$empId", true);
        if (!$emp) throw new ErrorSF('no-existe', 'No existe esa empresa.', 404);
        $datos = $emp['datos'];
        $uid = (string)($datos['adminUid'] ?? '');
        if ($uid === '') {
          $st = $pdo->prepare('SELECT uid FROM sf_cuentas WHERE email = ?');
          $st->execute([strtolower((string)($datos['adminEmail'] ?? ''))]);
          $uid = (string)$st->fetchColumn();
        }
        if ($uid === '') throw new ErrorSF('no-existe', 'No se encontró la cuenta del administrador.', 404);
        $st = $pdo->prepare('SELECT uid FROM sf_cuentas WHERE email = ? AND uid <> ?');
        $st->execute([$email, $uid]);
        if ($st->fetchColumn()) throw new ErrorSF('auth/email-already-in-use', 'Ese email ya lo usa otra cuenta.');
        $pdo->prepare('UPDATE sf_cuentas SET email = ? WHERE uid = ?')->execute([$email, $uid]);
        $datos['adminEmail'] = $email; $datos['adminUid'] = $uid;
        if ($nombre !== '') $datos['adminNombre'] = $nombre;
        $datos['modificado'] = gmdate('c');
        sf_doc_grabar("empresas/$empId", $datos);
        $idx = sf_doc_leer("usuariosEmpresa/$uid", true);
        if ($idx) {
          $idxDatos = $idx['datos']; $idxDatos['email'] = $email;
          sf_doc_grabar("usuariosEmpresa/$uid", $idxDatos);
          $usuarioId = (string)($idxDatos['usuarioId'] ?? 'admin');
          $u = sf_doc_leer("empresas/$empId/usuarios/$usuarioId", true);
          if ($u) {
            $uDatos = $u['datos']; $uDatos['email'] = $email; $uDatos['username'] = $email;
            if ($nombre !== '') $uDatos['nombre'] = $nombre;
            sf_doc_grabar("empresas/$empId/usuarios/$usuarioId", $uDatos);
          }
        }
        $pdo->commit();
      } catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
      responder(['ok' => true, 'uid' => $uid, 'email' => $email]);
    }
    case 'eliminarEmpresa': {
      // Borra una empresa con todos sus datos, fotos y cuentas de ingreso. No se puede deshacer.
      $ctx = sf_contexto();
      if (!$ctx['super']) throw new ErrorSF('permiso', 'Solo la Consola puede hacer esto.', 403);
      $empId = (string)($in['empresaId'] ?? '');
      if (!preg_match('/^[A-Za-z0-9_\-]{1,120}$/', $empId)) throw new ErrorSF('pedido', 'Empresa inválida.');
      $emp = sf_doc_leer("empresas/$empId");
      if (!$emp) throw new ErrorSF('no-existe', 'No existe esa empresa.', 404);
      if (trim((string)($in['confirmar'] ?? '')) !== trim((string)($emp['datos']['nombre'] ?? ''))) throw new ErrorSF('pedido', 'El nombre escrito no coincide con el de la empresa.');
      $prefijo = "empresas/$empId/";
      $pdo->beginTransaction();
      try {
        $st = $pdo->prepare('SELECT ruta FROM sf_docs WHERE borrado = 0 AND (ruta = ? OR LEFT(ruta, CHAR_LENGTH(?)) = ?)');
        $st->execute(["empresas/$empId", $prefijo, $prefijo]);
        $rutas = $st->fetchAll(PDO::FETCH_COLUMN);
        foreach ($rutas as $r) sf_doc_grabar((string)$r, null);
        $cuentas = 0;
        $st = $pdo->query("SELECT id, datos FROM sf_docs WHERE coleccion = 'usuariosEmpresa' AND borrado = 0");
        foreach ($st->fetchAll() as $f) {
          $d = sf_json_decode($f['datos']);
          if (!is_array($d) || ($d['empresaId'] ?? '') !== $empId) continue;
          sf_doc_grabar('usuariosEmpresa/' . $f['id'], null);
          if (sf_doc_leer('admins/' . $f['id']) !== null) continue; // nunca borrar la cuenta de la Consola
          $pdo->prepare('DELETE FROM sf_sesiones WHERE uid = ?')->execute([$f['id']]);
          $pdo->prepare('DELETE FROM sf_cuentas WHERE uid = ?')->execute([$f['id']]);
          $cuentas++;
        }
        $pdo->prepare('DELETE FROM sf_archivos WHERE LEFT(ruta, CHAR_LENGTH(?)) = ?')->execute([$prefijo, $prefijo]);
        $pdo->commit();
      } catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
      $carpeta = dirname(__DIR__) . '/archivos/' . $empId;
      if (is_dir($carpeta)) { foreach (glob("$carpeta/*") ?: [] as $a) { if (is_file($a)) @unlink($a); } @rmdir($carpeta); }
      responder(['ok' => true, 'documentos' => count($rutas), 'cuentas' => $cuentas]);
    }

    // ---------- Lectura ----------
    case 'leerDoc': {
      $ctx = sf_contexto();
      $ruta = implode('/', sf_validar_ruta((string)($in['ruta'] ?? ''), true));
      $d = sf_doc_leer($ruta);
      if (!sf_permiso($ctx, $ruta, 'leer', $d['datos'] ?? null)) $d = null;
      responder(['ok' => true, 'doc' => $d ? ['id' => $d['id'], 'datos' => $d['datos'] ?: new stdClass(), 'version' => $d['version']] : null, 'seq' => (int)$pdo->query('SELECT valor FROM sf_secuencia WHERE id = 1')->fetchColumn()]);
    }
    case 'leerColeccion': {
      $ctx = sf_contexto();
      $col = implode('/', sf_validar_ruta((string)($in['ruta'] ?? ''), false));
      $seqGlobal = (int)$pdo->query('SELECT valor FROM sf_secuencia WHERE id = 1')->fetchColumn();
      $st = $pdo->prepare('SELECT ruta, id, datos, version FROM sf_docs WHERE coleccion = ? AND borrado = 0');
      $st->execute([$col]);
      $docs = [];
      $donde = is_array($in['donde'] ?? null) ? array_slice($in['donde'], 0, 5) : [];
      while ($f = $st->fetch()) {
        $datos = sf_json_decode($f['datos'] ?? '{}');
        if (!sf_permiso($ctx, $f['ruta'], 'leer', is_array($datos) ? $datos : null)) continue;
        foreach ($donde as $w) { if (!is_array($w) || count($w) !== 2 || !is_array($datos) || ($datos[(string)$w[0]] ?? null) !== $w[1]) continue 2; }
        $docs[] = ['id' => $f['id'], 'datos' => $datos ?: new stdClass(), 'version' => (int)$f['version']];
      }
      responder(['ok' => true, 'docs' => $docs, 'seq' => $seqGlobal]);
    }
    case 'cambios': {
      // Lo que cambió desde la última vez, para cada colección o documento que la pantalla está mirando.
      $ctx = sf_contexto();
      $global = (int)$pdo->query('SELECT valor FROM sf_secuencia WHERE id = 1')->fetchColumn();
      $desde = (int)($in['desde'] ?? 0);
      if ($desde >= $global) responder(['ok' => true, 'seq' => $global, 'cambios' => []]);
      $vigilados = is_array($in['vigilados'] ?? null) ? array_slice($in['vigilados'], 0, 200) : [];
      $cambios = [];
      $stCol = $pdo->prepare('SELECT ruta, id, datos, version, borrado FROM sf_docs WHERE coleccion = ? AND seq > ? AND seq <= ? ORDER BY seq LIMIT 5000');
      $stDoc = $pdo->prepare('SELECT ruta, id, datos, version, borrado FROM sf_docs WHERE ruta = ? AND seq > ? AND seq <= ?');
      foreach ($vigilados as $v) {
        $ruta = (string)($v['ruta'] ?? '');
        $esDoc = ($v['tipo'] ?? '') === 'doc';
        try { $ruta = implode('/', sf_validar_ruta($ruta, $esDoc)); } catch (ErrorSF $e) { continue; }
        $st = $esDoc ? $stDoc : $stCol;
        $st->execute([$ruta, max(0, (int)($v['seq'] ?? $desde)), $global]);
        $lista = [];
        while ($f = $st->fetch()) {
          $datos = (int)$f['borrado'] === 1 ? null : sf_json_decode($f['datos'] ?? '{}');
          $puede = sf_permiso($ctx, $f['ruta'], 'leer', is_array($datos) ? $datos : null);
          $lista[] = ($puede && $datos !== null) ? ['id' => $f['id'], 'datos' => $datos ?: new stdClass(), 'version' => (int)$f['version']] : ['id' => $f['id'], 'borrado' => true];
        }
        if ($lista) $cambios[] = ['ruta' => $ruta, 'tipo' => $esDoc ? 'doc' : 'col', 'docs' => $lista];
      }
      responder(['ok' => true, 'seq' => $global, 'cambios' => $cambios]);
    }

    // ---------- Escritura (una o varias operaciones, todas o ninguna) ----------
    case 'escribir': {
      $ctx = sf_contexto();
      $ops = is_array($in['ops'] ?? null) ? $in['ops'] : [];
      if (!$ops || count($ops) > 500) throw new ErrorSF('pedido', 'Operaciones inválidas.');
      $pdo->beginTransaction();
      try {
        $resultados = [];
        foreach ($ops as $op) {
          $tipo = (string)($op['tipo'] ?? '');
          $ruta = implode('/', sf_validar_ruta((string)($op['ruta'] ?? ''), true));
          $actualDoc = sf_doc_leer($ruta, true);
          $actual = $actualDoc['datos'] ?? null;
          if (array_key_exists('siVersion', $op) && $op['siVersion'] !== null) {
            $esperada = (int)$op['siVersion'];
            if (($actualDoc['version'] ?? 0) !== $esperada) throw new ErrorSF('conflicto', 'El dato cambió mientras se guardaba. Se vuelve a intentar.', 409);
          }
          if ($tipo === 'borrar') {
            if ($actualDoc === null) { $resultados[] = ['ruta' => $ruta, 'version' => 0]; continue; }
            if (!sf_permiso($ctx, $ruta, 'borrar', $actual)) throw new ErrorSF('permiso', 'No tenés permiso para borrar esto.', 403);
            $r = sf_doc_grabar($ruta, null);
            $resultados[] = ['ruta' => $ruta, 'version' => 0, 'seq' => $r['seq']];
            continue;
          }
          $datosIn = $op['datos'] ?? [];
          if ($datosIn instanceof stdClass) $datosIn = [];
          if (!is_array($datosIn) || ($datosIn !== [] && array_is_list($datosIn))) throw new ErrorSF('pedido', 'Datos inválidos.');
          if ($tipo === 'set') {
            $nuevo = !empty($op['merge']) ? sf_fusionar($actual ?? [], $datosIn, true) : sf_limpiar($datosIn);
          } elseif ($tipo === 'update') {
            if ($actualDoc === null) throw new ErrorSF('no-existe', 'El documento que se quiere modificar no existe.', 404);
            $nuevo = sf_fusionar($actual, $datosIn, false);
          } else {
            throw new ErrorSF('pedido', 'Operación desconocida.');
          }
          if ($nuevo instanceof stdClass) $nuevo = [];
          $modo = $actualDoc === null ? 'crear' : 'modificar';
          if (!sf_permiso($ctx, $ruta, $modo, $actual, $nuevo)) throw new ErrorSF('permiso', $ctx['empresa'] !== '' && !sf_empresa_activa($ctx['empresa']) ? 'Tu sistema está suspendido: por ahora solo se puede consultar.' : 'No tenés permiso para guardar esto.', 403);
          $r = sf_doc_grabar($ruta, $nuevo);
          $resultados[] = ['ruta' => $ruta, 'version' => $r['version'], 'seq' => $r['seq'], 'datos' => $nuevo ?: new stdClass()];
        }
        $pdo->commit();
        responder(['ok' => true, 'resultados' => $resultados]);
      } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
      }
    }

    // ---------- Fotos ----------
    case 'subir': {
      $ctx = sf_contexto();
      $ruta = trim((string)($in['ruta'] ?? ''), '/');
      if (!preg_match('#^empresas/([A-Za-z0-9_\-]+)/[A-Za-z0-9_\-\./]{1,300}$#', $ruta, $m) || str_contains($ruta, '..')) throw new ErrorSF('ruta', 'Ruta de archivo inválida.');
      if (!$ctx['super'] && !(sf_es_miembro($ctx, $m[1]) && sf_empresa_activa($m[1]))) throw new ErrorSF('permiso', 'No tenés permiso para subir archivos acá.', 403);
      $valor = (string)($in['valor'] ?? '');
      if (!preg_match('#^data:(image/(png|jpeg|webp|gif));base64,(.+)$#s', $valor, $mm)) throw new ErrorSF('archivo', 'Solo se pueden subir imágenes PNG, JPG, WEBP o GIF.');
      $bin = base64_decode($mm[3], true);
      if ($bin === false || strlen($bin) > 5 * 1024 * 1024) throw new ErrorSF('archivo', 'La imagen no es válida o pesa más de 5 MB.');
      $ext = ['png' => 'png', 'jpeg' => 'jpg', 'webp' => 'webp', 'gif' => 'gif'][$mm[2]];
      $carpeta = dirname(__DIR__) . '/archivos/' . $m[1];
      if (!is_dir($carpeta) && !mkdir($carpeta, 0755, true)) throw new ErrorSF('archivo', 'No se pudo crear la carpeta de archivos.', 500);
      $nombre = bin2hex(random_bytes(12)) . '.' . $ext;
      if (file_put_contents("$carpeta/$nombre", $bin) === false) throw new ErrorSF('archivo', 'No se pudo guardar la imagen.', 500);
      $publica = 'archivos/' . $m[1] . '/' . $nombre;
      $pdo->prepare('INSERT INTO sf_archivos (ruta, archivo, creado) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE archivo = VALUES(archivo), creado = VALUES(creado)')->execute([$ruta, $publica, sf_ahora()]);
      responder(['ok' => true, 'url' => sf_url_publica($publica)]);
    }
    case 'urlArchivo': {
      $ctx = sf_contexto();
      $ruta = trim((string)($in['ruta'] ?? ''), '/');
      if (preg_match('#^empresas/([A-Za-z0-9_\-]+)/#', $ruta, $m) && !$ctx['super'] && !sf_es_miembro($ctx, $m[1])) throw new ErrorSF('permiso', 'Sin permiso.', 403);
      $st = $pdo->prepare('SELECT archivo FROM sf_archivos WHERE ruta = ?');
      $st->execute([$ruta]);
      $a = $st->fetchColumn();
      if (!$a) throw new ErrorSF('no-existe', 'No existe el archivo.', 404);
      responder(['ok' => true, 'url' => sf_url_publica((string)$a)]);
    }
  }
  throw new ErrorSF('accion', 'Acción desconocida.', 400);
} catch (ErrorSF $e) {
  responder(['ok' => false, 'codigo' => $e->codigo, 'error' => $e->getMessage()], $e->http);
} catch (Throwable $e) {
  error_log('SeniorFlow API: ' . $e->getMessage());
  responder(['ok' => false, 'codigo' => 'interno', 'error' => 'Error del servidor. Probá de nuevo en un momento.'], 500);
}

function sf_url_publica(string $relativa): string {
  $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
  $base = rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/index.php'))), '/');
  return ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $base . '/' . $relativa;
}
