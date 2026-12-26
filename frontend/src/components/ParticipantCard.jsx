import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag } from 'lucide-react';
import ReportModal from './ReportModal';
import { Avatar } from './ui';
import { useAuth } from '../context/AuthContext';

/**
 * React component for ParticipantCard.
 * @author = kruthinraj
 * @date = 2026-08-29
 */

export default function ParticipantCard({ user, role, listingId }) {
  const { user: currentUser } = useAuth();
  const [reportOpen, setReportOpen] = useState(false);

  if (!user) return null;

  return (
    <>
      <div className="card flex items-center gap-3 !p-3">
        <Link to={`/users/${user.id}`} className="flex min-w-0 flex-1 items-center gap-3 hover:underline">
          <Avatar user={user} className="!h-10 !w-10" />
          <span className="min-w-0">
            <span className="block truncate font-bold">{user.full_name || 'Student'}</span>
            <span className="block text-xs capitalize text-cw-text-3">{role.replace('_', ' ')}</span>
          </span>
        </Link>
        {currentUser && currentUser.id !== user.id && (
          <button type="button" onClick={() => setReportOpen(true)} aria-label={`Report ${user.full_name || 'student'}`} title="Report a problem" className="icon-btn"><Flag className="h-4 w-4" /></button>
        )}
      </div>
      {reportOpen && <ReportModal reportedUser={user} listingId={listingId} onClose={() => setReportOpen(false)} />}
    </>
  );
}
