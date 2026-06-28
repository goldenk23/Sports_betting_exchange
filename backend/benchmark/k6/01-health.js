/**
 * ============================================================================
 *  01-health.js  —  k6 load test #1: the raw ceiling
 * ============================================================================
 *
 * WHAT THIS MEASURES
 *   GET /api/v1/health does almost no work — it reads one in-memory boolean
 *   (is the DB connection initialized?) and returns JSON. There is NO auth,
 *   NO query, NO bcrypt. So this number is the *upper bound*: the most requests
 *   per second this machine + Node + NestJS can push through. Every later test
 *   (auth, orders) will be SLOWER than this — that's the point of measuring it
 *   first: it's the speed limit everything else lives under.
 *
 * HOW K6 WORKS (mental model)
 *   k6 spins up N "virtual users" (VUs). Each VU is a loop: it runs the
 *   `default` function below, again and again, until the test duration ends.
 *   More VUs = more concurrent load. k6 records the latency of every request.
 *
 * RUN IT
 *   k6 run benchmark/k6/01-health.js
 * ============================================================================
 */
import http from 'k6/http';
import { check } from 'k6';

// `options` = the load profile. "stages" ramp VUs up and down over time, which
// is more realistic than a flat load (real traffic grows, peaks, drains).
export const options = {
  stages: [
    { duration: '10s', target: 50 },  // ramp 0 -> 50 VUs over 10s
    { duration: '20s', target: 50 },  // hold 50 VUs for 20s (the steady-state we measure)
    { duration: '5s', target: 0 },    // ramp back down to 0
  ],
  // thresholds = automated pass/fail. If these are violated, k6 exits non-zero,
  // so this doubles as a regression gate, not just a report.
  thresholds: {
    http_req_failed: ['rate<0.01'],          // <1% of requests may fail
    http_req_duration: ['p(95)<50'],         // 95% of requests must finish under 50ms
  },
};

const BASE = 'http://localhost:3001/api/v1';

// This is what each virtual user does on every loop iteration.
export default function () {
  const res = http.get(`${BASE}/health`);
  // `check` records a pass/fail metric but does NOT stop the test on failure
  // (unlike an assert). Good for seeing how often a condition holds under load.
  check(res, {
    'status is 200': (r) => r.status === 200,
    'body says healthy': (r) => r.body.includes('healthy'),
  });
}
