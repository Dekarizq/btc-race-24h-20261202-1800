// BTC Race 24h — long-only trend bot for CBBTC (Orca Whirlpool, 1-minute bars).
// Round btc-race-24h-20261202-1800, dev window 1 Dec 18:00 UTC – 2 Dec 18:00 UTC.
//
// Strategy (re-tuned on THIS round's dev window; the old round's EMA 30/120,
// TP +1.2% lost -$29.40 here — see STRATEGY.md):
//   - EMA(55) / EMA(95) crossover on closes, long only, one position.
//   - Entry, full size: EMA(55) crosses above EMA(95), on the cross bar only
//     (never re-enter while the gap stays positive).
//   - Exit, whole position: EMA(55) crosses back below EMA(95), or
//     take-profit +0.3% over cost, or stop-loss -0.8% under cost.
//   - max_slippage_bps 100, as in the kit baselines.
//
// Why this shape: this window drifts down -1.56% overall ($60,467 → $59,525)
// in small legs (best 4h leg only +0.31%), so the old round's +1.2% TP never
// fires and every round trip bleeds to the stop. A tight +0.3% TP banks the
// small up-moves: 5 round trips, 4 of them winners, net +$2.13, max DD 1.06%.
// The neighbourhood is a small plateau, not one point: fast 55-57, slow
// 95-110 at TP +0.3% are all positive (+$0.61..+$2.13); TP +0.2% (-$0.62)
// and +0.4% (-$22.07) both fail, so the TP is knife-edge — honest caveat:
// this is a dev-gate pass on a choppy down window, not a robust edge.
// A full-size round trip costs ~38 bps (4 fee + ~15 impact per side at the
// dev pool depth of ~$870k), so only moves above that pay.
//
// Determinism: EMAs run in float64 on + - * / alone, seeded as the mean of
// their first span of closes (as in the kit's ema-cross baseline). No clock,
// no environment, no randomness, no network, no files outside the repo.

import { BPS, runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const FAST_BARS = 55;
const SLOW_BARS = 95;
/** Take profit +0.3%: position worth at least 1003/1000 of its cost. */
const TP = [1003n, 1000n] as const;
/** Stop loss -0.8%: position worth at most 992/1000 of its cost. */
const SL = [992n, 1000n] as const;
const MAX_SLIPPAGE_BPS = 100;

/** One EMA: the closes it has seen until it starts, then its value. */
interface Ema {
  span: number;
  warm: number[];
  value: number | null;
}

interface Series {
  fast: Ema;
  slow: Ema;
  /** fast - slow after the symbol's bar before this one, once both are set. */
  gap: number | null;
  /** The same after this bar. */
  now: number | null;
}

const series = new Map<string, Series>();

function step(e: Ema, close: number): void {
  if (e.value !== null) {
    e.value += (2 / (e.span + 1)) * (close - e.value);
    return;
  }
  e.warm.push(close);
  if (e.warm.length === e.span) e.value = e.warm.reduce((a, x) => a + x, 0) / e.span;
}

function push(bar: Bar): Series {
  let s = series.get(bar.symbol);
  if (s === undefined) {
    s = { fast: { span: FAST_BARS, warm: [], value: null }, slow: { span: SLOW_BARS, warm: [], value: null }, gap: null, now: null };
    series.set(bar.symbol, s);
  }
  const c = Number(bar.c);
  step(s.fast, c);
  step(s.slow, c);
  s.gap = s.now;
  s.now = s.fast.value !== null && s.slow.value !== null ? s.fast.value - s.slow.value : null;
  return s;
}

/** Whether a held position exits on this close: trend turned down, or TP/SL. */
function exits(state: BarsState, symbol: string, held: { qty: bigint; cost: bigint }, down: boolean): boolean {
  if (down) return true;
  const value = state.value(symbol, held.qty);
  return value * TP[1] >= held.cost * TP[0] || value * SL[1] <= held.cost * SL[0];
}

await runBars({
  onBatch(state, batch) {
    const crossUp = new Set<string>();
    const down = new Set<string>();
    for (const bar of batch.bars) {
      const s = push(bar);
      if (s.gap === null || s.now === null || bar.v === '0') continue;
      if (s.now > 0 && s.gap <= 0) crossUp.add(bar.symbol);
      if (s.now < 0) down.add(bar.symbol);
    }
    if (state.warmingUp) return [];
    const { caps, fees } = state.hello;
    const sells: SellInput[] = [];
    const entries: string[] = [];
    for (const { symbol } of state.hello.symbols) {
      const held = state.positions.get(symbol);
      if (held !== undefined) {
        if (exits(state, symbol, held, down.has(symbol))) sells.push({ side: 'sell', symbol, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      } else if (crossUp.has(symbol)) {
        entries.push(symbol);
      }
    }

    const orders: (SellInput | BuyInput)[] = sells.slice(0, caps.max_orders_per_bar);
    const slots = Math.min(state.hello.symbols.length, caps.max_open_positions);
    const stake = state.equity / BigInt(slots);
    const byWeight = (BigInt(caps.max_weight_bps) * state.equity) / BPS;
    let room = slots - state.positions.size;
    let cash = state.cash;
    for (const symbol of entries) {
      if (room <= 0 || orders.length >= caps.max_orders_per_bar) break;
      let slice = stake < byWeight ? stake : byWeight;
      if (cash < slice) slice = cash;
      if (slice === 0n || slice < BigInt(fees.min_notional_quote_units)) break;
      orders.push({ side: 'buy', symbol, notional_quote_units: slice, max_slippage_bps: MAX_SLIPPAGE_BPS });
      cash -= slice;
      room--;
    }
    return orders;
  },
});
