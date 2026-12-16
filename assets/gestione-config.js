// Public calculator terms: operator inputs and the published fee, deposit, term and share rules.
export const gestioneConfig = {
  // Monthly fixed fee. It trades against the share: the operator can lower one only by raising
  // the other, neutrally at `share.referenceTurnover`, so neither side gains at that turnover.
  fee: { min: 1000, max: 2500, step: 100, default: 1800 },
  // Deposit chosen by the operator.
  deposit: { min: 3000, max: 15000, step: 1000, default: 3000 },
  // Commitment in months.
  term: { options: [12, 24, 36], default: 12 },
  // Share of monthly turnover (excluding VAT), in percentage points.
  share: {
    base: 16,
    floor: 8,
    referenceTurnover: 20000,
    discountPer1000Deposit: 0.1,
    discountPer12Months: 0.4,
  },
  // Marginal turnover bands: above each threshold the share drops by `step` points.
  bands: { thresholds: [15000, 30000], step: -2 },
  // Operator inputs and indicative starting values, all editable on the page.
  dailyTurnover: { min: 150, max: 2000, step: 10, default: 800 },
  openDays: { min: 12, max: 30, step: 1, default: 25 },
  goodsPercent: { min: 20, max: 45, step: 1, default: 32 },
  staff: { min: 0, max: 12000, step: 250, default: 4000 },
  otherCosts: { min: 300, max: 2500, step: 50, default: 900 },
};

function shareBeforeFee(config, deposit, term) {
  const s = config.share;
  return (
    s.base -
    ((deposit - config.deposit.min) / 1000) * s.discountPer1000Deposit -
    ((term - config.term.options[0]) / 12) * s.discountPer12Months
  );
}

export function gestioneShare(config, fee, deposit, term) {
  const s = config.share;
  const rate = shareBeforeFee(config, deposit, term) - ((fee - config.fee.min) / s.referenceTurnover) * 100;
  return Math.max(s.floor, Math.round(rate * 100) / 100);
}

// Highest fee that keeps the trade neutral: every band the reference turnover reaches must stay
// above the floor, otherwise a higher fee would no longer lower the royalty by the same amount.
export function gestioneFeeMax(config, deposit, term) {
  const s = config.share;
  const bandsReached = config.bands.thresholds.filter((t) => t < s.referenceTurnover).length;
  const minRate = s.floor - config.bands.step * bandsReached;
  const room = ((shareBeforeFee(config, deposit, term) - minRate) * s.referenceTurnover) / 100;
  const steps = Math.floor(Math.round(room * 100) / 100 / config.fee.step);
  return Math.max(config.fee.min, Math.min(config.fee.max, config.fee.min + steps * config.fee.step));
}

export function gestioneBandRates(config, rate) {
  return [rate, ...config.bands.thresholds.map((_, index) => Math.max(config.share.floor, rate + config.bands.step * (index + 1)))];
}

export function gestioneRoyalty(config, turnover, rate) {
  const rates = gestioneBandRates(config, rate);
  const edges = [0, ...config.bands.thresholds, Infinity];
  let total = 0;
  for (let i = 0; i < rates.length; i += 1) {
    const portion = Math.max(0, Math.min(turnover, edges[i + 1]) - edges[i]);
    total += (portion * rates[i]) / 100;
  }
  return total;
}

export function gestioneMonth(config, input) {
  const turnover = input.dailyTurnover * input.openDays;
  const rate = gestioneShare(config, input.fee, input.deposit, input.term);
  const royalty = gestioneRoyalty(config, turnover, rate);
  const goods = (turnover * input.goodsPercent) / 100;
  const costs = input.fee + royalty + goods + input.staff + input.otherCosts;
  const result = (x) => x - (input.fee + gestioneRoyalty(config, x, rate) + (x * input.goodsPercent) / 100 + input.staff + input.otherCosts);
  let breakEven = null;
  if (result(1e6) >= 0) {
    let lo = 0;
    let hi = 1e6;
    while (hi - lo > 1) {
      const mid = (lo + hi) / 2;
      if (result(mid) >= 0) hi = mid;
      else lo = mid;
    }
    breakEven = Math.ceil(hi);
  }
  return {
    turnover,
    rate,
    bandRates: gestioneBandRates(config, rate),
    royalty,
    goods,
    costs,
    net: turnover - costs,
    breakEven,
  };
}
