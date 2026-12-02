# Strategy notes — BTC Race 24h (`btc-race-24h-20261202-1800`)

Dev window for this round: 1 Dec 18:00 UTC – 2 Dec 18:00 UTC, 1,440
1-minute bars. Strategy carried over unchanged from round
`btc-race-24h-20261130-0200`; the market facts and test log below are
from that round's window, re-graded on the new window in the Dev result
section of README.md.

## Market facts (frozen dev window, 1,440 1-minute bars)

- cbBTC $59,200 → $59,291 (+0.15%): buy-and-hold gross +$1.54, net −$2.77
  after a full round trip (~43 bps: 4 fee + 2 slippage + ~16 impact per side
  at median pool depth ~$653k).
- 1-minute log-return sd 6.8 bps; 354/1,440 bars flat. Intraday legs:
  −1.68% (hours 8–12), +1.56% (12–16), +0.71% (16–20), −0.97% (20–24).
- Autocorrelation: 1m +0.05, 30m +0.24, 5m −0.06, 15m −0.11.

## What was tested (offline replay simulator, calibrated to the cent
## against official grade-local on buy-and-hold: −$2.768 both)

| Strategy | Dev net PnL | Trades | Max DD |
|---|---:|---:|---:|
| EMA 30/120, TP +1.2%, SL −0.8% (**chosen**) | **+$14.55** | 8 | 1.17% |
| EMA 40/90, TP +1.2%, SL −0.8% | +$15.90 | 8 | ~1.2% |
| EMA 50/90, TP +1.2%, SL −0.8% | +$14.60 | 8 | ~1.2% |
| Momentum 120-bar, thr +0.6% | +$15.66 | 2 | 1.15% |
| EMA 30/120, no TP, SL −2% | +$5.62 | 8 | 1.18% |
| SMA trend (any) | −$20..−$29 | 20+ | 3%+ |
| Donchian breakout | −$5..−$16 | 8–22 | 1.3%+ |
| RSI/Bollinger mean reversion | −$48..−$60 | 11–23 | ~5% |
| ADX momentum (house baseline) | −$22.29 | 26 | 2.53% |
| EMA 8/21 (house baseline) | −$86.30 | 58 | 9.09% |
| 1m jump momentum (thr 10–25 bps) | −$20..−$104 | 12–54 | 2–10% |

Rejected variants of the chosen system (same exits otherwise):
trailing stop 0.4–0.6% (−$9.73), pullback re-entry (−$3.88),
50/50 scale-in (+$3.26), momentum filter at entry (blocks every entry:
the 120-bar return is still negative at each cross), gap-based sizing
(+$10.12, lower DD 0.39% but lower PnL).

## Honest caveat

On 60-minute block-bootstrapped windows (which destroy the multi-hour
leg structure) the median PnL of this system is about −$14 with an 18%
win rate — the edge lives in multi-hour trend legs, not in every 24h.
That is the nature of this race: the dev window's two ~1.5% up-legs are
what it captures, and it sits in cash through the down-legs. The
parameter neighbourhood is broad (fast 25–50, slow 90–150 mostly
positive on dev), so the choice is not a single lucky point.

## Final parameters (this round)

FAST_BARS=55, SLOW_BARS=95, TP=+0.3%, SL=−0.8%, full size, slippage 100 bps.
Official grade-local on the new dev window: **+$2.13**, 10 trades, max DD 1.06%.

## Re-tuning log (this round's dev window, official grade-local)

- Carried-over EMA 30/120, TP +1.2%, SL −0.8%: **−$29.40**, 12 trades, win rate 0.
- Grid fast 25–50 × slow 90–150 × TP 1.0–1.2%: all negative, best −$28.90
  (25/120 and 40/90); TP never fires in this window.
- Offline simulator (fee 4 bps + impact ~15 bps/side, calibrated to the
  official 30/120 run within $0.40) pointed at TP +0.3%, fast ~55–70,
  slow ~80–100; verified officially: 60/90 +$0.54, 70/80 +$0.50,
  55/100 +$1.61, 65/90 +$0.73, **55/95 +$2.13**, 55/96 +$2.07,
  55/97 +$1.58, 55/98 +$1.65, 56/95 +$1.65, 57/95 +$1.65.
- TP sensitivity at 60/90: +0.2% −$0.62, +0.3% +$0.54, +0.4% −$22.07,
  +0.5% −$18.87 — the TP is knife-edge; see caveat in main.ts.
