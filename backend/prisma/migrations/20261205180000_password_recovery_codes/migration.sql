ALTER TABLE `password_reset_tokens`
  ADD COLUMN `verification_id` CHAR(64) NULL,
  ADD COLUMN `attempts` INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX `password_reset_tokens_verification_id_key`
  ON `password_reset_tokens` (`verification_id`);
