const roleAccess = {
  owner: { inventory: 'manage', health: 'manage', breeding: 'manage', feed: 'manage', growth: 'manage', finances: 'manage', sales: 'manage', reports: 'view', settings: 'manage', team: 'manage' },
  farm_administrator: { inventory: 'manage', health: 'manage', breeding: 'manage', feed: 'manage', growth: 'manage', sales: 'manage', reports: 'view', settings: 'manage', team: 'manage' },
  manager: { inventory: 'manage', health: 'manage', breeding: 'manage', feed: 'manage', growth: 'manage', sales: 'manage', reports: 'view' },
  veterinarian: { inventory: 'view', health: 'manage', breeding: 'view', reports: 'view' },
  health_officer: { inventory: 'view', health: 'limited', reports: 'view' },
  breeding_technician: { inventory: 'view', health: 'view', breeding: 'manage', reports: 'view' },
  worker: { inventory: 'limited', health: 'limited', feed: 'limited', growth: 'limited' },
  pen_supervisor: { inventory: 'limited', health: 'limited', feed: 'limited', growth: 'limited' },
  stock_clerk: { inventory: 'view', feed: 'manage', reports: 'view' },
  sales_officer: { inventory: 'view', sales: 'manage', reports: 'view' },
  accountant: { inventory: 'view', health: 'view', finances: 'manage', sales: 'view', reports: 'view' },
  buyer: { sales: 'limited' },
  contract_veterinarian: { inventory: 'view', health: 'limited' },
  auditor: { inventory: 'view', health: 'view', breeding: 'view', feed: 'view', growth: 'view', finances: 'view', sales: 'view', reports: 'view', settings: 'view', team: 'view' },
  consultant: { reports: 'view' },
  super_admin: { system: 'manage' },
};

const limitedPigFields = new Set(['weightKg', 'source', 'pen']);

function normalizeRole(role) {
  return typeof role === 'string' ? role.trim().toLowerCase().replace(/[\s-]+/g, '_') : '';
}

const healthRecordTypes = {
  owner: ['vaccination', 'medication', 'illness', 'vet_visit', 'observation'],
  farm_administrator: ['vaccination', 'medication', 'illness', 'vet_visit', 'observation'],
  manager: ['vaccination', 'medication', 'illness', 'vet_visit', 'observation'],
  veterinarian: ['vaccination', 'medication', 'illness', 'vet_visit', 'observation'],
  health_officer: ['vaccination', 'illness', 'observation'],
  worker: ['illness', 'observation'],
  pen_supervisor: ['illness', 'observation'],
  contract_veterinarian: ['vaccination', 'medication', 'illness', 'vet_visit', 'observation'],
};

export function getRoleAccess(role) {
  return roleAccess[normalizeRole(role)] || {};
}

export function canViewModule(role, module) {
  if (!role) return false;
  return ['view', 'limited', 'manage'].includes(getRoleAccess(role)[module]);
}

export function canManageModule(role, module) {
  return getRoleAccess(role)[module] === 'manage';
}

export function canCreatePig(role) {
  return ['owner', 'farm_administrator', 'manager', 'pen_supervisor'].includes(normalizeRole(role));
}

export function canEditPig(role) {
  return ['manage', 'limited'].includes(getRoleAccess(role).inventory);
}

export function canEditPigField(role, field) {
  const access = getRoleAccess(role).inventory;
  return access === 'manage' || (access === 'limited' && limitedPigFields.has(field));
}

export function canChangePigStatus(role, status) {
  const normalizedRole = normalizeRole(role);
  if (status === 'deceased') return ['owner', 'farm_administrator', 'manager', 'veterinarian'].includes(normalizedRole);
  if (status === 'archived' || status === 'active') return ['owner', 'farm_administrator', 'manager'].includes(normalizedRole);
  return false;
}

export function canCreateHealthRecord(role, recordType) {
  return (healthRecordTypes[normalizeRole(role)] || []).includes(recordType);
}

export function getHealthRecordTypes(role) {
  return healthRecordTypes[normalizeRole(role)] || [];
}
