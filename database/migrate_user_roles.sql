USE dimkol_pig_inventory;

ALTER TABLE users
  ADD COLUMN platform_role ENUM('super_admin') NULL DEFAULT NULL;

ALTER TABLE farm_memberships
  MODIFY COLUMN role ENUM(
    'owner', 'farm_administrator', 'manager', 'veterinarian', 'health_officer',
    'breeding_technician', 'worker', 'pen_supervisor', 'stock_clerk',
    'sales_officer', 'accountant', 'buyer', 'contract_veterinarian',
    'auditor', 'consultant'
  ) NOT NULL,
  ADD COLUMN scope_data JSON NULL;

