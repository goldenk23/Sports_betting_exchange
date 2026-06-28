/**
 * ============================================================================
 *  04-place-order-multiuser.js  —  test #3, fixed: spread load across users
 * ============================================================================
 *
 * WHY THIS EXISTS
 *   Test #3 (03-place-order.js) used ONE user, so every order fought for the
 *   SAME wallet row's pessimistic lock and the 50 virtual users serialized into
 *   a queue. That measured single-row CONTENTION, not the system's throughput.
 *
 *   This version seeds ONE user PER virtual user. Each VU places orders as its
 *   own account, so the wallet-row locks land on DIFFERENT rows and run in
 *   parallel (bounded now by the DB connection pool and CPU, not one lock).
 *   Same endpoint, same load shape as #3 — only the contention changes — so the
 *   latency/throughput delta isolates exactly the cost of that single-row lock.
 *
 *   NOTE: all orders still target ONE market, and the matching engine processes
 *   each market under a per-market mutex (required for correctness — you can't
 *   match the same book concurrently). So a single market has an inherent serial
 *   step; that's by design, not a bug. We keep all orders BUY YES @ price 1 so
 *   they never cross (no opposing SELLs) and just rest — a pure write test.
 *
 * RUN IT
 *   k6 run --quiet benchmark/k6/04-place-order-multiuser.js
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
  // setup registers VUS users, each a bcrypt cost-12 call (~300ms), so give it room.
  setupTimeout: '120s',
};

const BASE = 'http://localhost:3001/api/v1';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function setup() {
  const tokens = [];
  // 1) Register + fund one user per VU.
  for (let i = 0; i < VUS; i++) {
    const email = `multi_${Date.now()}_${i}@example.com`;
    const reg = http.post(
      `${BASE}/auth/register`,
      JSON.stringify({ email, password: 'Passw0rd!', username: `multi${i}` }),
      { headers: JSON_HEADERS },
    );
    if (reg.status !== 201) fail(`register ${i} failed: ${reg.status} ${reg.body}`);
    const token = reg.json('token');
    const auth = { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } };
    const dep = http.post(`${BASE}/wallet/deposit`, JSON.stringify({ amount: 1000000 }), auth);
    if (dep.status !== 200 && dep.status !== 201) fail(`deposit ${i} failed: ${dep.status} ${dep.body}`);
    tokens.push(token);
  }

  // 2) One shared, active market (created by the first user).
  const auth0 = { headers: { ...JSON_HEADERS, Authorization: `Bearer ${tokens[0]}` } };
  const expirationDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const mkt = http.post(
    `${BASE}/markets`,
    JSON.stringify({ title: 'Multiuser load test market', description: 'k6 multiuser order test.', category: 'loadtest', expirationDate }),
    auth0,
  );
  if (mkt.status !== 201) fail(`create market failed: ${mkt.status} ${mkt.body}`);
  const marketId = mkt.json('id');
  const act = http.patch(`${BASE}/markets/${marketId}/activate`, null, auth0);
  if (act.status !== 200) fail(`activate failed: ${act.status} ${act.body}`);

  return { tokens, marketId };
}

export default function (data) {
  // __VU is k6's built-in 1-based virtual-user id. Each VU maps to its own token,
  // so each VU trades as a different user → different wallet row → no shared lock.
  const token = data.tokens[(__VU - 1) % data.tokens.length];
  const res = http.post(
    `${BASE}/orders`,
    JSON.stringify({ marketId: data.marketId, side: 'BUY', contractType: 'YES', price: 1, quantity: 1 }),
    { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } },
  );
  check(res, {
    'status is 201': (r) => r.status === 201,
    'order has id': (r) => r.body.includes('id'),
  });
}

// Print a clean, readable result block at the end of the run.
export function handleSummary(data) {
  return renderSummary(data, 'Order placement — multi user (one wallet row per VU)');
}
