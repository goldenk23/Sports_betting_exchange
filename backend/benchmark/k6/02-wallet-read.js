/**
 * ============================================================================
 *  02-wallet-read.js  —  k6 load test #2: an authenticated DB read
 * ============================================================================
 *
 * WHAT THIS MEASURES
 *   GET /api/v1/wallet is the first "real" endpoint: it requires a valid JWT
 *   (so the request passes through the auth guard) and it runs a real SELECT
 *   against Postgres. Comparing this number to test #1 (/health) tells you the
 *   COST of "auth check + one DB round-trip" versus the raw framework ceiling.
 *
 * THE BIG IDEA — setup() runs ONCE
 *   `setup()` below executes a single time before any load is applied. It
 *   registers one user and logs in to get a JWT. We do this here — NOT inside
 *   the loop — because login uses bcrypt at cost 12 (~200-400ms by design).
 *   If we logged in every iteration we'd be benchmarking bcrypt, not the wallet
 *   read. setup()'s return value is passed as the `data` argument to the
 *   default function, so every virtual user reuses the same token.
 *
 * RUN IT
 *   k6 run benchmark/k6/02-wallet-read.js
 * ============================================================================
 */
import http from 'k6/http';
import { check, fail } from 'k6';

export const options = {
  stages: [
    { duration: '10s', target: 50 },
    { duration: '20s', target: 50 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    // A DB round-trip is slower than /health, so we relax the bar to 100ms.
    http_req_duration: ['p(95)<100'],
  },
};

const BASE = 'http://localhost:3001/api/v1';

// ── setup(): runs ONCE, before the load. Return value -> `data` below. ──
export function setup() {
  // Unique email per run so re-running the test never collides with an
  // already-registered user (register throws 409 on duplicate email).
  const email = `loadtest_${Date.now()}@example.com`;
  const password = 'Passw0rd!'; // satisfies the RegisterDto regex (upper/lower/digit/special)

  const registerRes = http.post(
    `${BASE}/auth/register`,
    JSON.stringify({ email, password, username: 'loadtester' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  // If setup can't get a token, abort loudly — running the test would be meaningless.
  if (registerRes.status !== 201) {
    fail(`setup register failed: ${registerRes.status} ${registerRes.body}`);
  }

  const token = registerRes.json('token'); // register already returns a JWT
  return { token };
}

// ── default(): the measured loop. `data` is whatever setup() returned. ──
export default function (data) {
  const res = http.get(`${BASE}/wallet`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });
  check(res, {
    'status is 200': (r) => r.status === 200,
    'has balance field': (r) => r.body.includes('balance'),
  });
}
