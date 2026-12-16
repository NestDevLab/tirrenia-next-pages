import { gestioneFeeMax, gestioneMonth } from './gestione-config.js';

const root = document.querySelector('[data-gestione]');

if (root) {
  const config = JSON.parse(root.dataset.gestioneConfig);
  const labels = JSON.parse(root.dataset.gestioneLabels);
  const locale = document.documentElement.lang || 'it';
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
  const percent = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const eur = (value) => currency.format(Math.round(value));
  const pct = (value) => `${percent.format(value)}%`;
  const out = (name) => root.querySelector(`[data-gestione-out="${name}"]`);

  const read = () => {
    const value = (name) => Number(root.querySelector(`[data-gestione-input="${name}"]`).value);
    const term = Number(root.querySelector('[data-gestione-input="term"]:checked').value);
    return {
      fee: value('fee'),
      deposit: value('deposit'),
      term,
      dailyTurnover: value('dailyTurnover'),
      openDays: value('openDays'),
      goodsPercent: value('goodsPercent'),
      staff: value('staff'),
      otherCosts: value('otherCosts'),
    };
  };

  const feeInput = root.querySelector('[data-gestione-input="fee"]');

  const render = () => {
    const deposit = Number(root.querySelector('[data-gestione-input="deposit"]').value);
    const term = Number(root.querySelector('[data-gestione-input="term"]:checked').value);
    const feeMax = gestioneFeeMax(config, deposit, term);
    feeInput.max = String(feeMax);
    if (Number(feeInput.value) > feeMax) feeInput.value = String(feeMax);
    const input = read();
    for (const field of root.querySelectorAll('.gestione-field__value')) {
      const raw = input[field.dataset.gestioneOut];
      field.textContent = field.dataset.unit === 'eur' ? eur(raw) : field.dataset.unit === 'percent' ? pct(raw) : String(raw);
    }
    const month = gestioneMonth(config, input);
    const [t1, t2] = config.bands.thresholds;
    out('rate').textContent = pct(month.rate);
    out('bands').textContent = month.rate === 0 ? labels.noShare : labels.bands
      .replace(/\{t1\}/g, eur(t1))
      .replace(/\{t2\}/g, eur(t2))
      .replace('{r1}', pct(month.bandRates[0]))
      .replace('{r2}', pct(month.bandRates[1]))
      .replace('{r3}', pct(month.bandRates[2]));
    out('turnover').textContent = eur(month.turnover);
    out('costs').textContent = eur(month.costs);
    out('net').textContent = eur(month.net);
    out('net').dataset.negative = String(month.net < 0);
    out('lineFee').textContent = eur(input.fee);
    out('lineRoyalty').textContent = eur(month.royalty);
    out('lineGoods').textContent = eur(month.goods);
    out('lineStaff').textContent = eur(input.staff);
    out('lineOther').textContent = eur(input.otherCosts);
    out('breakEven').textContent =
      month.breakEven === null
        ? labels.unreachable
        : `${eur(month.breakEven)} (${eur(Math.ceil(month.breakEven / input.openDays))} ${labels.perDay})`;
    out('alert').textContent =
      month.net >= 0
        ? ''
        : month.breakEven === null
          ? labels.unreachable
          : labels.belowBreakEven.replace('{perDay}', eur(Math.ceil(month.breakEven / input.openDays)));
  };

  root.querySelector('[data-gestione-form]').addEventListener('input', render);
  render();
}
