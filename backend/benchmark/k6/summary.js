/**
 * ============================================================================
 *  summary.js  —  shared k6 end-of-test report
 * ============================================================================
 *  k6 calls handleSummary(data) ONCE after a test finishes; whatever string we
 *  return for 'stdout' is printed to the terminal (and replaces k6's default
 *  summary). renderSummary() turns the raw metrics into one clean, readable
 *  block so the headline numbers don't get lost in k6's verbose default output.
 *
 *  Usage in a test script:
 *    import { renderSummary } from './summary.js';
 *    export function handleSummary(data) {
 *      return renderSummary(data, 'My test title');
 *    }
 * ============================================================================
 */

// Round to 1 decimal and pad, so columns line up regardless of magnitude.
const ms = (n) => (n === undefined ? '-' : `${n.toFixed(1)}ms`);
const BAR = '='.repeat(64);

export function renderSummary(data, title) {
  const m = data.metrics;
  const reqs = m.http_reqs ? m.http_reqs.values : { count: 0, rate: 0 };
  const dur = m.http_req_duration ? m.http_req_duration.values : {};
  const failRate = m.http_req_failed ? m.http_req_failed.values.rate : 0;
  const failCount = Math.round((reqs.count || 0) * failRate);
  const checksRate = m.checks ? m.checks.values.rate : null;

  // Collect every threshold result (pass/fail) across all metrics.
  const thresholdLines = [];
  for (const name in m) {
    const t = m[name].thresholds;
    if (!t) continue;
    for (const expr in t) {
      const ok = t[expr].ok;
      thresholdLines.push(`    ${ok ? '[PASS]' : '[FAIL]'}  ${name}  ${expr}`);
    }
  }

  const lines = [
    '',
    BAR,
    `  BENCHMARK: ${title}`,
    BAR,
    `  Requests      : ${reqs.count} total   (${(reqs.rate || 0).toFixed(1)} req/s)`,
    `  Success rate  : ${((1 - failRate) * 100).toFixed(2)}%   (${failCount} failed)`,
    `  Latency       : avg ${ms(dur.avg)} | med ${ms(dur.med)} | p90 ${ms(dur['p(90)'])} | p95 ${ms(dur['p(95)'])} | max ${ms(dur.max)}`,
  ];
  if (checksRate !== null) {
    lines.push(`  Checks passed : ${(checksRate * 100).toFixed(2)}%`);
  }
  if (thresholdLines.length) {
    lines.push('  ' + '-'.repeat(62));
    lines.push('  Thresholds:');
    lines.push(...thresholdLines);
  }
  lines.push(BAR, '');

  return { stdout: lines.join('\n') };
}
