import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDate } from '../lib/format';
import ImageModal from './ImageModal';
import { Avatar, Stars } from './ui';

/** Reviews someone received, or with `given`, the ones they wrote. */
export default function ReviewList({ reviews, given = false }) {
  const [image, setImage] = useState(null);
  return (
    <ul className="space-y-3">
      {reviews.map((r) => {
        const person = given ? r.reviewee : r.reviewer;
        return (
          <li key={r.id} className="card !p-4">
            <div className="flex items-start gap-3">
              <Avatar user={person} className="!h-10 !w-10" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <Link to={`/users/${given ? r.reviewee_id : r.reviewer_id}`} className="font-bold hover:underline">{person?.full_name || 'Student'}</Link>
                  <span className="text-xs text-cw-text-3">{formatDate(r.created_at)}</span>
                </div>
                <Stars rating={r.rating} />
                {r.comment && <p className="mt-2 whitespace-pre-line break-words text-sm">{r.comment}</p>}
                {r.image_url && (
                  <button type="button" onClick={() => setImage(r.image_url)} className="mt-2 block">
                    <img src={r.image_url} alt="Review attachment, press to enlarge" className="max-h-40 rounded-lg border border-cw-border" />
                  </button>
                )}
                <Link to={`/listings/${r.listing_id}`} className="mt-2 inline-block text-sm font-semibold text-cw-accent hover:underline">{r.listing?.title || 'View post'}</Link>
              </div>
            </div>
          </li>
        );
      })}
      {image && <ImageModal src={image} alt="Review attachment" onClose={() => setImage(null)} />}
    </ul>
  );
}
