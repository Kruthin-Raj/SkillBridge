import { Navigate, useSearchParams } from 'react-router-dom';
import { CircleCheck } from 'lucide-react';
import { EmptyState } from '../components/ui';
import { useAuth } from '../context/AuthContext';

/** Cashfree sends people here after paying. It may be a browser in which they are not signed in. */
export default function PaymentReturn() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const task = params.get('task') ?? '';
  const known = /^[0-9a-f-]{36}$/i.test(task);
  if (user) return <Navigate to={known ? `/listings/${task}?payment=check` : '/dashboard'} replace />;
  return (
    <div className="mx-auto max-w-lg py-10">
      <EmptyState icon={CircleCheck} title="You can close this page">
        Go back to where you use SkillBridge and open your task. It shows whether the payment arrived, usually within a minute.
      </EmptyState>
    </div>
  );
}
