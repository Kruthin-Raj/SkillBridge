import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const OFF = { enabled: false, products: {} };
let cached = null;

/** What can be bought, and for how much. Nothing until the server says so. */
export function usePremiumConfig() {
  const [config, setConfig] = useState(cached ?? OFF);
  useEffect(() => {
    if (cached) return undefined;
    let active = true;
    api.payments
      .config()
      .then((found) => {
        // An answer without products comes from an older server
        cached = found.products ? found : OFF;
        if (active) setConfig(cached);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return config;
}
