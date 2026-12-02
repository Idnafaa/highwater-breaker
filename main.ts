// Highwater Breaker: a cbBTC Donchian-breakout bot for the 24-hour race.
//
// Design (written fresh for this race; it shares no logic with our earlier
// EMA trend rider or the EMA-gap scalp bot):
//
//   Entry is a price-structure event, not an average cross. The bot keeps
//   the rolling highest close of the last 110 bars and the return over the
//   last 240 bars. It buys with all available cash only when the close
//   prints a fresh 110-bar high AND the 240-bar return is not negative:
//   a breakout into strength, confirmed by the longer tape not falling.
//   A 45-bar cooldown after every exit stops a broken breakout level from
//   being re-bought bar after bar while it churns.
//
//   Exit is layered, first trigger wins:
//     1. Channel exit: the close falls under the lowest close of the prior
//        80 bars (after a 10-bar grace period) — the breakout has failed
//        structurally, not just wobbled.
//     2. A trailing stop 150 bps under the best close since entry that
//        tightens to 80 bps once the position is 200 bps in profit, so a
//        mature winner keeps less of its gain exposed (profit lock).
//     3. A hard stop 180 bps under the average entry price.
//     4. A stale-position exit: 480 bars without a new high since entry.
//
//   Why this shape for a 24h live tape: previous race finals paid only
//   modest winners and punished busy bots, because a full round trip
//   costs roughly 26 bps in fees, slippage and pool impact. A breakout
//   bot trades only a handful of times,
//   never averages down, never shorts, and its channel exit reacts to
//   price structure rather than to a lagging average, so a slow reversal
//   leaves earlier than an EMA cross would. On the dev window the pure
//   trailing-stop variant scored higher but made only 2 trades and lost
//   on the second half taken alone; the channel-exit version scored a
//   little less yet stayed positive on both halves and the middle slice,
//   so it is the robust choice, not the dev-window maximum.
//
// All arithmetic on prices is exact bigint math; state derives only from
// the bars and the account the harness sends — no clock, no randomness.

import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';

const ENTRY_LOOKBACK = 110; // bars in the breakout (highest-close) channel
const EXIT_LOOKBACK = 80; // bars in the exit (lowest-close) channel
const RETURN_LOOKBACK = 240; // long-tape return check for entries
const EXIT_GRACE_BARS = 10; // bars before the channel exit may fire
const TRAIL_BPS = 150n; // trailing stop under the best close since entry
const TRAIL_TIGHT_BPS = 80n; // ... tightened after the profit lock engages
const LOCK_BPS = 200n; // profit level that engages the tighter trail
const HARD_STOP_BPS = 180n; // exit this far under the average entry price
const STALE_BARS = 480; // exit after this long without a new high
const COOLDOWN_BARS = 45; // bars to sit out after an exit
const SLIPPAGE_CAP_BPS = 150;

const BPS = 10_000n;

const closes: bigint[] = [];
let peakClose: bigint | null = null;
let barsInPosition = 0;
let barsSinceHigh = 0;
let barsSinceExit = Number.POSITIVE_INFINITY;

function channelHigh(): bigint | null {
  if (closes.length <= ENTRY_LOOKBACK) return null;
  let hi: bigint | null = null;
  for (let i = closes.length - 1 - ENTRY_LOOKBACK; i < closes.length - 1; i++) {
    const c = closes[i]!;
    if (hi === null || c > hi) hi = c;
  }
  return hi;
}

function channelLow(): bigint | null {
  if (closes.length <= EXIT_LOOKBACK) return null;
  let lo: bigint | null = null;
  for (let i = closes.length - 1 - EXIT_LOOKBACK; i < closes.length - 1; i++) {
    const c = closes[i]!;
    if (lo === null || c < lo) lo = c;
  }
  return lo;
}

function longReturnOk(close: bigint): boolean {
  if (closes.length <= RETURN_LOOKBACK) return true;
  const past = closes[closes.length - 1 - RETURN_LOOKBACK]!;
  return past > 0n && close >= past;
}

await runBars({
  onBatch(state) {
    if (state.warmingUp) return [];
    const closeRaw = state.close(SYMBOL);
    if (closeRaw === null) return [];
    const close = BigInt(closeRaw);

    closes.push(close);
    barsSinceExit += 1;

    const held = state.positions.get(SYMBOL);
    const orders: OrderInput[] = [];

    if (held && held.qty > 0n) {
      barsInPosition += 1;
      if (peakClose === null || close > peakClose) {
        peakClose = close;
        barsSinceHigh = 0;
      } else {
        barsSinceHigh += 1;
      }
      // Average entry price from the hello's scales, never assumed.
      const sym = state.hello.symbols.find((s) => s.symbol === SYMBOL);
      const up = 10n ** BigInt((sym?.qty_scale ?? 8) + (sym?.price_scale ?? 5));
      const down = held.qty * 10n ** BigInt(state.hello.capital.quote_scale);
      const avgEntry = (held.cost * up) / down;

      const gainBps = avgEntry > 0n ? ((close - avgEntry) * BPS) / avgEntry : 0n;
      const trail = gainBps >= LOCK_BPS ? TRAIL_TIGHT_BPS : TRAIL_BPS;
      const low = channelLow();

      const channelExit =
        barsInPosition > EXIT_GRACE_BARS && low !== null && close < low;
      const trailExit = peakClose !== null && close * BPS < peakClose * (BPS - trail);
      const hardExit = avgEntry > 0n && close * BPS < avgEntry * (BPS - HARD_STOP_BPS);
      const staleExit = barsSinceHigh >= STALE_BARS;

      if (channelExit || trailExit || hardExit || staleExit) {
        orders.push({
          side: 'sell',
          symbol: SYMBOL,
          qty: held.qty,
          max_slippage_bps: SLIPPAGE_CAP_BPS,
        });
        peakClose = null;
        barsInPosition = 0;
        barsSinceHigh = 0;
        barsSinceExit = 0;
      }
    } else {
      peakClose = null;
      barsInPosition = 0;
      barsSinceHigh = 0;
      const hi = channelHigh();
      if (
        hi !== null &&
        close > hi &&
        longReturnOk(close) &&
        barsSinceExit > COOLDOWN_BARS &&
        state.cash > 0n
      ) {
        orders.push({
          side: 'buy',
          symbol: SYMBOL,
          notional_quote_units: state.cash,
          max_slippage_bps: SLIPPAGE_CAP_BPS,
        });
      }
    }
    return orders;
  },
});
