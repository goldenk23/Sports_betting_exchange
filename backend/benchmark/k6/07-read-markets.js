/**
 * ============================================================================
 *  07-read-markets.js  —  read-path load test (GET /markets, no auth)
 * ============================================================================
 *
 * WHAT THIS MEASURES
 *   GET /api/v1/markets is a public read that hits Postgres on EVERY call
 *   (no cache is wired — PubSubService.cacheMarketData exists but is never
 *   invoked). So this number is "how fast can we serve an uncached DB read
 *   list". It's the natural place to later prove the dormant Redis cache:
 *   wiring it should cut Postgres load and lift this number.
 *
 *   Compare to #2 (/wallet, ~1.9k/s): this is also a read, but returns a list
 *   (all markets) and skips the JWT user lookup (no auth), so it isolates the
 *   "list query + serialization" cost.
 *
 * RUN IT
 *   k6 run --quiet benchmark/k6/07-read-markets.js
 * ============================================================================
 */
import http from 'k6/http';
import { check } from 'k6';
import { renderSummary } from './summary.js';

export const options = {
  stages: [
    { duration: '10s', target: 50 },
    { duration: '20s', target: 50 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<150'],
  },
};

const BASE = 'http://localhost:3001/api/v1';

export default function () {
  const res = http.get(`${BASE}/markets`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'returns a JSON array': (r) => r.body.startsWith('['),
  });
}

export function handleSummary(data) {
  return renderSummary(data, 'Read path — GET /markets (uncached DB read)');
}
