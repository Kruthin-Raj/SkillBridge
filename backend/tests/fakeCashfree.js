/** Stands in for Cashfree's servers in tests, with the same addresses, fields and rules as their docs. */
export function fakeCashfree() {
  const state = { orders: new Map(), refunds: new Map(), vendors: new Map(), payoutDates: [], calls: [], down: new Set(), refundStatus: 'SUCCESS' };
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
    if (method === 'POST' && path === '/easy-split/vendors') {
      if (state.vendors.has(body.vendor_id)) return answer(409, { code: 'vendor_already_exists', message: 'Vendor already exists' });
      if (body.kyc_details.pan === 'AAAPA0000A') return answer(400, { code: 'pan_invalid', message: 'Invalid PAN' });
      state.vendors.set(body.vendor_id, { ...body, status: 'IN_BENE_CREATION' });
      return answer(200, state.vendors.get(body.vendor_id));
    }
    if ((m = path.match(/^\/easy-split\/vendors\/([^/]+)$/))) {
      if (!state.vendors.has(m[1])) return missing();
      if (method === 'PATCH') Object.assign(state.vendors.get(m[1]), body, { status: 'IN_BENE_CREATION' });
      return answer(200, state.vendors.get(m[1]));
    }
    if ((m = path.match(/^\/api\/v2\/easy-split\/orders\/([^/]+)\/settlement-eligibility\/vendors\/([^/]+)$/))) {
      const date = new Date(`${body.settlementEligibilityDateUpdate.replace(' ', 'T')}+05:30`);
      state.payoutDates.push({ order: m[1], vendor: m[2], date });
      return answer(200, { status: 'OK', subCode: '200' });
    }
    return missing();
  };

  state.pay = (orderId) => Object.assign(state.orders.get(orderId), { order_status: 'PAID' });
  state.approveVendors = () => state.vendors.forEach((v) => Object.assign(v, { status: 'ACTIVE' }));
  state.payoutDate = (orderId) => state.payoutDates.filter((p) => p.order === orderId).at(-1)?.date;
  return state;
}
