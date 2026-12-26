import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import ListingCard, { ListingGrid, ListingGridSkeleton } from '../components/ListingCard';
import { EmptyState, ErrorState, PageHeading } from '../components/ui';
import { useSaved } from '../context/SavedContext';
import { api } from '../lib/api';

export default function Saved() {
  const { savedIds } = useSaved();
  const [listings, setListings] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    api.saved.list().then((d) => setListings(d.listings)).catch((err) => setError(err.message));
  };
  useEffect(load, []);

  const shown = listings?.filter((l) => savedIds.has(l.id));
  return (
    <div>
      <PageHeading title="Saved posts">Posts you want to come back to. Only you can see this list.</PageHeading>
      {error && <ErrorState message={error} onRetry={load} />}
      {!shown && !error && <ListingGridSkeleton count={3} />}
      {shown?.length === 0 && (
        <EmptyState icon={Bookmark} title="No saved posts yet" action={<Link to="/browse" className="btn-primary">Browse posts</Link>}>
          Press the bookmark on any post to keep it here.
        </EmptyState>
      )}
      {shown?.length > 0 && <ListingGrid>{shown.map((l) => <ListingCard key={l.id} listing={l} />)}</ListingGrid>}
    </div>
  );
}
