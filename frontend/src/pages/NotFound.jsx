import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../components/ui';

/**
 * React page component for NotFound view.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg">
      <EmptyState icon={Compass} title="Page not found" action={<Link to="/browse" className="btn-primary">Browse posts</Link>}>That link does not lead anywhere on SkillBridge.</EmptyState>
    </div>
  );
}
