/**
 * ============================================================================
 *  MATCHING ENGINE MICRO-BENCHMARK
 * ============================================================================
 *
 * WHAT THIS FILE DOES (in one line):
 *   It measures how fast MatchingEngine.processOrder() is, all by itself,
 *   with no database / Redis / network involved.
 *
 * HOW TO RUN:
 *   npm run bench:engine
 *
 * ----------------------------------------------------------------------------
 *  STUDY GUIDE - read this first
 * ----------------------------------------------------------------------------
 * There are only 4 ideas in this file that truly matter. If you can answer
 * these 4 questions out loud, you have learned everything important here.
 * The answers are written in plain English so you can revise from this file.
 *
 *  Q1. Why do we "warm up" before measuring?
 *      Node runs JavaScript on the V8 engine. V8 watches your code and, after
 *      a function has run many times, it secretly recompiles it into much
 *      faster machine code (this is called "JIT" = Just-In-Time compilation).
 *      So the FIRST runs are slow (unoptimized) and the LATER runs are fast.
 *      If we measured the first runs we'd report fake-slow numbers. The fix:
 *      run the code thousands of times first and THROW THOSE TIMINGS AWAY.
 *      That's the warmup() function below.
 *
 *  Q2. Why collect EVERY operation's time into an array, instead of just
 *      timing the whole loop once?
 *      Because one number (the average) hides problems. If 99 orders are fast
 *      and 1 is slow, the average looks "okay" and you never see the slow one.
 *      By saving every single timing, we can compute PERCENTILES (see Q3),
 *      which reveal the slow ones. Averages lie; percentiles tell the truth.
 *
 *  Q3. What is a percentile (p50 / p95 / p99)?
 *      Sort all the timings from fastest to slowest. Then:
 *        p50 = the middle value  -> "typical" order (half were faster).
 *        p95 = 95% of orders were at or below this -> the slower 5%.
 *        p99 = 99% were at or below this -> the painful "tail" (worst 1%).
 *      Real companies promise speed using percentiles, never averages,
 *      because the slow 1% are real users waiting.
 *
 *  Q4. Why are the two scenarios so different in speed, and why ignore "max"?
 *      Scenario B keeps the order book tiny, so matching is almost no work
 *      -> very fast. Scenario A lets the book GROW, and this book re-sorts its
 *      whole array on every insert, so it gets slower as it grows. Same engine,
 *      different amount of data = different speed. That contrast is the lesson.
 *      "max" (the single slowest timing) is usually just a garbage-collection
 *      pause (Node pausing to clean memory) - it's noise, so we never quote it
 *      as our latency. We quote p99 instead.
 *
 *  >>> Spend your learning time on: warmup(), the measurement pattern
 *      (t0 = now(); await ...; save the difference), the percentile() idea,
 *      and the two scenario designs. Everything else is plumbing you can skim.
 * ============================================================================
 */

import { performance } from 'perf_hooks'; // perf_hooks = Node's built-in stopwatch (sub-millisecond accurate)
import * as os from 'os'; // os = lets us read CPU info for the report. (plumbing - skim)
import { MatchingEngine } from '../src/matching-engine/matching_engine';
import { Order, OrderSide, ContractType, OrderStatus } from '../src/matching-engine/types';

// ---------------------------------------------------------------------------
// PLUMBING (skim): a small factory that builds a fresh order object.
// Each order gets a unique id so the engine treats them as different orders.
// ---------------------------------------------------------------------------
let seq = 0;
function makeOrder(overrides: Partial<Order> = {}): Order {
  seq += 1;
  return {
    id: overrides.id ?? `o-${seq}`,
    userId: overrides.userId ?? `u-${seq}`,
    marketId: overrides.marketId ?? 'market-1',
    side: overrides.side ?? OrderSide.BUY,
    contractType: overrides.contractType ?? ContractType.YES,
    price: overrides.price ?? 50,
    quantity: overrides.quantity ?? 10,
    filledQuantity: 0,
    status: OrderStatus.PENDING,
    createdAt: new Date(),
  };
}

// ---------------------------------------------------------------------------
// ⭐ LEARN THIS: how a percentile is actually computed.
// Step 1: the array is already sorted fastest -> slowest (we sort before calling).
// Step 2: find the position that sits at "p percent" through the array.
// Step 3: return the value at that position.
// Example: 100 samples, p99 -> position 99 -> the 99th-fastest value.
// (You must understand the IDEA. The exact Math.ceil index math is not worth
//  memorizing - in a real job a library like "tinybench" does this for you.)
// ---------------------------------------------------------------------------
function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const rank = Math.ceil((p / 100) * sortedAsc.length); // e.g. 99% of 100 = 99
  const index = Math.min(sortedAsc.length - 1, Math.max(0, rank - 1)); // arrays start at 0
  return sortedAsc[index];
}

// ---------------------------------------------------------------------------
// PLUMBING (skim): pretty-prints the results. Pure presentation - converting
// milliseconds to microseconds and formatting numbers. Nothing to learn here.
// ---------------------------------------------------------------------------
function report(name: string, latenciesMs: number[], wallClockMs: number): void {
  const ops = latenciesMs.length;
  const sorted = [...latenciesMs].sort((a, b) => a - b); // sort fastest -> slowest for percentiles
  const toUs = (ms: number) => (ms * 1000).toFixed(2); // 1 ms = 1000 microseconds (µs)
  const throughput = Math.round(ops / (wallClockMs / 1000)); // operations per second

  console.log(`\n${name}`);
  console.log('-'.repeat(name.length));
  console.log(`  operations      : ${ops.toLocaleString()}`);
  console.log(`  wall clock      : ${wallClockMs.toFixed(1)} ms`);
  console.log(`  throughput      : ${throughput.toLocaleString()} ops/sec`); // <- the "how much" number
  console.log(`  latency p50     : ${toUs(percentile(sorted, 50))} µs`); // typical
  console.log(`  latency p95     : ${toUs(percentile(sorted, 95))} µs`); // slower 5%
  console.log(`  latency p99     : ${toUs(percentile(sorted, 99))} µs`); // worst 1% (the one we quote)
  console.log(`  latency max     : ${toUs(sorted[sorted.length - 1])} µs`); // noisy outlier (ignore)
}

// ---------------------------------------------------------------------------
// ⭐ LEARN THIS: Scenario A - "resting inserts".
// Every order is a BUY and there are NO sells to match against, so each order
// just gets ADDED to the book and the book keeps GROWING. This deliberately
// shows the weak spot: the order book re-sorts its whole array on every insert,
// so inserts get slower and slower as the book grows (this is "O(n)" cost).
// This is the WORST CASE for the current design - and finding it is the point.
// ---------------------------------------------------------------------------
async function scenarioResting(count: number): Promise<void> {
  const engine = new MatchingEngine();
  const latencies: number[] = []; // we save EVERY order's time (see Q2)

  const start = performance.now();
  for (let i = 0; i < count; i++) {
    const order = makeOrder({ marketId: 'rest-mkt', side: OrderSide.BUY, price: 1 + (i % 99) });

    // ⭐ THE MEASUREMENT PATTERN (the heart of the whole file):
    const t0 = performance.now(); // start the stopwatch
    await engine.processOrder(order); // do the one operation we care about
    latencies.push(performance.now() - t0); // stop, and store how long it took
  }
  const wall = performance.now() - start; // total time for the whole loop
  report(`Scenario A: resting inserts (book grows to ${count.toLocaleString()})`, latencies, wall);
}

// ---------------------------------------------------------------------------
// ⭐ LEARN THIS: Scenario B - "steady-state matching" (the headline number).
// Each loop: place ONE sell (it rests), then place ONE buy that immediately
// eats it. The book returns to empty every time, so it stays TINY. Because the
// book never grows, each order costs about the same -> stable, repeatable speed.
// This is the clean "orders matched per second" number for your resume.
// ---------------------------------------------------------------------------
async function scenarioMatching(pairs: number): Promise<void> {
  const engine = new MatchingEngine();
  const latencies: number[] = [];

  const start = performance.now();
  for (let i = 0; i < pairs; i++) {
    // 1) a sell rests on an otherwise-empty book
    const sell = makeOrder({ marketId: 'match-mkt', side: OrderSide.SELL, price: 50, quantity: 10 });
    let t0 = performance.now();
    await engine.processOrder(sell);
    latencies.push(performance.now() - t0);

    // 2) a crossing buy consumes it fully -> book is empty again
    const buy = makeOrder({ marketId: 'match-mkt', side: OrderSide.BUY, price: 50, quantity: 10 });
    t0 = performance.now();
    await engine.processOrder(buy);
    latencies.push(performance.now() - t0);
  }
  const wall = performance.now() - start;
  report(`Scenario B: steady-state matching (${(pairs * 2).toLocaleString()} orders)`, latencies, wall);
}

// ---------------------------------------------------------------------------
// ⭐ LEARN THIS: warm-up (see Q1).
// We run the engine 40,000 times and keep NONE of the timings. This forces V8's
// JIT to optimize the hot code BEFORE we start the real measurement, so our
// numbers reflect warmed-up, real-world speed - not cold first-run speed.
// ---------------------------------------------------------------------------
async function warmup(): Promise<void> {
  const engine = new MatchingEngine();
  for (let i = 0; i < 20_000; i++) {
    await engine.processOrder(makeOrder({ marketId: 'warm', side: OrderSide.SELL, price: 50 }));
    await engine.processOrder(makeOrder({ marketId: 'warm', side: OrderSide.BUY, price: 50 }));
  }
}

// ---------------------------------------------------------------------------
// PLUMBING (skim): prints the environment header (needed so the numbers are
// credible - a benchmark with no hardware/Node info is meaningless) and then
// runs warmup -> scenario B -> scenario A in order.
// ---------------------------------------------------------------------------
async function main(): Promise<void> {
  console.log('Matching Engine Micro-Benchmark');
  console.log('================================');
  console.log(`Node    : ${process.version}`);
  console.log(`CPU     : ${os.cpus()[0].model}`);
  console.log(`Cores   : ${os.cpus().length}`);
  console.log(`Date    : ${new Date().toISOString()}`);

  console.log('\nWarming up (timings discarded)...');
  await warmup();

  await scenarioMatching(50_000); // headline steady-state number
  await scenarioResting(10_000); // worst-case growing-book number
}

// Start everything. If anything throws, print it and exit with an error code.
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
