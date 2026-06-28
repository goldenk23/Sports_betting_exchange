/**
 * ============================================================================
 *  08-stress-orders.js  —  stress / breakpoint test for the write path
 * ============================================================================
 *
 * WHAT THIS IS (different from a load test)
 *   #3-#6 ran a FIXED load (50 VUs) to measure steady-state throughput. A
 *   STRESS test instead RAMPS the load up past the comfort zone to find the
 *   "knee" — the concurrency level where latency explodes and/or requests
 *   start failing. That tells you the system's ceiling and what breaks first
 *   (here: the DB connection pool + per-order transaction latency).
 *
 * SETUP
 *   Seeds a fixed pool of users+markets (like #06, no shared contention), then
 *   ramps virtual users far beyond that count. Beyond the seeded count VUs reuse
 *   accounts (modulo), so very high VU counts also reintroduce per-row pressure
 *   — exactly what a stress test should expose.
 *
 * NOTE: thresholds here are intentionally loose — we EXPECT degradation at the
 * top end; the goal is to observe where it happens, not to pass/fail.
 *
 * RUN IT
 *   k6 run --quiet benchmark/k6/08-stress-orders.js
 * ============================================================================
 */
import http from 'k6/http';
import { check, fail } from 'k6';
import { renderSummary } from './summary.js';

const SEED = 40; // distinct users+markets to seed

export const options = {
  // Climb in steps so the summary's percentiles capture the whole ramp; watch
  // for the point where p95 latency and error rate take off.
  stages: [
    { duration: '10s', target: 50 },
    { duration: '15s', target: 100 },
    { duration: '15s', target: 200 },
    { duration: '15s', target: 300 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    // Loose: a stress test is for observation. >50% failure is the only hard "fell over" line.
    http_req_failed: ['rate<0.5'],
  },
  setupTimeout: '120s',
};

const BASE = 'http://localhost:3001/api/v1';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function setup() {
  const users = [];
  const expirationDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  for (let i = 0; i < SEED; i++) {
    const reg = http.post(
      `${BASE}/auth/register`,
      JSON.stringify({ email: `stress_${Date.now()}_${i}@example.com`, password: 'Passw0rd!', username: `stress${i}` }),
      { headers: JSON_HEADERS },
    );
    if (reg.status !== 201) fail(`register ${i} failed: ${reg.status} ${reg.body}`);
    const token = reg.json('token');
    const auth = { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } };
    http.post(`${BASE}/wallet/deposit`, JSON.stringify({ amount: 1000000 }), auth);
    const mkt = http.post(
      `${BASE}/markets`,
      JSON.stringify({ title: `stress market ${i}`, description: 'stress', category: 'loadtest', expirationDate }),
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
  const res = http.post(
    `${BASE}/orders`,
    JSON.stringify({ marketId: me.marketId, side: 'BUY', contractType: 'YES', price: 1, quantity: 1 }),
    { headers: { ...JSON_HEADERS, Authorization: `Bearer ${me.token}` } },
  );
  check(res, { 'status is 201': (r) => r.status === 201 });
}

export function handleSummary(data) {
  return renderSummary(data, 'STRESS — order placement ramped 50->300 VUs (find the knee)');
}
