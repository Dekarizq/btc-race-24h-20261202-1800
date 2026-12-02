// BTC Race 24h — long-only trend bot for CBBTC (Orca Whirlpool, 1-minute bars).
//
// Strategy (chosen by offline grid search on the frozen dev window, then
// verified with the kit's official grade-local):
//   - EMA(30) / EMA(120) crossover on closes, long only, one position.
//   - Entry, full size: EMA(30) crosses above EMA(120), on the cross bar only
//     (never re-enter while the gap stays positive — that churned in testing).
//   - Exit, whole position: EMA(30) crosses back below EMA(120) (the signal
//     is held while the gap stays negative, so a rejected sell is retried),
//     or take-profit +1.2% over cost, or stop-loss -0.8% under cost.
//   - max_slippage_bps 100, as in the kit baselines.
//
// Why this shape: the dev window is flat overall (buy-and-hold nets -$2.77
// after costs) but moves in multi-hour legs of ~1.5%. A full-size round trip
// costs ~43 bps (4 bps fee + 2 bps slippage + ~16 bps impact per side at the
// dev pool depth of ~$650k), so only moves well above that pay. Fast systems
// (EMA 8/21: -$86 dev; RSI/Bollinger mean reversion: -$48 dev; 1-minute jump
// momentum: -$20..-$104 dev) all lose to whipsaw and fees. The slow EMA
// cross trades only 4 round trips on dev, nets +$14.55 with max drawdown
// 1.17%, and the whole neighbourhood (fast 25-50, slow 90-150, TP 1.0-1.2%)
// is positive on dev — the result is not one lucky parameter point.
// No trailing stop, no re-entry on pullbacks, no scale-in: each of those
// tested worse on dev (trailing stop -$9.73, pullback re-entry -$3.88,
// 50/50 scale-in +$3.26 with the same exits).
//
// Determinism: EMAs run in float64 on + - * / alone, seeded as the mean of
// their first span of closes (as in the kit's ema-cross baseline). No clock,
// no environment, no randomness, no network, no files outside the repo.

import { BPS, runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const FAST_BARS = 30;
const SLOW_BARS = 120;
/** Take profit +1.2%: position worth at least 1012/1000 of its cost. */
const TP = [1012n, 1000n] as const;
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
