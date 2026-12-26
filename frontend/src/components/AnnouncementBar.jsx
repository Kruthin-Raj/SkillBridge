import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Info, TriangleAlert, X } from 'lucide-react';
import { api } from '../lib/api';

const KEY = 'skillbridge.dismissed';
const LOOK = {
  info: { icon: Info, className: 'bg-ink text-white' },
  event: { icon: CalendarDays, className: 'bg-sun text-ink' },
  alert: { icon: TriangleAlert, className: 'bg-red-700 text-white' },
};

const readDismissed = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
};

/** The newest notice from staff that this visitor has not closed. */
export default function AnnouncementBar() {
  const [items, setItems] = useState([]);
  const [dismissed, setDismissed] = useState(readDismissed);

  useEffect(() => {
    api.announcements
      .live()
      .then((d) => setItems(d.announcements))
      .catch(() => {});
  }, []);

  const item = items.find((a) => !dismissed.includes(a.id));
  if (!item) return null;

  const { icon: Icon, className } = LOOK[item.tone] ?? LOOK.info;
  const close = () => {
    const next = [...dismissed, item.id].slice(-30);
    setDismissed(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };

  return (
    <section aria-label="Announcement" className={className}>
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 text-sm sm:px-6">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1">
          <strong>{item.title}</strong>
          {item.body && <span className="opacity-90"> {item.body}</span>}{' '}
          {item.link_url &&
            (item.link_url.startsWith('/') ? (
              <Link to={item.link_url} className="whitespace-nowrap font-bold underline">See more</Link>
            ) : (
              <a href={item.link_url} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap font-bold underline">See more</a>
            ))}
        </p>
        <button type="button" onClick={close} aria-label="Close announcement" className="-my-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-ink/10">
          <X className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
