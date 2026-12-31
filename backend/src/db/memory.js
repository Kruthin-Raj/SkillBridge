import { randomUUID } from 'node:crypto';

/**
 * Database configuration and drivers for memory.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

/**
 * In-memory stand-in for Supabase, used only while SUPABASE_URL /
 * SUPABASE_SERVICE_ROLE_KEY are unset. It lets the whole app run end to end
 * before the database exists. Everything is lost when the server restarts.
 */
const tables = new Map();

const rowsOf = (name) => {
  if (!tables.has(name)) tables.set(name, []);
  return tables.get(name);
};

const matches = (row, where = {}) =>
  Object.entries(where).every(([key, value]) => row[key] === value);

const compare = (a, b, key, ascending) => {
  const left = a[key] ?? '';
  const right = b[key] ?? '';
  if (left === right) return 0;
  const result = left < right ? -1 : 1;
  return ascending ? result : -result;
};

export const memoryDb = {
  kind: 'memory',

  async hasTable() {
    return true;
  },

  async hasColumn() {
    return true;
  },

  async insert(name, row) {
    const record = {
      id: randomUUID(),
      created_at: new Date().toISOString(),
      ...row,
    };
    rowsOf(name).push(record);
    return { ...record };
  },

  async findOne(name, where) {
    const row = rowsOf(name).find((candidate) => matches(candidate, where));
    return row ? { ...row } : null;
  },

  async findMany(name, where = {}, options = {}) {
    const { orderBy = 'created_at', ascending = false, limit = 50 } = options;
    return rowsOf(name)
      .filter((row) => matches(row, where))
      .sort((a, b) => compare(a, b, orderBy, ascending))
      .slice(0, limit)
      .map((row) => ({ ...row }));
  },

  async findByIds(name, ids, _columns, key = 'id') {
    const wanted = new Set(ids);
    return rowsOf(name)
      .filter((row) => wanted.has(row[key]))
      .map((row) => ({ ...row }));
  },

  async update(name, where, patch) {
    const row = rowsOf(name).find((candidate) => matches(candidate, where));
    if (!row) return null;
    Object.assign(row, patch, { updated_at: new Date().toISOString() });
    return { ...row };
  },

  async updateMany(name, where, patch) {
    const now = new Date().toISOString();
    const matched = rowsOf(name).filter((candidate) => matches(candidate, where));
    matched.forEach((row) => Object.assign(row, patch, { updated_at: now }));
    return matched.length;
  },

  async remove(name, where) {
    // Removes every match, as the real database does
    const rows = rowsOf(name);
    const kept = rows.filter((candidate) => !matches(candidate, where));
    tables.set(name, kept);
    return kept.length < rows.length;
  },
};
