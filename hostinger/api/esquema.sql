-- Tablas de SeniorFlow en Hostinger (MariaDB / MySQL). Las crea instalar.php.
CREATE TABLE IF NOT EXISTS sf_cuentas (
  uid VARCHAR(40) NOT NULL PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  clave_hash VARCHAR(255) NOT NULL,
  creado DATETIME NOT NULL,
  intentos INT NOT NULL DEFAULT 0,
  bloqueado_hasta DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sf_sesiones (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  uid VARCHAR(40) NOT NULL,
  creado DATETIME NOT NULL,
  expira DATETIME NOT NULL,
  INDEX idx_uid (uid),
  INDEX idx_expira (expira)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sf_docs (
  ruta VARCHAR(700) NOT NULL PRIMARY KEY,
  coleccion VARCHAR(600) NOT NULL,
  id VARCHAR(200) NOT NULL,
  datos LONGTEXT NULL,
  version BIGINT NOT NULL DEFAULT 1,
  seq BIGINT NOT NULL,
  borrado TINYINT NOT NULL DEFAULT 0,
  actualizado DATETIME NOT NULL,
  INDEX idx_col_seq (coleccion(250), seq),
  INDEX idx_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin ROW_FORMAT=DYNAMIC;

CREATE TABLE IF NOT EXISTS sf_secuencia (
  id TINYINT NOT NULL PRIMARY KEY,
  valor BIGINT NOT NULL
) ENGINE=InnoDB;
INSERT IGNORE INTO sf_secuencia (id, valor) VALUES (1, 0);

CREATE TABLE IF NOT EXISTS sf_archivos (
  ruta VARCHAR(500) NOT NULL PRIMARY KEY,
  archivo VARCHAR(300) NOT NULL,
  creado DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
