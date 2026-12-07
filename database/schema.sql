CREATE DATABASE IF NOT EXISTS dimkol_pig_inventory
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE dimkol_pig_inventory;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  display_name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NULL,
  phone VARCHAR(32) NULL,
  password_hash VARCHAR(255) NOT NULL,
  platform_role ENUM('super_admin') NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_phone (phone)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS farms (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_farms_creator FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS farm_memberships (
  farm_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role ENUM(
    'owner', 'farm_administrator', 'manager', 'veterinarian', 'health_officer',
    'breeding_technician', 'worker', 'pen_supervisor', 'stock_clerk',
    'sales_officer', 'accountant', 'buyer', 'contract_veterinarian',
    'auditor', 'consultant'
  ) NOT NULL,
  scope_data JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (farm_id, user_id),
  KEY ix_memberships_user (user_id),
  CONSTRAINT fk_memberships_farm FOREIGN KEY (farm_id)
    REFERENCES farms (id) ON DELETE CASCADE,
  CONSTRAINT fk_memberships_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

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

CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (token_hash),
  KEY ix_auth_tokens_expiry (expires_at),
  CONSTRAINT fk_tokens_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pigs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farm_id BIGINT UNSIGNED NOT NULL,
  tag_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL DEFAULT '',
  breed VARCHAR(120) NOT NULL,
  sex ENUM('Sow', 'Boar', 'Gilt', 'Barrow') NOT NULL,
  date_of_birth DATE NULL,
  weight_kg DECIMAL(8,2) NULL,
  source VARCHAR(180) NOT NULL DEFAULT '',
  pen VARCHAR(120) NOT NULL DEFAULT '',
  status ENUM('active', 'archived', 'deceased') NOT NULL DEFAULT 'active',
  death_cause VARCHAR(500) NOT NULL DEFAULT '',
  created_by BIGINT UNSIGNED NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pigs_farm_tag (farm_id, tag_id),
  KEY ix_pigs_farm_status (farm_id, status),
  KEY ix_pigs_farm_breed (farm_id, breed),
  CONSTRAINT fk_pigs_farm FOREIGN KEY (farm_id)
    REFERENCES farms (id) ON DELETE CASCADE,
  CONSTRAINT fk_pigs_creator FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_pigs_updater FOREIGN KEY (updated_by)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farm_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  action VARCHAR(40) NOT NULL,
  details JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_activity_farm_date (farm_id, created_at),
  CONSTRAINT fk_activity_farm FOREIGN KEY (farm_id)
    REFERENCES farms (id) ON DELETE CASCADE,
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;
