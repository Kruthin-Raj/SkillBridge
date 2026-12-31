import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const OFF = { enabled: false, fee_percent: 0, max_hold_days: 30 };
let cached = null;

/** Whether this site takes online payments, and on what terms. Off until the server says otherwise. */
export function usePaymentConfig() {
  const [config, setConfig] = useState(cached ?? OFF);
  useEffect(() => {
    if (cached) return undefined;
    let active = true;
    api.payments
      .config()
      .then((found) => {
        cached = found;
        if (active) setConfig(found);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return config;
}
