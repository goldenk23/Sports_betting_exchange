/**
 * ============================================================================
 *  06-place-order-multimarket.js  —  isolate the per-market matching mutex
 * ============================================================================
 *
 * THE EXPERIMENT
 *   #4 gave each VU its own USER (no shared wallet row) but pointed everyone at
 *   ONE market. The matching engine processes each market under a per-market
 *   mutex, so all order PROCESSING still serialized through that one lock —
 *   which we suspect capped #4 at ~264 req/s even after the pool bump.
 *
 *   This test gives each VU its own USER *and* its own MARKET. Now nothing is
 *   shared: different wallet rows AND different order-book locks, so order
 *   processing runs fully in parallel. If throughput jumps well past #4, the
 *   per-market mutex was the bottleneck — proven by removing it.
 *
 * Everything else (load shape, BUY YES @ 1 resting orders) matches #4 so the
 * only variable changed is "one market" -> "one market per VU".
 *
 * RUN IT
 *   k6 run --quiet benchmark/k6/06-place-order-multimarket.js
 * ============================================================================
 */
import http from 'k6/http';
import { check, fail } from 'k6';
import { renderSummary } from './summary.js';

const VUS = 50;

export const options = {
  stages: [
    { duration: '10s', target: VUS },
    { duration: '20s', target: VUS },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
  setupTimeout: '120s',
};

const BASE = 'http://localhost:3001/api/v1';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function setup() {
  const users = []; // { token, marketId } — one self-contained pair per VU
  const expirationDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  for (let i = 0; i < VUS; i++) {
    // Register + fund a user.
    const email = `mm_${Date.now()}_${i}@example.com`;
    const reg = http.post(
      `${BASE}/auth/register`,
      JSON.stringify({ email, password: 'Passw0rd!', username: `mm${i}` }),
      { headers: JSON_HEADERS },
    );
    if (reg.status !== 201) fail(`register ${i} failed: ${reg.status} ${reg.body}`);
    const token = reg.json('token');
    const auth = { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } };

    const dep = http.post(`${BASE}/wallet/deposit`, JSON.stringify({ amount: 1000000 }), auth);
    if (dep.status !== 200 && dep.status !== 201) fail(`deposit ${i} failed: ${dep.status} ${dep.body}`);

    // Each user gets its OWN market (its own order-book lock).
    const mkt = http.post(
      `${BASE}/markets`,
      JSON.stringify({ title: `mm market ${i}`, description: 'per-VU market', category: 'loadtest', expirationDate }),
      auth,
    );
    if (mkt.status !== 201) fail(`create market ${i} failed: ${mkt.status} ${mkt.body}`);
    const marketId = mkt.json('id');
    const act = http.patch(`${BASE}/markets/${marketId}/activate`, null, auth);
    if (act.status !== 200) fail(`activate ${i} failed: ${act.status} ${act.body}`);

    users.push({ token, marketId });
  }

  return { users };
}

export default function (data) {
  // Each VU maps to its own {token, marketId} pair — fully independent of others.
  const me = data.users[(__VU - 1) % data.users.length];
  const res = http.post(
    `${BASE}/orders`,
    JSON.stringify({ marketId: me.marketId, side: 'BUY', contractType: 'YES', price: 1, quantity: 1 }),
    { headers: { ...JSON_HEADERS, Authorization: `Bearer ${me.token}` } },
  );
  check(res, {
    'status is 201': (r) => r.status === 201,
    'order has id': (r) => r.body.includes('id'),
  });
}

export function handleSummary(data) {
  return renderSummary(data, 'Order placement — one user AND one market per VU');
}
