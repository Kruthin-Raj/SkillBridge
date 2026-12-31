/** Stands in for Cashfree's servers in tests, with the same addresses, fields and rules as their docs. */
export function fakeCashfree() {
  const state = { orders: new Map(), refunds: new Map(), calls: [], down: new Set(), refundStatus: 'SUCCESS' };
  const real = globalThis.fetch;
  const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const missing = () => answer(404, { code: 'not_found', message: 'not found' });

  globalThis.fetch = async (url, options = {}) => {
    const { host, pathname } = new URL(url);
    if (!host.endsWith('cashfree.com')) return real(url, options);
    const method = options.method ?? 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    state.calls.push({ method, pathname, body });
    const path = pathname.replace(/^\/pg/, '');
    for (const part of state.down) if (`${method} ${path}`.includes(part)) throw new TypeError('fetch failed');

    let m;
    if (method === 'POST' && path === '/orders') {
      const order = { ...body, order_status: 'ACTIVE', payment_session_id: `session_${body.order_id}` };
      state.orders.set(body.order_id, order);
      return answer(200, order);
    }
    if ((m = path.match(/^\/orders\/([^/]+)$/))) return state.orders.has(m[1]) ? answer(200, state.orders.get(m[1])) : missing();
    if ((m = path.match(/^\/orders\/([^/]+)\/refunds$/))) {
      if (state.refunds.has(body.refund_id)) return answer(409, { code: 'refund_already_exists', message: 'exists' });
      const refund = { ...body, order_id: m[1], refund_status: state.refundStatus };
      state.refunds.set(body.refund_id, refund);
      return answer(200, refund);
    }
    if ((m = path.match(/^\/orders\/[^/]+\/refunds\/([^/]+)$/))) return state.refunds.has(m[1]) ? answer(200, state.refunds.get(m[1])) : missing();
    return missing();
  };

  state.pay = (orderId) => Object.assign(state.orders.get(orderId), { order_status: 'PAID' });
  return state;
}
