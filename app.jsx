/* global React, ReactDOM */
const { useState, useEffect, useMemo, useRef } = React;
const { parseDate, fmtDate, priceBond, dv01: calcDv01, moneyMarketYield, scenarioTable } = window.Bond;

const DEFAULT_TWEAKS = /*EDITMODE-BEGIN*/{
  "accent": "#6366f1",
  "theme": "light",
  "density": "comfortable",
  "animateNumbers": true,
  "showSchedule": false
}/*EDITMODE-END*/;

const ACCENT_OPTIONS = ["#6366f1", "#5b6573", "#6e6e6e"];

// ---------- formatters ----------
const nfDollar = (v, dp = 2) =>
  v.toLocaleString("en-US", {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });
const nfPct = (v, dp = 4) =>
  v.toLocaleString("en-US", {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  });
const signed = (v, fn) => (v >= 0 ? "+" + fn(v) : "−" + fn(-v));

// ---------- subtle flash on value change ----------
function FlashSpan({ value, animate, className, children }) {
  const ref = useRef(null);
  const prev = useRef(value);
  useEffect(() => {
    if (!animate) return;
    if (prev.current === value) return;
    prev.current = value;
    const el = ref.current;
    if (!el) return;
    el.classList.remove("flash");
    // force reflow to restart animation
    void el.offsetWidth;
    el.classList.add("flash");
  }, [value, animate]);
  return (
    <span ref={ref} className={className}>
      {children}
    </span>
  );
}

// ---------- field ----------
function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

function NumInput({ value, onChange, suffix, prefix, step, min, max }) {
  return (
    <span className="input-wrap">
      {prefix ? <span className="input-affix prefix">{prefix}</span> : null}
      <input
        type="number"
        className="input mono"
        value={value}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "") return onChange("");
          onChange(parseFloat(v));
        }}
      />
      {suffix ? <span className="input-affix suffix">{suffix}</span> : null}
    </span>
  );
}

function DateInput({ value, onChange }) {
  return (
    <span className="input-wrap">
      <input
        type="date"
        className="input mono"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}

// ---------- preset button ----------
function PresetButton({ onClick }) {
  return (
    <button className="preset-btn" onClick={onClick}>
      <span>Load test case</span>
      <span className="preset-detail mono">4.25 / 27-03-15 / 3.60 / $1MM</span>
    </button>
  );
}

// ---------- App ----------
function App() {
  const [t, setTweak] = useTweaks(DEFAULT_TWEAKS);

  const [coupon, setCoupon] = useState(4.25);
  const [maturity, setMaturity] = useState("2027-03-15");
  const [ytm, setYtm] = useState(3.6);
  const [settle, setSettle] = useState("2026-05-12");
  const [face, setFace] = useState(1000000);

  // apply theme + accent at the document level
  useEffect(() => {
    document.documentElement.dataset.theme = t.theme;
    document.documentElement.dataset.density = t.density;
    document.documentElement.style.setProperty("--accent", t.accent);
  }, [t.theme, t.density, t.accent]);

  const result = useMemo(() => {
    if (
      coupon === "" ||
      ytm === "" ||
      face === "" ||
      !maturity ||
      !settle
    ) {
      return { error: "Fill all inputs" };
    }
    const m = parseDate(maturity);
    const s = parseDate(settle);
    if (!(m instanceof Date) || isNaN(m.getTime()))
      return { error: "Invalid maturity" };
    if (!(s instanceof Date) || isNaN(s.getTime()))
      return { error: "Invalid settlement" };
    if (s.getTime() >= m.getTime())
      return { error: "Settlement must be before maturity" };

    const c = coupon / 100;
    const y = ytm / 100;
    const p = priceBond(c, y, s, m);
    if (!p) return { error: "Could not price bond" };
    const dv = calcDv01(c, y, s, m, face);
    const mmy = moneyMarketYield(c, s, m, p);
    const scen = scenarioTable(
      c,
      y,
      s,
      m,
      face,
      [-100, -50, -25, -10, 10, 25, 50, 100]
    );
    return { ...p, dv01: dv, mmy, bey: y, scenarios: scen };
  }, [coupon, maturity, ytm, settle, face]);

  const loadPreset = () => {
    setCoupon(4.25);
    setMaturity("2027-03-15");
    setYtm(3.6);
    setSettle("2026-05-12");
    setFace(1000000);
  };

  const setT1 = () => {
    const today = new Date();
    today.setUTCDate(today.getUTCDate() + 1);
    setSettle(fmtDate(today));
  };

  const animate = !!t.animateNumbers;
  const ok = !result.error;

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"></span>
          <span className="brand-name">DV 01</span>
          <span className="brand-sub">treasury risk · semi-annual · ACT/ACT ICMA</span>
        </div>
        <div className="header-meta mono">
          {ok ? (
            <>
              <span>{result.nCoupons} coupons</span>
              <span className="dot-sep">·</span>
              <span>{nfDollar(result.ttm, 3)}y to maturity</span>
            </>
          ) : null}
        </div>
      </header>

      <main className="grid">
        {/* ---------- INPUTS ---------- */}
        <section className="col col-inputs">
          <h2 className="section-label">Inputs</h2>

          <Field label="Coupon">
            <NumInput
              value={coupon}
              onChange={setCoupon}
              suffix="%"
              step="0.001"
              min="0"
              max="50"
            />
          </Field>

          <Field label="Maturity">
            <DateInput value={maturity} onChange={setMaturity} />
          </Field>

          <Field label="Yield to maturity">
            <NumInput
              value={ytm}
              onChange={setYtm}
              suffix="%"
              step="0.001"
              min="0"
              max="50"
            />
          </Field>

          <Field
            label="Settlement"
            hint={
              <button className="link" onClick={setT1}>
                set T+1
              </button>
            }
          >
            <DateInput value={settle} onChange={setSettle} />
          </Field>

          <Field label="Face value">
            <NumInput
              value={face}
              onChange={setFace}
              prefix="$"
              step="1000"
              min="0"
            />
          </Field>

          <div className="preset-row">
            <PresetButton onClick={loadPreset} />
          </div>
        </section>

        {/* ---------- RESULTS ---------- */}
        <section className="col col-results">
          {!ok ? (
            <div className="error-card">
              <span className="section-label">DV01</span>
              <div className="error-msg">{result.error}</div>
            </div>
          ) : (
            <>
              <div className="hero">
                <span className="hero-label">DV01</span>
                <div className="hero-value mono">
                  <span className="hero-currency">$</span>
                  <FlashSpan value={result.dv01} animate={animate}>
                    {nfDollar(result.dv01, 2)}
                  </FlashSpan>
                </div>
                <span className="hero-sub">
                  per 1bp move · ${nfDollar(face, 0)} face
                </span>
              </div>

              <div className="metrics">
                <Metric
                  label="Clean price"
                  value={`${nfPct(result.clean, 4)}`}
                  unit="% of par"
                  animate={animate}
                />
                <Metric
                  label="Dirty price"
                  value={`$${nfDollar((result.dirty * face) / 100, 2)}`}
                  unit={`${nfPct(result.dirty, 4)}% of par`}
                  animate={animate}
                />
                <Metric
                  label="Accrued interest"
                  value={`$${nfDollar((result.accrued * face) / 100, 2)}`}
                  unit={`${result.accruedDays}/${result.periodDays} days`}
                  animate={animate}
                />
                <Metric
                  label="Modified duration"
                  value={`${nfDollar(result.modDur, 4)}`}
                  unit="years"
                  animate={animate}
                />
                <Metric
                  label="Macaulay duration"
                  value={`${nfDollar(result.macDur, 4)}`}
                  unit="years"
                  animate={animate}
                />
                <Metric
                  label="Time to maturity"
                  value={`${nfDollar(result.ttm, 4)}`}
                  unit="years"
                  animate={animate}
                />
                <Metric
                  label="Bond Equivalent Yield"
                  value={`${nfPct(result.bey * 100, 4)}%`}
                  unit="semi-annual, BEY"
                  animate={animate}
                />
                <Metric
                  label="Money Market Yield"
                  value={result.mmy != null ? `${nfPct(result.mmy * 100, 4)}%` : "—"}
                  unit="ACT/360, simple interest"
                  animate={animate}
                />
              </div>

              <div className="scenarios">
                <div className="scenarios-head">
                  <h2 className="section-label">Parallel shift scenarios</h2>
                  <span className="section-hint mono">P&L on ${nfDollar(face, 0)}</span>
                </div>
                <table className="scen-table">
                  <thead>
                    <tr>
                      <th className="scen-th-shift">Shift</th>
                      <th className="scen-th-price">New price</th>
                      <th className="scen-th-pnl">P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.scenarios.map((s) => (
                      <tr key={s.bp}>
                        <td className={`mono shift ${s.bp >= 0 ? "up" : "dn"}`}>
                          {s.bp > 0 ? "+" : ""}
                          {s.bp} bp
                        </td>
                        <td className="mono price">
                          {nfPct(s.newPrice, 4)}
                        </td>
                        <td
                          className={`mono pnl ${
                            s.pnl >= 0 ? "gain" : "loss"
                          }`}
                        >
                          {signed(s.pnl, (v) => "$" + nfDollar(v, 2))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {t.showSchedule ? (
                <div className="schedule">
                  <div className="scenarios-head">
                    <h2 className="section-label">Cashflow schedule</h2>
                    <span className="section-hint mono">
                      from {fmtDate(parseDate(settle))}
                    </span>
                  </div>
                  <table className="scen-table">
                    <thead>
                      <tr>
                        <th className="scen-th-shift">#</th>
                        <th className="scen-th-price">Date</th>
                        <th className="scen-th-pnl">Cash flow</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.futureDates.map((d, i) => {
                        const isLast = i === result.futureDates.length - 1;
                        const cpn = (coupon / 2) * face / 100;
                        const cf = isLast ? cpn + face : cpn;
                        return (
                          <tr key={i}>
                            <td className="mono shift">{i + 1}</td>
                            <td className="mono price">{fmtDate(d)}</td>
                            <td className="mono pnl">
                              ${nfDollar(cf, 2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </>
          )}
        </section>
      </main>

      <footer className="app-footer mono">
        <span>DV01 = (P(y−1bp) − P(y+1bp)) / 2</span>
        <span className="dot-sep">·</span>
        <span>ACT/ACT ICMA</span>
        <span className="dot-sep">·</span>
        <span>semi-annual</span>
      </footer>

      {/* ---------- TWEAKS ---------- */}
      <TweaksPanel>
        <TweakSection label="Appearance" />
        <TweakRadio
          label="Theme"
          value={t.theme}
          options={[
            { value: "light", label: "Light" },
            { value: "dark",  label: "Dark"  },
          ]}
          onChange={(v) => setTweak("theme", v)}
        />
        <TweakColor
          label="Accent"
          value={t.accent}
          options={ACCENT_OPTIONS}
          onChange={(v) => setTweak("accent", v)}
        />
        <TweakRadio
          label="Density"
          value={t.density}
          options={[
            { value: "comfortable", label: "Roomy"   },
            { value: "compact",     label: "Compact" },
          ]}
          onChange={(v) => setTweak("density", v)}
        />
        <TweakSection label="Behavior" />
        <TweakToggle
          label="Animate value changes"
          value={t.animateNumbers}
          onChange={(v) => setTweak("animateNumbers", v)}
        />
        <TweakToggle
          label="Show cashflow schedule"
          value={t.showSchedule}
          onChange={(v) => setTweak("showSchedule", v)}
        />
      </TweaksPanel>
    </div>
  );
}

function Metric({ label, value, unit, animate }) {
  return (
    <div className="metric">
      <span className="metric-label">{label}</span>
      <FlashSpan value={value} animate={animate} className="metric-value mono">
        {value}
      </FlashSpan>
      {unit ? <span className="metric-unit mono">{unit}</span> : null}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
