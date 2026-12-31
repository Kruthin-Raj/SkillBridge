const SDK = 'https://sdk.cashfree.com/js/v3/cashfree.js';
let loading = null;

/** Cashfree's script is loaded only when somebody pays, so no other page contacts them. */
function loadSdk() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SDK;
    script.onload = () => resolve(window.Cashfree);
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('The payment page could not be opened. Check your connection and try again.'));
    };
    document.head.append(script);
  });
  return loading;
}

/** Leaves SkillBridge for Cashfree's own payment page. */
export async function openCheckout({ session_id: paymentSessionId, mode }) {
  const Cashfree = await loadSdk();
  const result = await Cashfree({ mode }).checkout({ paymentSessionId, redirectTarget: '_self' });
  if (result?.error) throw new Error(result.error.message || 'The payment page could not be opened');
}
