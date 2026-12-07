-- Bronze do Yu-Gi-Oh: cartas (sem preco) e precos (um registro por carta por carga)
CREATE TABLE IF NOT EXISTS bronze.ygoprodeck_cards (
  _row_id                  BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  _load_id                 VARCHAR(64)  NOT NULL,
  _ingested_at             TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _source_file             VARCHAR(512) NULL,
  _row_hash                CHAR(64)     NOT NULL,
  id                       BIGINT       NOT NULL,
  name                     VARCHAR(500) NULL,
  `type`                   VARCHAR(64)  NULL,
  human_readable_card_type VARCHAR(100) NULL,
  frame_type               VARCHAR(32)  NULL,
  description              TEXT         NULL,
  pend_desc                TEXT         NULL,
  monster_desc             TEXT         NULL,
  race                     VARCHAR(64)  NULL,
  `attribute`              VARCHAR(32)  NULL,
  archetype                VARCHAR(255) NULL,
  atk                      VARCHAR(16)  NULL,
  `def`                    VARCHAR(16)  NULL,
  `level`                  INT          NULL,
  scale                    INT          NULL,
  linkval                  INT          NULL,
  ygoprodeck_url           VARCHAR(500) NULL,
  typeline                 JSON NULL,
  linkmarkers              JSON NULL,
  card_sets                JSON NULL,
  card_images              JSON NULL,
  banlist_info             JSON NULL,
  payload                  JSON NOT NULL,
  KEY idx_load (_load_id, id),
  KEY idx_id_hash (id, _row_hash)
);

CREATE TABLE IF NOT EXISTS bronze.ygoprodeck_prices (
  _row_id      BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  _load_id     VARCHAR(64)  NOT NULL,
  _ingested_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _source_file VARCHAR(512) NULL,
  id           BIGINT       NOT NULL,
  card_prices  JSON NULL,
  set_prices   JSON NULL,
  KEY idx_load (_load_id, id)
);
