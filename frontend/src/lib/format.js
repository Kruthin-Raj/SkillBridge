export const formatINR = (value) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

export const formatDate = (value, withYear = true) =>
  value
    ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }) })
    : '';

export const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';

export function timeAgo(value) {
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`;
  const days = Math.floor(minutes / (60 * 24));
  return days < 30 ? `${days}d ago` : formatDate(value);
}

/** "Due today", "3 days left"… `urgent` marks the last two days. */
export function deadlineInfo(value) {
  if (!value) return null;
  const ms = new Date(value).getTime() - Date.now();
  if (ms <= 0) return { label: `Ended ${formatDate(value, false)}`, urgent: false, ended: true };
  const days = Math.ceil(ms / 86400000);
  return { label: days <= 1 ? 'Due within a day' : `${days} days left`, urgent: days <= 2, ended: false };
}

export const initialsOf = (name) =>
  (name || '?').trim().split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 2);

/** Saves rows as a CSV that Excel opens correctly. */
export function downloadCsv(filename, columns, rows) {
  const cell = (value) => {
    let text = String(value ?? '');
    // A leading = + - or @ would run as a formula in Excel
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const lines = [columns.map(([label]) => cell(label)), ...rows.map((row) => columns.map(([, get]) => cell(get(row))))];
  downloadFile(filename, `\uFEFF${lines.map((l) => l.join(',')).join('\r\n')}`, 'text/csv');
}

export function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
