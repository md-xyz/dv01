// Bond math: ACT/ACT ICMA day count, semi-annual coupons.
// All percentages passed in as decimals (4.25% -> 0.0425).

(function () {
  function parseDate(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  function fmtDate(date) {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  function addMonths(date, months) {
    const d = new Date(date.getTime());
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    const lastDay = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)
    ).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
    return d;
  }
  function daysBetween(a, b) {
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  // Build coupon schedule by stepping back from maturity in 6-month
  // increments, anchored to the maturity day-of-month.
  function couponSchedule(settle, maturity, freq) {
    const stepMonths = 12 / freq;
    const futureDates = [maturity];
    let d = addMonths(maturity, -stepMonths);
    while (d.getTime() > settle.getTime()) {
      futureDates.unshift(d);
      d = addMonths(d, -stepMonths);
    }
    return { prev: d, futureDates };
  }

  function priceBond(coupon, ytm, settle, maturity, freq) {
    freq = freq || 2;
    const { prev, futureDates } = couponSchedule(settle, maturity, freq);
    if (futureDates.length === 0) {
      return null;
    }
    const periodDays = daysBetween(prev, futureDates[0]);
    const accruedDays = daysBetween(prev, settle);
    const c = (coupon * 100) / freq; // coupon per period per 100 face
    const y = ytm / freq;
    const fracRemain = (periodDays - accruedDays) / periodDays;

    let dirty = 0;
    let weighted = 0;
    for (let i = 0; i < futureDates.length; i++) {
      const t = fracRemain + i;
      const cf = i === futureDates.length - 1 ? c + 100 : c;
      const pv = cf / Math.pow(1 + y, t);
      dirty += pv;
      weighted += t * pv;
    }
    const accrued = (c * accruedDays) / periodDays;
    const clean = dirty - accrued;
    const macDurPeriods = weighted / dirty;
    const modDurPeriods = macDurPeriods / (1 + y);

    return {
      dirty,           // % of par
      clean,           // % of par
      accrued,         // % of par
      macDur: macDurPeriods / freq, // years
      modDur: modDurPeriods / freq, // years
      ttm: daysBetween(settle, maturity) / 365,
      nCoupons: futureDates.length,
      futureDates,
      prev,
      periodDays,
      accruedDays,
    };
  }

  function dv01(coupon, ytm, settle, maturity, face, freq) {
    const bp = 0.0001;
    const up = priceBond(coupon, ytm + bp, settle, maturity, freq);
    const dn = priceBond(coupon, ytm - bp, settle, maturity, freq);
    if (!up || !dn) return null;
    const perHundred = (dn.dirty - up.dirty) / 2;
    return (perHundred * face) / 100;
  }

  // Money Market Yield: simple-interest, ACT/360 yield-to-maturity using
  // undiscounted cash flows. Useful for comparing short-dated Treasuries
  // to bills, MMFs, and CDs.
  //
  //   total_received = sum of all remaining coupons + face
  //   MMY = (total_received / dirty_price − 1) × (360 / days_to_maturity)
  function moneyMarketYield(coupon, settle, maturity, priced, freq) {
    freq = freq || 2;
    if (!priced) return null;
    const days = daysBetween(settle, maturity);
    if (days <= 0) return null;
    const c = (coupon * 100) / freq; // coupon per period per 100 face
    const totalReceived = priced.nCoupons * c + 100;
    return (totalReceived / priced.dirty - 1) * (360 / days);
  }

  function scenarioTable(coupon, ytm, settle, maturity, face, shiftsBp, freq) {
    const base = priceBond(coupon, ytm, settle, maturity, freq);
    if (!base) return [];
    return shiftsBp.map((bp) => {
      const shifted = priceBond(
        coupon,
        ytm + bp / 10000,
        settle,
        maturity,
        freq
      );
      const dPriceHundred = shifted.dirty - base.dirty;
      return {
        bp,
        priceChange: dPriceHundred, // % of par
        pnl: (dPriceHundred * face) / 100, // dollars
        newPrice: shifted.dirty,
      };
    });
  }

  window.Bond = {
    parseDate,
    fmtDate,
    addMonths,
    daysBetween,
    priceBond,
    dv01,
    moneyMarketYield,
    scenarioTable,
  };
})();
