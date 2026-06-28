/**
 * ============================================================================
 *  05-match-orders.js  —  k6 load test #5: the trade-execution (matching) path
 * ============================================================================
 *
 * WHAT THIS MEASURES — and how it differs from #3/#4
 *   Tests #3/#4 placed orders that just RESTED (no opposite side, so no trade).
 *   That measured the "insert into the book" path. THIS test makes every taker
 *   order immediately MATCH resting liquidity, triggering the full settlement
 *   path inside one DB transaction:
 *     - insert a trade row
 *     - settleTrade: lock + update BOTH wallets (buyer + seller)
 *     - update BOTH positions (buyer + seller)
 *     - update market stats
 *     - publish to Redis
 *   So #5 vs #4 isolates the cost of SETTLEMENT on top of a plain order write.
 *
 * THE SETUP (why it's shaped this way)
 *   Self-trading is blocked, so a match needs two different users. We seed:
 *     - ONE "maker": posts deep resting SELL YES liquidity at price 99.
 *     - MANY "takers" (one per VU): each places BUY YES at price 99, which
 *       crosses the maker's ask and executes a trade at price 99.
 *   BUY@99 locks 99/contract; SELL@99 locks (100-99)=1/contract — both cheap,
 *   so the seeded deposits cover far more orders than the test will place.
 *
 * ── EXPECTED BOTTLENECK (the lesson) ────────────────────────────────────────
 *   ponytail: every trade settles against the SAME maker, so settleTrade takes a
 *   pessimistic lock on the MAKER's single wallet row on every match. Combined
 *   with the matching engine's per-market mutex, settlement SERIALIZES on that
 *   one counterparty row — so expect higher latency than #4 even with many
 *   takers. The upgrade path: many makers (spread the seller-side lock) and/or
 *   many markets (parallel matching). One maker is the honest worst case.
 *
 * RUN IT
 *   k6 run --quiet benchmark/k6/05-match-orders.js
 * ============================================================================
 */
import http from 'k6/http';
import { check, fail } from 'k6';
import { renderSummary } from './summary.js';

const VUS = 10;             // ponytail: one maker serializes settlement on its own
                            // wallet+position rows, so high concurrency just queues
                            // and times out. 10 VUs measures the settlement path at a
                            // load one maker sustains. To push higher, shard across
                            // many makers/markets (see header) — that's the scale path.
const PRICE = 99;            // both sides quote 99 so they cross at 99
const MAKER_ORDERS = 30;     // resting SELL orders to build a deep book
const MAKER_QTY = 2000;      // contracts per maker order -> 30*2000 = 60k fills available

export const options = {
  stages: [
    { duration: '10s', target: VUS },
    { duration: '20s', target: VUS },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    // Settlement is the heaviest path; this is an exploratory bar, not a law.
    // If it's crossed, that's the finding: settlement + maker-row contention.
    http_req_duration: ['p(95)<800'],
  },
  setupTimeout: '120s', // registering VUS+1 users = many bcrypt cost-12 calls
};

const BASE = 'http://localhost:3001/api/v1';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

function registerAndFund(label) {
  const email = `${label}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const reg = http.post(
    `${BASE}/auth/register`,
    JSON.stringify({ email, password: 'Passw0rd!', username: label.slice(0, 18) }),
    { headers: JSON_HEADERS },
  );
  if (reg.status !== 201) fail(`register ${label} failed: ${reg.status} ${reg.body}`);
  const token = reg.json('token');
  const auth = { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } };
  const dep = http.post(`${BASE}/wallet/deposit`, JSON.stringify({ amount: 1000000 }), auth);
  if (dep.status !== 200 && dep.status !== 201) fail(`deposit ${label} failed: ${dep.status} ${dep.body}`);
  return token;
}

export function setup() {
  // 1) Maker + takers.
  const makerToken = registerAndFund('maker');
  const tokens = [];
  for (let i = 0; i < VUS; i++) tokens.push(registerAndFund(`taker${i}`));

  // 2) Market must be active BEFORE any order is placed.
  const makerAuth = { headers: { ...JSON_HEADERS, Authorization: `Bearer ${makerToken}` } };
  const expirationDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const mkt = http.post(
    `${BASE}/markets`,
    JSON.stringify({ title: 'Matching load test market', description: 'k6 trade-execution test.', category: 'loadtest', expirationDate }),
    makerAuth,
  );
  if (mkt.status !== 201) fail(`create market failed: ${mkt.status} ${mkt.body}`);
  const marketId = mkt.json('id');
  const act = http.patch(`${BASE}/markets/${marketId}/activate`, null, makerAuth);
  if (act.status !== 200) fail(`activate failed: ${act.status} ${act.body}`);

  // 3) Maker posts deep resting SELL liquidity for takers to hit.
  for (let i = 0; i < MAKER_ORDERS; i++) {
    const r = http.post(
      `${BASE}/orders`,
      JSON.stringify({ marketId, side: 'SELL', contractType: 'YES', price: PRICE, quantity: MAKER_QTY }),
      makerAuth,
    );
    if (r.status !== 201) fail(`maker liquidity order ${i} failed: ${r.status} ${r.body}`);
  }

  return { tokens, marketId };
}

export default function (data) {
  const token = data.tokens[(__VU - 1) % data.tokens.length];
  // BUY YES @ 99 crosses the maker's resting SELL @ 99 -> a trade executes.
  const res = http.post(
    `${BASE}/orders`,
    JSON.stringify({ marketId: data.marketId, side: 'BUY', contractType: 'YES', price: PRICE, quantity: 1 }),
    { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } },
  );
  check(res, {
    'status is 201': (r) => r.status === 201,
    'a trade executed': (r) => {
      // The placeOrder response is { order, trades: [...] }. A real match has >=1 trade.
      try { return JSON.parse(r.body).trades.length > 0; } catch { return false; }
    },
  });
}

export function handleSummary(data) {
  return renderSummary(data, 'Order matching — full settlement path (one maker)');
}
