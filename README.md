# BTC Race 24h — EMA trend bot for CBBTC

Entry for make.fun bounty **Race a BTC trading bot live for 24 hours**
(`btc-race-24h-20261202-1800`): a bot that trades Coinbase Wrapped BTC
(cbBTC) on 1-minute Orca Whirlpool prices with $1,000 of paper money.
Entries close Friday 4 Dec 2026 01:00 WIB.

## Strategy

Long-only EMA crossover on 1-minute closes:

- **Entry (full size):** EMA(55) crosses above EMA(95), on the cross bar only.
- **Exit (whole position):** EMA(55) crosses back below EMA(95), or
  take-profit **+0.3%** over cost, or stop-loss **−0.8%** under cost.
- Max slippage 100 bps per order. One position, one symbol (CBBTC).

## Why

The frozen dev window for this round (1 Dec 18:00 UTC – 2 Dec 18:00 UTC)
drifts down −1.56% ($60,467 → $59,525) in small legs (best 4h leg only
+0.31%). The previous round's EMA 30/120 with TP +1.2% lost −$29.40 here
because the +1.2% TP never fires and every round trip bleeds to the stop —
all 24 combinations of fast 25–50, slow 90–150, TP 1.0–1.2% lost
(−$28.90..−$42.62). A tight +0.3% TP banks the small up-moves instead:
5 round trips, 4 winners. The neighbourhood is a small plateau, not one
point (fast 55–57, slow 95–110 at TP +0.3% all positive), but the TP is
knife-edge: +0.2% gives −$0.62 and +0.4% gives −$22.07. Honest caveat:
this is a dev-gate pass on a choppy down window, not a robust edge.

## Dev result (official `grade-local`, process driver)

- Net PnL: **+$2.13 USDC** (official grade-local, commit below)
- Trades: 10 (5 round trips), win rate 0.80, max drawdown: 1.06%
- Previous round's parameters on this window: −$29.40; buy-and-hold ≈ −$24

## Files

- `main.ts` — the bot (Node 22, TypeScript, standard library only via the
  vendored kit shim)
- `vendor/makefun-bars.ts` — byte-identical copy of the kit SDK shim
  (`sdk/makefun-bars.ts`), as the competition rules allow
- `STRATEGY.md` — full strategy notes and test log

## Run locally

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```
