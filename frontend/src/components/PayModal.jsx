import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { openCheckout } from '../lib/cashfree';
import { formatINR } from '../lib/format';
import { Field, Modal } from './ui';

/** Asks for a mobile number and opens Cashfree's payment page. */
export default function PayModal({ product, price, listingId, title, mode, onClose, children }) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const pay = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await openCheckout(await api.payments.order({ product, listing_id: listingId, phone: phone.trim() }));
    } catch (err) {
      toast(err.message, 'error');
      setBusy(false);
    }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={pay} className="space-y-4">
        {mode === 'sandbox' && <p className="rounded-lg bg-sun px-3 py-2 text-sm font-bold text-ink">Test, no real money</p>}
        <div className="text-sm text-cw-text-2">{children}</div>
        <Field label="Your mobile number" hint="Cashfree needs it for the payment. We do not keep it.">
          <input type="tel" inputMode="numeric" autoComplete="tel-national" required pattern="\s*[6-9][0-9]{9}\s*" title="A 10-digit Indian mobile number" maxLength={12} value={phone} onChange={(e) => setPhone(e.target.value)} className="field" />
        </Field>
        <button type="submit" disabled={busy} className="btn-primary h-12 w-full text-base">{busy ? 'Opening Cashfree…' : `Pay ${formatINR(price)}`}</button>
        <p className="text-xs text-cw-text-3">One payment, no subscription. By paying you accept our <Link to="/terms" className="underline">terms</Link> and <Link to="/refunds" className="underline">refund rules</Link>.</p>
      </form>
    </Modal>
  );
}
