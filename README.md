# BTC Race 24h — EMA trend bot for CBBTC

Entry for make.fun bounty **Race a BTC trading bot live for 24 hours**
(`btc-race-24h-20261202-1800`): a bot that trades Coinbase Wrapped BTC
(cbBTC) on 1-minute Orca Whirlpool prices with $1,000 of paper money.
Entries close Friday 4 Dec 2026 01:00 WIB.

## Strategy

Long-only EMA crossover on 1-minute closes:

- **Entry (full size):** EMA(30) crosses above EMA(120), on the cross bar only.
- **Exit (whole position):** EMA(30) crosses back below EMA(120), or
  take-profit **+1.2%** over cost, or stop-loss **−0.8%** under cost.
- Max slippage 100 bps per order. One position, one symbol (CBBTC).

## Why

The frozen dev window is flat overall (buy-and-hold nets −$2.77 after
costs) but moves in multi-hour legs of ~1.5%. A full-size round trip costs
~43 bps (4 bps fee + 2 bps slippage + ~16 bps impact per side at the dev
pool depth of ~$650k), so only moves well above that pay. Fast systems all
lose on dev — EMA 8/21 −$86, RSI/Bollinger −$48, ADX momentum −$22,
1-minute jump momentum −$20 or worse. This slow cross trades only 4 round
trips on dev and the whole parameter neighbourhood (fast 25–50, slow 90–150,
TP 1.0–1.2%) is positive there.

## Dev result (official `grade-local`, process driver)

- Net PnL: **+$14.55 USDC** (official grade-local log kept in the build notes)
- Trades: 8 (4 round trips), max drawdown: 1.17%
- Buy-and-hold on the same window: −$2.77; best house baseline (momentum): −$3.26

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
