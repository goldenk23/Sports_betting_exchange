/**
 * ============================================================================
 *  03-place-order.js  —  k6 load test #3: the write path (placing orders)
 * ============================================================================
 *
 * WHAT THIS MEASURES
 *   POST /api/v1/orders is the heaviest endpoint. A single call:
 *     1. validates the market is active (a DB read),
 *     2. opens a DB TRANSACTION,
 *     3. locks funds on the user's wallet row (a DB write),
 *     4. inserts the order row (a DB write),
 *     5. runs the in-memory matching engine,
 *     6. publishes an order-book update to Redis,
 *     7. commits.
 *   Compare its throughput to test #2 (a single read) to feel the cost of a
 *   transactional WRITE path versus a READ.
 *
 * WHY THE ORDERS REST (don't match)
 *   The engine blocks self-trading, and we seed ONE user, so this user's orders
 *   can never match each other — they just rest in the book. That deliberately
 *   isolates the order-WRITE cost (no trade settlement / position updates), the
 *   same "resting insert" path measured in the engine micro-benchmark.
 *
 * ── KNOWN BOTTLENECK (read this, it's the lesson) ───────────────────────────
 *   ponytail: every order here locks funds on the SAME wallet row, inside a
 *   transaction. With one user, concurrent placements SERIALIZE on that row
 *   lock — so this number reflects write path + single-row contention, NOT the
 *   system's true ceiling. To measure max throughput you'd seed many users so
 *   load spreads across many wallet rows. This single-user version is the
 *   honest baseline that exposes the contention.
 *
 * RUN IT
 *   k6 run --quiet benchmark/k6/03-place-order.js
 * ============================================================================
 */
import http from 'k6/http';
import { check, fail } from 'k6';
import { renderSummary } from './summary.js';

export const options = {
  // Same stage shape as tests #1/#2 so the numbers are comparable.
  stages: [
    { duration: '10s', target: 50 },
    { duration: '20s', target: 50 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    // A write+transaction is much slower than a read; this bar is a starting
    // guess. If it fails, that itself is a finding worth discussing.
    http_req_duration: ['p(95)<3000'],
  },
};

const BASE = 'http://localhost:3001/api/v1';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// ── setup(): runs ONCE. Builds everything an order needs: a funded user and an
//    active market. Returns the token + marketId for the measured loop. ──
export function setup() {
  // 1) Register a user (also gives us a wallet with balance 0 and a JWT).
  const email = `ordertest_${Date.now()}@example.com`;
  const reg = http.post(
    `${BASE}/auth/register`,
    JSON.stringify({ email, password: 'Passw0rd!', username: 'ordertester' }),
    { headers: JSON_HEADERS },
  );
  if (reg.status !== 201) fail(`setup register failed: ${reg.status} ${reg.body}`);
  const token = reg.json('token');
  const auth = { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } };

  // 2) Fund the wallet. Max deposit is 1,000,000/call; orders below lock just 1
  //    unit each (price 1 x qty 1), so one deposit funds ~1,000,000 orders.
  const dep = http.post(`${BASE}/wallet/deposit`, JSON.stringify({ amount: 1000000 }), auth);
  if (dep.status !== 200 && dep.status !== 201) {
    fail(`setup deposit failed: ${dep.status} ${dep.body}`);
  }

  // 3) Create a market (starts in 'draft'). expirationDate must be in the future.
  const expirationDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const mkt = http.post(
    `${BASE}/markets`,
    JSON.stringify({
      title: 'Load test market',
      description: 'Market used by the k6 order-placement load test.',
      category: 'loadtest',
      expirationDate,
    }),
    auth,
  );
  if (mkt.status !== 201) fail(`setup create market failed: ${mkt.status} ${mkt.body}`);
  const marketId = mkt.json('id');

  // 4) Activate it — orders are rejected unless the market is 'active'.
  const act = http.patch(`${BASE}/markets/${marketId}/activate`, null, auth);
  if (act.status !== 200) fail(`setup activate market failed: ${act.status} ${act.body}`);

  return { token, marketId };
}

// ── default(): the measured loop — place one resting BUY order per iteration. ──
export default function (data) {
  const res = http.post(
    `${BASE}/orders`,
    JSON.stringify({
      marketId: data.marketId,
      side: 'BUY',
      contractType: 'YES',
      price: 1,      // within the 1-99 range; minimizes locked funds (1 x 1 = 1)
      quantity: 1,
    }),
    { headers: { ...JSON_HEADERS, Authorization: `Bearer ${data.token}` } },
  );
  check(res, {
    'status is 201': (r) => r.status === 201,
    'order has id': (r) => r.body.includes('id'),
  });
}

// Print a clean, readable result block at the end of the run.
export function handleSummary(data) {
  return renderSummary(data, 'Order placement — single user (one wallet row)');
}
