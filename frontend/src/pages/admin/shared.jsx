import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Search } from 'lucide-react';
import { EmptyState } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { useLiveRefresh } from '../../hooks/useLiveRefresh';
import { downloadCsv } from '../../lib/format';

/** Loads one admin page's data and keeps it fresh while the page is open. */
export function useAdminData(load, intervalMs = 60000) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      setData(await load());
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [load]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  useLiveRefresh(refresh, { intervalMs });
  return { data, setData, error, refresh };
}

/** Runs a change, says how it went, then reloads. */
export function useAction(refresh) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (action, message) => {
    setBusy(true);
    try {
      const result = await action();
      toast(message || result?.message || 'Done');
      await refresh?.();
      return true;
    } catch (err) {
      toast(err.message || 'That did not work', 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

export function AdminHeading({ title, children, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-extrabold">{title}</h1>
        {children && <p className="mt-1 max-w-2xl text-sm text-cw-text-2">{children}</p>}
      </div>
      {action}
    </div>
  );
}

const PAGE = 25;

/**
 * A searchable, sortable list with CSV export. It is a table on wide screens and cards on phones.
 * columns: [{ key, label, get, render?, sort?, hide? }] where `get` gives the plain value.
 */
export function DataTable({ rows, columns, searchText, filters = [], csvName, csvExtra = [], actions, empty, rowKey = (r) => r.id, tools }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState({});
  const [sort, setSort] = useState(null);
  const [limit, setLimit] = useState(PAGE);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = rows.filter((row) => {
      if (filters.some((f) => picked[f.key] && !f.match(row, picked[f.key]))) return false;
      const text = words.length ? searchText(row).toLowerCase() : '';
      return words.every((w) => text.includes(w));
    });
    const column = sort && columns.find((c) => c.key === sort.key);
    if (!column) return list;
    return [...list].sort((a, b) => {
      const [x, y] = [column.get(a) ?? '', column.get(b) ?? ''];
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [rows, columns, filters, picked, query, searchText, sort]);
  useEffect(() => setLimit(PAGE), [query, picked, sort]);

  const visible = shown.slice(0, limit);
  const cell = (column, row) => (column.render ? column.render(row) : column.get(row));
  const sortBy = (key) => setSort((s) => (s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: 1 }));

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cw-text-3" aria-hidden="true" />
          <input type="search" aria-label="Search this list" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} className="field pl-9" />
        </div>
        {filters.map((f) => (
          <select key={f.key} aria-label={f.label} value={picked[f.key] ?? ''} onChange={(e) => setPicked((p) => ({ ...p, [f.key]: e.target.value }))} className="field w-auto">
            <option value="">{f.all}</option>
            {f.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        ))}
        {tools}
        {csvName && (
          <button type="button" disabled={!shown.length} onClick={() => downloadCsv(csvName, [...columns.map((c) => [c.label, c.get]), ...csvExtra], shown)} className="btn-ghost">
            <Download className="h-4 w-4" /> CSV
          </button>
        )}
      </div>
      <p className="mb-2 text-sm font-semibold text-cw-text-3" aria-live="polite">{shown.length} of {rows.length}</p>

      {shown.length === 0 ? (
        <EmptyState title={rows.length ? 'Nothing matches' : empty} />
      ) : (
        <>
          <div className="card hidden overflow-x-auto !p-0 lg:block">
            <table className="table-base w-full">
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                      <button type="button" onClick={() => sortBy(c.key)} className="inline-flex items-center gap-1 hover:text-cw-text-1">
                        {c.label}
                        {sort?.key === c.key && (sort.dir === 1 ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />)}
                      </button>
                    </th>
                  ))}
                  {actions && <th scope="col" className="!text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={rowKey(row)}>
                    {columns.map((c) => <td key={c.key}>{cell(c, row)}</td>)}
                    {actions && <td><div className="flex flex-wrap justify-end gap-1.5">{actions(row)}</div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 lg:hidden">
            {visible.map((row) => (
              <li key={rowKey(row)} className="card !p-4">
                {cell(columns[0], row)}
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {columns.slice(1).map((c) => (
                    <div key={c.key} className="min-w-0">
                      <dt className="text-xs text-cw-text-3">{c.label}</dt>
                      <dd className="break-words">{cell(c, row)}</dd>
                    </div>
                  ))}
                </dl>
                {actions && <div className="mt-3 flex flex-wrap gap-2 border-t border-cw-border pt-3">{actions(row)}</div>}
              </li>
            ))}
          </ul>
          {shown.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} className="btn-ghost mx-auto mt-4 flex">Show more</button>}
        </>
      )}
    </div>
  );
}
