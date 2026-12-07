import * as SQLite from 'expo-sqlite';
import { canChangePigStatus, canCreateHealthRecord, canCreatePig, canEditPig, canViewModule } from './permissions';
import { createFarmPig, getFarmPig, getFarmPigs, updateFarmPig, updateFarmPigStatus } from './api';

let databasePromise;

function usesSharedInventory(access) {
  return Boolean(access?.token && access?.farmId);
}

function serverPigFields(pig) {
  return {
    tag_id: pig.tagId.trim(),
    name: pig.name.trim(),
    breed: pig.breed.trim(),
    sex: pig.sex,
    date_of_birth: pig.dateOfBirth.trim(),
    weight_kg: pig.weightKg === '' ? null : Number(pig.weightKg),
    source: pig.source.trim(),
    pen: pig.pen.trim(),
  };
}

function scopeValues(access, key) {
  const scope = typeof access?.scopeData === 'string'
    ? JSON.parse(access.scopeData || '{}')
    : access?.scopeData;
  return Array.isArray(scope?.[key]) ? scope[key].map((value) => String(value).trim()).filter(Boolean) : [];
}

function pigScopeFilter(access, alias = 'p') {
  if (!access?.role) return { clause: '', params: [] };
  if (['buyer', 'consultant'].includes(access.role)) return { clause: ' AND 0', params: [] };
  const scopeKey = access.role === 'pen_supervisor'
    ? 'pens'
    : access.role === 'contract_veterinarian'
      ? 'pig_tags'
      : null;
  if (!scopeKey) return { clause: '', params: [] };
  const values = scopeValues(access, scopeKey);
  if (!values.length) return { clause: ' AND 0', params: [] };
  const column = scopeKey === 'pens' ? 'pen' : 'tag_id';
  return {
    clause: ` AND lower(${alias}.${column}) IN (${values.map(() => '?').join(', ')})`,
    params: values.map((value) => value.toLowerCase()),
  };
}

function ensurePigScope(access, pig) {
  const filter = pigScopeFilter(access, 'p');
  if (filter.clause === ' AND 0') throw new Error('You do not have access to this pig.');
  if (access?.role === 'pen_supervisor' && !scopeValues(access, 'pens').some((pen) => pen.toLowerCase() === String(pig.pen || '').toLowerCase())) {
    throw new Error('You may only access pigs in your assigned pens.');
  }
  if (access?.role === 'contract_veterinarian' && !scopeValues(access, 'pig_tags').some((tag) => tag.toLowerCase() === String(pig.tag_id || '').toLowerCase())) {
    throw new Error('You may only access your assigned pigs.');
  }
}

async function getDatabase() {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync('dimkol-pig-inventory.db').then(async (db) => {
      await db.execAsync(`
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS farms (
          id INTEGER PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS pigs (
          id INTEGER PRIMARY KEY NOT NULL,
          farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
          tag_id TEXT NOT NULL,
          name TEXT NOT NULL DEFAULT '',
          breed TEXT NOT NULL,
          sex TEXT NOT NULL CHECK (sex IN ('Sow', 'Boar', 'Gilt', 'Barrow')),
          date_of_birth TEXT NOT NULL DEFAULT '',
          weight_kg REAL,
          source TEXT NOT NULL DEFAULT '',
          pen TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deceased')),
          death_cause TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE (farm_id, tag_id)
        );
        CREATE TABLE IF NOT EXISTS health_records (
          id INTEGER PRIMARY KEY NOT NULL,
          farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
          pig_id INTEGER NOT NULL REFERENCES pigs(id) ON DELETE CASCADE,
          record_type TEXT NOT NULL CHECK (record_type IN ('vaccination', 'medication', 'illness', 'vet_visit', 'mortality', 'observation')),
          title TEXT NOT NULL,
          recorded_on TEXT NOT NULL,
          due_on TEXT NOT NULL DEFAULT '',
          provider TEXT NOT NULL DEFAULT '',
          details TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS ix_health_farm_date ON health_records(farm_id, recorded_on);
        CREATE INDEX IF NOT EXISTS ix_health_due_date ON health_records(farm_id, due_on);
      `);

      const farm = await db.getFirstAsync('SELECT id FROM farms ORDER BY id LIMIT 1');
      if (!farm) {
        await db.runAsync('INSERT INTO farms (name) VALUES (?)', 'My Farm');
      }

      return db;
    }).catch((error) => {
      databasePromise = undefined;
      throw error;
    });
  }

  return databasePromise;
}

export async function getFarm() {
  const db = await getDatabase();
  return db.getFirstAsync('SELECT id, name FROM farms ORDER BY id LIMIT 1');
}

export async function getDashboardStats(access) {
  if (!canViewModule(access?.role, 'inventory')) return { total: 0, females: 0, males: 0, average_weight: null };
  if (usesSharedInventory(access)) {
    const pigs = await getFarmPigs(access.token, access.farmId, 'active');
    const weights = pigs.filter((pig) => pig.weight_kg !== null && pig.weight_kg !== undefined).map((pig) => Number(pig.weight_kg)).filter(Number.isFinite);
    return {
      total: pigs.length,
      females: pigs.filter((pig) => ['Sow', 'Gilt'].includes(pig.sex)).length,
      males: pigs.filter((pig) => ['Boar', 'Barrow'].includes(pig.sex)).length,
      average_weight: weights.length
        ? Math.round((weights.reduce((sum, weight) => sum + weight, 0) / weights.length) * 10) / 10
        : null,
    };
  }
  const db = await getDatabase();
  const scope = pigScopeFilter(access);
  return db.getFirstAsync(`
    SELECT
      COUNT(p.id) AS total,
      COALESCE(SUM(CASE WHEN p.sex IN ('Sow', 'Gilt') THEN 1 ELSE 0 END), 0) AS females,
      COALESCE(SUM(CASE WHEN p.sex IN ('Boar', 'Barrow') THEN 1 ELSE 0 END), 0) AS males,
      ROUND(AVG(p.weight_kg), 1) AS average_weight
    FROM pigs p
    WHERE p.status = 'active'${scope.clause}
  `, ...scope.params);
}

export async function getPigs(search = '', includeArchived = false, access) {
  if (!canViewModule(access?.role, 'inventory')) return [];
  if (usesSharedInventory(access)) {
    const pigs = await getFarmPigs(access.token, access.farmId, includeArchived ? 'all' : 'active');
    const term = search.trim().toLowerCase();
    return term
      ? pigs.filter((pig) => [pig.tag_id, pig.name, pig.breed, pig.pen]
        .some((value) => String(value || '').toLowerCase().includes(term)))
      : pigs;
  }
  const db = await getDatabase();
  const term = `%${search.trim()}%`;
  const scope = pigScopeFilter(access);
  return db.getAllAsync(
    `SELECT p.id, p.tag_id, p.name, p.breed, p.sex, p.date_of_birth, p.weight_kg, p.source, p.pen, p.status
     FROM pigs p
     WHERE (? = 1 OR p.status = 'active')
       AND (p.tag_id LIKE ? OR p.name LIKE ? OR p.breed LIKE ? OR p.pen LIKE ?)${scope.clause}
     ORDER BY CASE p.status WHEN 'active' THEN 0 ELSE 1 END, p.tag_id COLLATE NOCASE`,
    includeArchived ? 1 : 0,
    term,
    term,
    term,
    term,
    ...scope.params
  );
}

export async function getPig(id, access) {
  if (!canViewModule(access?.role, 'inventory')) return null;
  if (usesSharedInventory(access)) {
    return getFarmPig(access.token, id);
  }
  const db = await getDatabase();
  const scope = pigScopeFilter(access);
  return db.getFirstAsync(`SELECT p.* FROM pigs p WHERE p.id = ?${scope.clause}`, Number(id), ...scope.params);
}

export async function savePig(pig, access) {
  if (!access?.role) throw new Error('Sign in with a farm account before changing pig records.');
  if (usesSharedInventory(access)) {
    if (pig.id) {
      if (!canEditPig(access.role)) throw new Error('Your role does not allow editing pig records.');
      const fields = serverPigFields(pig);
      const payload = ['worker', 'pen_supervisor'].includes(access.role)
        ? { weight_kg: fields.weight_kg, source: fields.source, pen: fields.pen }
        : fields;
      await updateFarmPig(access.token, pig.id, payload);
      return Number(pig.id);
    }
    if (!canCreatePig(access.role)) throw new Error('Your role does not allow registering pigs.');
    const result = await createFarmPig(access.token, {
      farm_id: Number(access.farmId),
      ...serverPigFields(pig),
    });
    return Number(result.id);
  }

  const db = await getDatabase();
  const farm = await getFarm();
  if (!farm) throw new Error('No farm is available to save this pig.');

  if (pig.id) {
    const existing = await db.getFirstAsync('SELECT id, tag_id, pen FROM pigs WHERE id = ? AND farm_id = ?', Number(pig.id), farm.id);
    if (!existing) throw new Error('This pig record could not be found.');
    ensurePigScope(access, existing);
    if (!canEditPig(access.role)) throw new Error('Your role does not allow editing pig records.');
    if (access.role === 'pen_supervisor'
      && !scopeValues(access, 'pens').some((pen) => pen.toLowerCase() === pig.pen.trim().toLowerCase())) {
      throw new Error('You may only assign pigs to your designated pens.');
    }

    if (access.role === 'worker' || access.role === 'pen_supervisor') {
      await db.runAsync(
        `UPDATE pigs
         SET weight_kg = ?, source = ?, pen = ?, updated_at = datetime('now')
         WHERE id = ? AND farm_id = ?`,
        pig.weightKg === '' ? null : Number(pig.weightKg),
        pig.source.trim(),
        pig.pen.trim(),
        Number(pig.id),
        farm.id
      );
      return Number(pig.id);
    }
  } else {
    if (!canCreatePig(access.role)) throw new Error('Your role does not allow registering pigs.');
    if (access.role === 'pen_supervisor'
      && !scopeValues(access, 'pens').some((pen) => pen.toLowerCase() === pig.pen.trim().toLowerCase())) {
      throw new Error('You may only register pigs in your assigned pens.');
    }
  }

  const values = [
    farm.id,
    pig.tagId.trim(),
    pig.name.trim(),
    pig.breed.trim(),
    pig.sex,
    pig.dateOfBirth.trim(),
    pig.weightKg === '' ? null : Number(pig.weightKg),
    pig.source.trim(),
    pig.pen.trim(),
  ];

  if (pig.id) {
    await db.runAsync(
      `UPDATE pigs
       SET tag_id = ?, name = ?, breed = ?, sex = ?, date_of_birth = ?,
           weight_kg = ?, source = ?, pen = ?, updated_at = datetime('now')
       WHERE id = ? AND farm_id = ?`,
      values.slice(1).concat([Number(pig.id), farm.id])
    );
    return Number(pig.id);
  }

  const result = await db.runAsync(
    `INSERT INTO pigs
      (farm_id, tag_id, name, breed, sex, date_of_birth, weight_kg, source, pen)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    values
  );
  return result.lastInsertRowId;
}

export async function updatePigStatus(id, status, deathCause = '', access) {
  if (!access?.role || !canChangePigStatus(access.role, status)) {
    throw new Error('Your role does not allow changing this pig status.');
  }
  if (usesSharedInventory(access)) {
    await updateFarmPigStatus(access.token, id, status, deathCause);
    return;
  }
  const db = await getDatabase();
  const existing = await db.getFirstAsync('SELECT id, tag_id, pen FROM pigs WHERE id = ?', Number(id));
  if (!existing) throw new Error('This pig record could not be found.');
  ensurePigScope(access, existing);
  await db.runAsync(
    `UPDATE pigs
     SET status = ?, death_cause = ?, updated_at = datetime('now')
     WHERE id = ?`,
    status,
    deathCause.trim(),
    Number(id)
  );
}

export async function getHealthRecords(access) {
  if (!canViewModule(access?.role, 'health')) return [];
  const db = await getDatabase();
  const scope = pigScopeFilter(access);
  return db.getAllAsync(`
    SELECT h.id, h.record_type, h.title, h.recorded_on, h.due_on, h.provider, h.details,
           p.id AS pig_id, p.tag_id, p.name AS pig_name
    FROM health_records h
    JOIN pigs p ON p.id = h.pig_id
    WHERE h.farm_id = (SELECT id FROM farms ORDER BY id LIMIT 1)${scope.clause}
    ORDER BY
      CASE WHEN h.due_on != '' AND h.due_on >= date('now') THEN 0 ELSE 1 END,
      h.recorded_on DESC,
      h.id DESC
  `, ...scope.params);
}

export async function getHealthStats(access) {
  if (!canViewModule(access?.role, 'health')) return { total: 0, due_soon: 0, illnesses: 0 };
  const db = await getDatabase();
  const scope = pigScopeFilter(access);
  return db.getFirstAsync(`
    SELECT
      COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN due_on != '' AND due_on >= date('now')
        AND due_on <= date('now', '+7 days') THEN 1 ELSE 0 END), 0) AS due_soon,
      COALESCE(SUM(CASE WHEN record_type = 'illness' THEN 1 ELSE 0 END), 0) AS illnesses
    FROM health_records h
    JOIN pigs p ON p.id = h.pig_id
    WHERE h.farm_id = (SELECT id FROM farms ORDER BY id LIMIT 1)${scope.clause}
  `, ...scope.params);
}

export async function saveHealthRecord(record, access) {
  if (!canCreateHealthRecord(access?.role, record.recordType)) {
    throw new Error('Your role does not allow adding this type of health record.');
  }
  const db = await getDatabase();
  const farm = await getFarm();
  if (!farm) throw new Error('No farm is available to save this health record.');
  const pig = await db.getFirstAsync('SELECT id, tag_id, pen FROM pigs WHERE id = ? AND farm_id = ?', Number(record.pigId), farm.id);
  if (!pig) throw new Error('Select a pig from this farm.');
  ensurePigScope(access, pig);
  const result = await db.runAsync(
    `INSERT INTO health_records
      (farm_id, pig_id, record_type, title, recorded_on, due_on, provider, details)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    farm.id,
    Number(record.pigId),
    record.recordType,
    record.title.trim(),
    record.recordedOn,
    record.dueOn.trim(),
    record.provider.trim(),
    record.details.trim()
  );
  return result.lastInsertRowId;
}
