-- Execute no mesmo banco das oito tabelas. Operação não destrutiva.
CREATE TABLE IF NOT EXISTS `podogestor_sessoes` (
  `token_hash` CHAR(64) NOT NULL PRIMARY KEY,
  `usuario_id` VARCHAR(191) NOT NULL,
  `password_version` CHAR(64) NOT NULL,
  `expires_at` BIGINT NOT NULL,
  INDEX `idx_pg_sessoes_usuario` (`usuario_id`),
  INDEX `idx_pg_sessoes_expira` (`expires_at`)
) DEFAULT CHARSET=utf8mb4;
