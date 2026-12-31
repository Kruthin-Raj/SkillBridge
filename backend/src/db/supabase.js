import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { memoryDb } from './memory.js';
import {
  DOWNTIME_MESSAGE,
  isHtmlOrDowntimeError,
  mapDbError,
  sanitizeDbErrorMessage,
} from '../utils/dbError.js';

/**
 * Database configuration and drivers for supabase.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

/**
 * Server-side Supabase client. It uses the service-role key, which bypasses
 * Row Level Security, so this module must never be imported by the frontend.
 * Every request is authorised in our own middleware before it reaches here.
 */
const supabase = createClient(env.supabase.url, env.supabase.serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export { DOWNTIME_MESSAGE, isHtmlOrDowntimeError, sanitizeDbErrorMessage };

const fail = (error) => {
  console.error('[Supabase Error]', {
    code: error?.code,
    message: error?.message ? String(error.message).slice(0, 300) : String(error),
  });
  const mapped = mapDbError(error);
  const apiError = new ApiError(mapped.status, mapped.message);
  // Internal-only metadata for route fallbacks (never serialized to HTTP clients)
  apiError.dbCode = error?.code || null;
  apiError.rawMessage = error?.message || '';
  throw apiError;
};

const isMissingTable = (err) =>
  err?.code === '42P01' ||
  (typeof err?.message === 'string' && (
    err.message.includes('does not exist') ||
    err.message.includes('relation') ||
    err.message.includes('schema cache') ||
    err.message.includes('Could not find the table')
  ));

const applyWhere = (query, where = {}) =>
  Object.entries(where).reduce((acc, [column, value]) => acc.eq(column, value), query);

export const supabaseDb = {
  kind: 'supabase',

  /** The methods below use memory when a table is missing. Money must not, so payments ask first. */
  async hasTable(table) {
    const { error } = await supabase.from(table).select('*').limit(1);
    return !error;
  },

  async hasColumn(table, column) {
    const { error } = await supabase.from(table).select(column).limit(1);
    return !error;
  },

  async insert(table, row) {
    try {
      const { data, error } = await supabase.from(table).insert(row).select().single();
      if (error) {
        if (isMissingTable(error)) return memoryDb.insert(table, row);
        fail(error);
      }
      return data;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isMissingTable(err)) return memoryDb.insert(table, row);
      fail(err);
    }
  },

  async findOne(table, where) {
    try {
      const { data, error } = await applyWhere(supabase.from(table).select('*'), where)
        .limit(1)
        .maybeSingle();
      if (error) {
        if (isMissingTable(error)) return memoryDb.findOne(table, where);
        fail(error);
      }
      return data;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isMissingTable(err)) return memoryDb.findOne(table, where);
      fail(err);
    }
  },

  async findMany(table, where = {}, options = {}) {
    try {
      const { orderBy = 'created_at', ascending = false, limit = 50, columns = '*' } = options;
      const { data, error } = await applyWhere(supabase.from(table).select(columns), where)
        // Rows without a value come last, whichever way it is sorted
        .order(orderBy, { ascending, nullsFirst: false })
        .limit(limit);
      if (error) {
        if (isMissingTable(error)) return memoryDb.findMany(table, where, options);
        fail(error);
      }
      return data ?? [];
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isMissingTable(err)) return memoryDb.findMany(table, where, options);
      fail(err);
    }
  },

  /** Loads many rows in one request instead of one request each. `key` is the column the IDs are in. */
  async findByIds(table, ids, columns = '*', key = 'id') {
    if (!ids.length) return [];
    // The IDs travel in the address, which has a limited length
    if (ids.length > 150) {
      return [...(await this.findByIds(table, ids.slice(0, 150), columns, key)), ...(await this.findByIds(table, ids.slice(150), columns, key))];
    }
    try {
      const { data, error } = await supabase.from(table).select(columns).in(key, ids);
      if (error) {
        if (isMissingTable(error)) return memoryDb.findByIds(table, ids, columns, key);
        fail(error);
      }
      return data ?? [];
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isMissingTable(err)) return memoryDb.findByIds(table, ids, columns, key);
      fail(err);
    }
  },

  async update(table, where, patch) {
    try {
      const { data, error } = await applyWhere(supabase.from(table).update(patch), where)
        .select()
        .maybeSingle();
      if (error) {
        if (isMissingTable(error)) return memoryDb.update(table, where, patch);
        fail(error);
      }
      return data;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isMissingTable(err)) return memoryDb.update(table, where, patch);
      fail(err);
    }
  },

  async updateMany(table, where, patch) {
    try {
      const { data, error } = await applyWhere(supabase.from(table).update(patch), where)
        .select();
      if (error) {
        if (isMissingTable(error)) return memoryDb.updateMany(table, where, patch);
        fail(error);
      }
      return data ? data.length : 0;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isMissingTable(err)) return memoryDb.updateMany(table, where, patch);
      fail(err);
    }
  },

  async remove(table, where) {
    try {
      const { error } = await applyWhere(supabase.from(table).delete(), where);
      if (error) {
        if (isMissingTable(error)) return memoryDb.remove(table, where);
        fail(error);
      }
      return true;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (isMissingTable(err)) return memoryDb.remove(table, where);
      fail(err);
    }
  },
};


