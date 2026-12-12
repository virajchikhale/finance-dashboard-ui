import React, { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useMoney } from '../../privacy';
import { useChartColors } from '../../theme';
import { netWorthTimeline } from '../../utils/insights';
import ChartTip from '../ChartTip';
import Icon from '../Icon';
import { Stat, Card, RankedBars, AccountRow, MonthlyChart } from './shared';

const SERIES = ['With investments', 'Without investments'];

// One bar: what each part of income went to, in the filtered period
const IncomeSplit = ({ totals, spendTop }) => {
  const { inr } = useMoney();
  const c = useChartColors();
  if (totals.income <= 0) return null;
  const parts = [
    ...spendTop.map((s, i) => ({ name: /^\d+ more categories$/.test(s.name) ? 'Other spending' : s.name, value: s.value, color: c.series2, opacity: 1 - i * 0.2 })),
    { name: 'Invested', value: totals.invested, color: c.series3 },
    { name: 'Left over', value: Math.max(0, totals.leftOver), color: c.series1 },
  ].filter(p => p.value > 0);
  const whole = Math.max(totals.income, totals.spending + totals.invested); // more than income when you overspent
  return (
    <Card title="Where income went" sub={`${inr(totals.income)} income`}>
      <div className="split-bar" role="img" aria-label={parts.map(p => `${p.name} ${Math.round((p.value / totals.income) * 100)}%`).join(', ')}>
        {parts.map(p => <span key={p.name} style={{ width: `${(p.value / whole) * 100}%`, background: p.color, opacity: p.opacity }} />)}
      </div>
      <ul className="split-legend">
        {parts.map(p => (
          <li key={p.name}>
            <i style={{ background: p.color, opacity: p.opacity }} />
            <span className="split-name">{p.name}</span>
            <span className="num">{inr(p.value)}</span>
            <span className="muted num">{Math.round((p.value / totals.income) * 100)}%</span>
          </li>
        ))}
      </ul>
      {totals.leftOver < 0 && <p className="small neg" style={{ margin: '8px 0 0' }}>Spending and investing were {inr(-totals.leftOver)} more than income.</p>}
    </Card>
  );
};

// Net worth at the end of each week or month, with and without investments
const WorthTimeline = ({ records, today }) => {
  const [step, setStep] = useState('month');
  const data = useMemo(() => netWorthTimeline(records, today, step), [records, today, step]);
  const c = useChartColors();
  const { inr, inrShort } = useMoney();
  const color = { 'With investments': c.series3, 'Without investments': c.series1 };
  return (
    <div className="card">
      <div className="card-head">
        <h3 className="card-title">Net worth over time</h3>
        <div className="segmented" role="group" aria-label="Show net worth by">
          {[['week', 'Weekly'], ['month', 'Monthly']].map(([k, label]) => (
            <button key={k} type="button" aria-pressed={step === k} onClick={() => setStep(k)}>{label}</button>
          ))}
        </div>
      </div>
      {data.length > 1 ? (
        <>
          <div className="legend" aria-hidden="true" style={{ marginBottom: 8 }}>
            {SERIES.map(s => <span key={s}><i style={{ background: color[s] }} />{s}</span>)}
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={c.grid} />
              <XAxis dataKey="label" tick={{ fill: c.axisText, fontSize: 12 }} axisLine={{ stroke: c.axis }} tickLine={false} minTickGap={16} />
              <YAxis tickFormatter={inrShort} tick={{ fill: c.axisText, fontSize: 12 }} axisLine={false} tickLine={false} width={56} />
              <Tooltip content={<ChartTip />} cursor={{ stroke: c.axis }} />
              {SERIES.map(s => (
                <Line key={s} type="monotone" dataKey={s} stroke={color[s]} strokeWidth={2}
                  dot={data.length <= 24 ? { r: 2.5, fill: color[s], strokeWidth: 0 } : false} activeDot={{ r: 4 }} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <p className="hint" style={{ margin: '8px 0 0' }}>
            {step === 'week' ? 'At the end of each week (Sunday)' : 'At the end of each month'}, the last point is today. All entries, ignores filters.
          </p>
          <table className="sr-only">
            <caption>Net worth over time</caption>
            <thead><tr><th>{step === 'week' ? 'Week ending' : 'Month'}</th>{SERIES.map(s => <th key={s}>{s}</th>)}</tr></thead>
            <tbody>{data.map(d => <tr key={d.key}><td>{d.label}</td>{SERIES.map(s => <td key={s}>{inr(d[s])}</td>)}</tr>)}</tbody>
          </table>
        </>
      ) : <p className="muted small">The chart appears once your entries span more than one {step === 'week' ? 'week' : 'month'}.</p>}
    </div>
  );
};

const rateValue = (rate) => (rate === null || rate < -100 ? '—' : `${Math.round(rate)}%`);

// Income, savings, investments and what you are worth
const InsightsTab = ({ records, today, avgSpend, worth, holdings, periodLabel, totals, monthly, incomeCategories, spendTop, investCategories, transfers, onDrill, categoryKey }) => {
  const { inr, inrSigned } = useMoney();
  const pickAccount = (name) => onDrill('account', name);
  const pickCategory = (name) => { const key = categoryKey(name); return key === null ? null : () => onDrill('category', key); };
  const signed = (v) => (v < 0 ? `−${inr(v)}` : inr(v));
  const rateNote = (rate, what) => (rate === null ? 'No income in this period'
    : rate < -100 ? `Spending is ${(totals.spending / totals.income).toFixed(0)}× income` : what);

  return (
    <>
      {/* 1. Net worth: what you hold, minus what you owe, plus friends' balance, with and without investments */}
      <section className="section" data-tour="worth">
        <div className="grid grid-3 align-start">
          <div className="card">
            <div className="card-head">
              <h3 className="card-title">Net worth</h3>
              <span className="card-sub">All entries, ignores filters</span>
            </div>
            <span className="stat-label">With investments</span>
            <div className={`hero-value num${worth.totalWithInvested < 0 ? ' neg' : ''}`}>{signed(worth.totalWithInvested)}</div>
            <span className="stat-label" style={{ display: 'block', marginTop: 10 }}>Without investments</span>
            <div className={`stat-value num${worth.total < 0 ? ' neg' : ''}`}>{signed(worth.total)}</div>
            <ul className="rows" style={{ marginTop: 14 }}>
              <li className="row"><span className="row-main">Bank and cash</span><span className="row-value num">{inr(worth.cash)}</span></li>
              <li className="row"><span className="row-main">Invested</span><span className="row-value num">{inr(worth.invested)}</span></li>
              <li className="row"><span className="row-main">Card and pay-later dues</span><span className={`row-value num${worth.dues > 0 ? ' neg' : ''}`}>{worth.dues > 0 ? `−${inr(worth.dues)}` : inr(0)}</span></li>
              <li className="row">
                <span className="row-main">Friends {worth.friendsNet > 0 ? '(owe you)' : worth.friendsNet < 0 ? '(you owe)' : ''}</span>
                <span className={`row-value num${worth.friendsNet < 0 ? ' neg' : ''}`}>{inrSigned(worth.friendsNet)}</span>
              </li>
            </ul>
            {avgSpend > 0 && worth.cash > 0 && (
              <p className="small" style={{ margin: '12px 0 0' }}>
                <strong className="num">{(worth.cash / avgSpend).toFixed(1)} months</strong>
                <span className="muted"> of spending in bank and cash (at {inr(avgSpend)} a month, your recent average)</span>
              </p>
            )}
          </div>
          <Card title="Investments" sub="Amount put in, all entries">
            {holdings.items.length ? (
              <>
                <div className="stat-value num" style={{ marginBottom: 10 }}>{inr(holdings.total)}</div>
                <RankedBars items={holdings.items} empty="" onPick={pickCategory} />
                <p className="hint" style={{ margin: '10px 0 0' }}>What you put in, not today’s market value.</p>
              </>
            ) : <p className="muted small">No Invest entries yet. Add one with the type Invest and a category such as SIP or FD.</p>}
          </Card>
          <div className="card">
            <div className="card-head"><h3 className="card-title">Accounts</h3><span className="card-sub">Pick one to see its transactions</span></div>
            <div className="group-label" style={{ marginTop: 0 }}>Bank and cash</div>
            <ul className="rows">{worth.bank.map(a => <AccountRow key={a.name} account={a} today={today} onPick={pickAccount} />)}</ul>
            {worth.credit.length > 0 && <>
              <div className="group-label">Credit cards and pay later</div>
              <ul className="rows">{worth.credit.map(a => <AccountRow key={a.name} account={a} today={today} credit onPick={pickAccount} />)}</ul>
            </>}
          </div>
        </div>
        <div style={{ marginTop: 14 }}><WorthTimeline records={records} today={today} /></div>
      </section>

      {/* 2. The filtered period */}
      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{periodLabel}</h2>
          <span className="card-sub">Follows the filters · opening balances and transfers excluded</span>
        </div>
        <div className="grid grid-4">
          <Stat label="Income" value={inr(totals.income)} />
          <Stat label="Spending" value={inr(totals.spending)} />
          <Stat label="Invested" value={inr(totals.invested)} note="Not counted as spending" />
          <Stat label="Left over" value={inrSigned(totals.leftOver)} tone={totals.leftOver < 0 ? 'neg' : ''} note="Income − spending − invested" />
        </div>
        <div className="grid grid-2" style={{ marginTop: 14 }}>
          <Stat label="Savings rate, with investments" value={rateValue(totals.savingsRate)}
            note={rateNote(totals.savingsRate, `(Income − spending) ÷ income · ${inrSigned(totals.net)} kept`)} />
          <Stat label="Savings rate, without investments" value={rateValue(totals.cashSavingsRate)}
            tone={totals.cashSavingsRate !== null && totals.cashSavingsRate < 0 ? 'neg' : ''}
            note={rateNote(totals.cashSavingsRate, 'Left over ÷ income · cash that stayed in your accounts')} />
        </div>

        <div style={{ marginTop: 14 }}><IncomeSplit totals={totals} spendTop={spendTop} /></div>

        <div className="grid grid-wide" style={{ marginTop: 14 }}>
          <Card title="Income, spending and investments by month">
            {monthly.length
              ? <MonthlyChart data={monthly} series={['Income', 'Spending', 'Invested']} caption="Income, spending and investments by month" onPickMonth={(key) => onDrill('month', key)} />
              : <p className="muted small">No months selected.</p>}
          </Card>
          <Card title="Invested by category">
            <RankedBars items={investCategories} empty="No investments in this period." onPick={pickCategory} />
          </Card>
        </div>

        <div className="grid grid-2" style={{ marginTop: 14 }}>
          <Card title="Income by category">
            <RankedBars items={incomeCategories} empty="No income in this period." onPick={pickCategory} />
          </Card>
          <Card title="Moved between accounts" sub={transfers.count ? `${transfers.count} transfers` : ''}>
            {transfers.count ? (
              <>
                <div className="stat-value num" style={{ marginBottom: 10 }}>{inr(transfers.total)}</div>
                <ul className="rows">
                  {transfers.routes.map(r => (
                    <li key={`${r.from}-${r.to}`} className="row">
                      <div className="row-main">
                        <div className="row-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{r.from}<Icon name="arrow" className="icon muted" />{r.to}</div>
                        <div className="row-sub">{r.count} {r.count === 1 ? 'transfer' : 'transfers'}</div>
                      </div>
                      <span className="row-value num">{inr(r.amount)}</span>
                    </li>
                  ))}
                </ul>
                <p className="hint" style={{ margin: '10px 0 0' }}>Not counted as income or spending.</p>
              </>
            ) : <p className="muted small">No transfers in this period.</p>}
          </Card>
        </div>
      </section>
    </>
  );
};

export default InsightsTab;
