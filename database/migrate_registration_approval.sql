USE dimkol_pig_inventory;

CREATE TABLE IF NOT EXISTS farm_role_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farm_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role VARCHAR(40) NOT NULL,
  scope_data JSON NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_role_requests_farm_user (farm_id, user_id),
  KEY ix_role_requests_farm_status (farm_id, status, created_at),
  CONSTRAINT fk_role_requests_farm FOREIGN KEY (farm_id)
    REFERENCES farms (id) ON DELETE CASCADE,
  CONSTRAINT fk_role_requests_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_role_requests_reviewer FOREIGN KEY (reviewed_by)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;
