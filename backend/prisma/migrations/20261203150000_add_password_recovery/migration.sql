CREATE TABLE `password_reset_tokens` (
  `token_hash` CHAR(64) NOT NULL,
  `user_id` INTEGER NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`token_hash`),
  UNIQUE INDEX `password_reset_tokens_user_id_key` (`user_id`),
  INDEX `password_reset_tokens_expires_at_idx` (`expires_at`),
  CONSTRAINT `password_reset_tokens_user_id_fkey` FOREIGN KEY (`user_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
