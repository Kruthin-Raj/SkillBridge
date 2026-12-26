import { Bookmark } from 'lucide-react';
import { useSaved } from '../context/SavedContext';

export default function SaveButton({ listingId, withLabel = false, className = '' }) {
  const { savedIds, toggleSaved } = useSaved();
  const saved = savedIds.has(listingId);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={withLabel ? undefined : 'Save post'}
      title={saved ? 'Remove from saved posts' : 'Save for later'}
      onClick={() => toggleSaved(listingId)}
      className={`${withLabel ? 'btn-ghost' : 'icon-btn border border-cw-border bg-cw-surface'} ${className}`}
    >
      <Bookmark className={`h-4 w-4 ${saved ? 'fill-sun text-cw-text-1 dark:text-sun' : ''}`} />
      {withLabel && (saved ? 'Saved' : 'Save')}
    </button>
  );
}
