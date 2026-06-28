/**
 * ============================================================================
 *  09-cancel-order.js  —  the order-cancellation write path
 * ============================================================================
 *
 * WHAT THIS MEASURES
 *   DELETE /api/v1/orders/:id is the other write path we hadn't tested. Each
 *   cancel runs a transaction that: locks the order row, removes it from the
 *   in-memory order book, UNLOCKS the reserved funds (wallet update + a
 *   transaction row), and publishes an order-book update. So it's comparable in
 *   weight to a placement, on the "undo" side.
 *
 *   Each iteration places one resting order then cancels it. A dedicated Trend
 *   ('cancel_duration') isolates the cancel latency from the placement so the
 *   summary's http_req_duration isn't muddied by the place call.
 *
 * RUN IT
 *   k6 run --quiet benchmark/k6/09-cancel-order.js
 * ============================================================================
 */
import http from 'k6/http';
import { check, fail } from 'k6';
import { Trend } from 'k6/metrics';
import { renderSummary } from './summary.js';

const VUS = 50;
const cancelDuration = new Trend('cancel_duration', true); // isolate cancel latency (ms)

export const options = {
  stages: [
    { duration: '10s', target: VUS },
    { duration: '20s', target: VUS },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    cancel_duration: ['p(95)<500'],
  },
  setupTimeout: '120s',
};

const BASE = 'http://localhost:3001/api/v1';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function setup() {
  const users = [];
  const expirationDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  for (let i = 0; i < VUS; i++) {
    const reg = http.post(
      `${BASE}/auth/register`,
      JSON.stringify({ email: `cancel_${Date.now()}_${i}@example.com`, password: 'Passw0rd!', username: `cancel${i}` }),
      { headers: JSON_HEADERS },
    );
    if (reg.status !== 201) fail(`register ${i} failed: ${reg.status} ${reg.body}`);
    const token = reg.json('token');
    const auth = { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } };
    http.post(`${BASE}/wallet/deposit`, JSON.stringify({ amount: 1000000 }), auth);
    const mkt = http.post(
      `${BASE}/markets`,
      JSON.stringify({ title: `cancel market ${i}`, description: 'cancel', category: 'loadtest', expirationDate }),
      auth,
    );
    const marketId = mkt.json('id');
    http.patch(`${BASE}/markets/${marketId}/activate`, null, auth);
    users.push({ token, marketId });
  }
  return { users };
}

export default function (data) {
  const me = data.users[(__VU - 1) % data.users.length];
  const headers = { ...JSON_HEADERS, Authorization: `Bearer ${me.token}` };

  // Place a resting order to cancel.
  const place = http.post(
    `${BASE}/orders`,
    JSON.stringify({ marketId: me.marketId, side: 'BUY', contractType: 'YES', price: 1, quantity: 1 }),
    { headers },
  );
  if (place.status !== 201) return; // placement failures are measured elsewhere
  const orderId = place.json('order.id');

  // Cancel it — this is the path we care about.
  const cancel = http.del(`${BASE}/orders/${orderId}`, null, { headers });
  cancelDuration.add(cancel.timings.duration);
  check(cancel, {
    'cancel status is 200': (r) => r.status === 200,
    'order is cancelled': (r) => r.body.includes('cancelled'),
  });
}

export function handleSummary(data) {
  return renderSummary(data, 'Order cancellation — place then DELETE /orders/:id');
}
