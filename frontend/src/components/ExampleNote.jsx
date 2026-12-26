import { Link } from 'react-router-dom';

/** Tells visitors that they are looking at sample posts. */
export default function ExampleNote({ className = '' }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-ink bg-sun px-4 py-3 text-ink ${className}`}>
      <p className="min-w-0 flex-1 basis-64 text-sm font-semibold">These are example posts. Sign in to see the real ones from your own college.</p>
      <div className="flex gap-2">
        <Link to="/login" className="btn-stamp border-ink bg-white text-ink">Sign in</Link>
        <Link to="/register" className="btn-stamp border-ink bg-ink text-white">Join</Link>
      </div>
    </div>
  );
}
