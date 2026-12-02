# highwater-breaker

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/Idnafaa/highwater-breaker/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/Idnafaa/highwater-breaker/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

Highwater Breaker is a long-only cbBTC paper-trading bot for the make.fun 24-hour BTC race. It buys only on a fresh 110-bar highest-close breakout confirmed by a non-negative 240-bar return, and exits on the first of an 80-bar channel break, a trailing stop that tightens from 150 to 80 bps after a 200 bps profit lock, a 180 bps hard stop, or 480 bars without a new high. On the dev window it graded +27.36 USDC net with 6 trades and 1.19% max drawdown.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=01tnmm85&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
