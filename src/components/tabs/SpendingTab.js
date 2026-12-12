import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useMoney } from '../../privacy';
import { useChartColors } from '../../theme';
import { monthLabel, formatDay } from '../../utils/insights';
import ChartTip from '../ChartTip';
import Icon from '../Icon';
import { Stat, Meter, Card, RankedBars, MonthlyChart } from './shared';

// Spending added up through the month, against last month and an even budget line
const PaceChart = ({ data }) => {
  const c = useChartColors();
  const { inr, inrShort } = useMoney();
  const series = [
    { key: 'This month', color: c.series1 },
    { key: 'Last month', color: c.series2 },
    { key: 'Budget', color: c.axisText, dash: '4 4' },
  ].filter(s => data.some(d => d[s.key] !== undefined));
  return (
    <>
      <div className="legend" aria-hidden="true" style={{ marginBottom: 8 }}>
        {series.map(s => <span key={s.key}><i style={{ background: s.color }} />{s.key}</span>)}
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tick={{ fill: c.axisText, fontSize: 12 }} axisLine={{ stroke: c.axis }} tickLine={false} interval={4} />
          <YAxis tickFormatter={inrShort} tick={{ fill: c.axisText, fontSize: 12 }} axisLine={false} tickLine={false} width={52} />
          <Tooltip content={<ChartTip />} cursor={{ stroke: c.axis }} labelFormatter={(d) => `Day ${d}`} />
          {series.map(s => (
            <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={s.key === 'This month' ? 2.5 : 1.5}
              strokeDasharray={s.dash} dot={false} isAnimationActive={false} connectNulls={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <table className="sr-only">
        <caption>Spending so far by day of the month</caption>
        <thead><tr><th>Day</th>{series.map(s => <th key={s.key}>{s.key}</th>)}</tr></thead>
        <tbody>{data.map(d => <tr key={d.key}><td>{d.label}</td>{series.map(s => <td key={s.key}>{d[s.key] === undefined ? '' : inr(d[s.key])}</td>)}</tr>)}</tbody>
      </table>
    </>
  );
};

// Each category so far this month, and how that compares with the same days of recent months
const CategoryPace = ({ pace, day, onPick }) => {
  const { inr } = useMoney();
  if (!pace.items.length) return <p className="muted small">No spending this month yet.</p>;
  return (
    <ul className="rows">
      {pace.items.map(i => {
        const up = i.change !== null && i.change > 0.1;
        const down = i.change !== null && i.change < -0.1;
        const pick = onPick(i.name);
        const body = <>
          <div className="row-main">
            <div className="row-title">{i.name}</div>
            <div className="row-sub">
              {i.usual === null ? 'No earlier months to compare'
                : i.usual === 0 ? 'New: nothing by this day before'
                : <><span className={up ? 'neg' : down ? 'pos' : ''}>{up ? '▲' : down ? '▼' : '≈'} {Math.abs(Math.round(i.change * 100))}%</span> vs usual {inr(i.usual)}</>}
            </div>
          </div>
          <span className="row-value num">{inr(i.value)}</span>
        </>;
        return <li key={i.name}>{pick ? <button type="button" className="row row-btn" title={`Show ${i.name} transactions`} onClick={pick}>{body}</button> : <div className="row">{body}</div>}</li>;
      })}
      <li className="hint" style={{ paddingTop: 8 }}>
        Days 1–{day}, compared with the same days of the last {pace.months === 1 ? 'month' : `${pace.months} months`}.
      </li>
    </ul>
  );
};

const MIN_DAYS_FOR_PROJECTION = 7; // one large purchase early in the month makes the projection meaningless

// Expenditure only: no income, savings or balances (those are on Insights)
const SpendingTab = ({ month, pace, categoryChanges, periodLabel, totals, spendCount, monthly, categories, unclassified, byAccount, topSpending, instalments, recurring, onDrill, categoryKey }) => {
  const { inr } = useMoney();
  const pickAccount = (name) => onDrill('account', name);
  const pickCategory = (name) => { const key = categoryKey(name); return key === null ? null : () => onDrill('category', key); };
  const fixedMonthly = instalments.reduce((s, i) => s + i.monthly, 0);
  const perMonth = monthly.length ? totals.spending / monthly.length : 0;

  return (
    <>
      {/* 1. This month at a glance (not affected by filters) */}
      <section className="section" data-tour="month">
        <div className="section-head">
          <h2 className="section-title">{monthLabel(month.key)}</h2>
          <span className="card-sub">Day {month.day} of {month.daysInMonth}</span>
        </div>
        <div className="grid grid-4">
          <Stat label="Spent so far" value={inr(month.spent)} note={`${month.count} expenses`} />
          <Stat label="Average per day" value={inr(month.dailyAvg)} note="Spending ÷ days so far" />
          {month.day < MIN_DAYS_FOR_PROJECTION ? (
            <Stat label="Projected for the month" value="—" note={`Shown from day ${MIN_DAYS_FOR_PROJECTION}, when the daily average settles`} />
          ) : (
            <Stat label="Projected for the month" value={inr(month.projected)}
              note={month.budget > 0 ? (month.projectedOver ? `${inr(month.projected - month.budget)} over budget at this pace` : 'Within budget at this pace') : 'At the current daily average'}
              tone={month.projectedOver ? 'neg' : ''} />
          )}
          {month.budget > 0 ? (
            <Stat label="Budget left" value={month.budgetLeft < 0 ? `−${inr(month.budgetLeft)}` : inr(month.budgetLeft)}
              note={`${Math.round(month.budgetUsed * 100)}% of ${inr(month.budget)} used`} tone={month.budgetLeft < 0 ? 'neg' : ''}>
              <Meter value={month.budgetUsed} over={month.budgetLeft < 0} />
            </Stat>
          ) : (
            <Stat label="Budget left" value="—" note="Set a monthly budget in Settings" />
          )}
        </div>
        <div className="grid grid-wide" style={{ marginTop: 14 }}>
          <Card title="Spending so far" sub="This month, last month and your budget">
            <PaceChart data={pace} />
          </Card>
          <Card title="Categories vs usual">
            <CategoryPace pace={categoryChanges} day={month.day} onPick={pickCategory} />
          </Card>
        </div>
        {fixedMonthly > 0 && (
          <p className="small muted" style={{ margin: '10px 2px 0' }}>
            Plus <strong className="num" style={{ color: 'var(--text)' }}>{inr(fixedMonthly)}</strong> a month in fixed commitments (insurance, LIC, subscriptions), listed under Fixed commitments below.
          </p>
        )}
      </section>

      {/* 2. Spending in the filtered period */}
      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{periodLabel}</h2>
          <span className="card-sub">Follows the filters · opening balances, transfers and investments excluded</span>
        </div>
        <div className="grid grid-4">
          <Stat label="Spending" value={inr(totals.spending)} note={`${spendCount} expenses`} />
          <Stat label="Average per month" value={inr(perMonth)} note={monthly.length === 1 ? '1 month' : `${monthly.length} months`} />
          <Stat label="Top category" value={categories[0]?.name ?? '—'} note={categories[0] ? inr(categories[0].value) : 'No spending in this period'} />
          <Stat label="Largest expense" value={topSpending[0] ? inr(topSpending[0].Amount) : '—'} note={topSpending[0]?.Description ?? 'No spending in this period'} />
        </div>

        <div className="grid grid-wide" style={{ marginTop: 14 }}>
          <Card title="Spending by month">
            {monthly.length
              ? <MonthlyChart data={monthly} series={['Spending']} caption="Spending by month" onPickMonth={(key) => onDrill('month', key)} />
              : <p className="muted small">No months selected.</p>}
          </Card>
          <Card title="Spending by category">
            {unclassified.share > 0.2 && (
              <div className="notice" style={{ marginBottom: 12 }}>
                <Icon name="alert" />
                <span>{Math.round(unclassified.share * 100)}% of spending ({inr(unclassified.amount)}, {unclassified.count} entries) is under “Other” or has no category. Specific categories make this chart more useful.</span>
              </div>
            )}
            <RankedBars items={categories} empty="No spending in this period." onPick={pickCategory} />
          </Card>
        </div>

        <div className="grid grid-2" style={{ marginTop: 14 }}>
          <Card title="Largest expenses">
            {topSpending.length ? (
              <ul className="rows">
                {topSpending.map((t, i) => (
                  <li key={i} className="row">
                    <div className="row-main">
                      <div className="row-title">{t.Description}</div>
                      <div className="row-sub">{[formatDay(t.DateISO), t['Account Name'], t.Category].filter(Boolean).join(' · ')}</div>
                    </div>
                    <span className="row-value num">{inr(t.Amount)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted small">No spending in this period.</p>}
          </Card>
          <Card title="Spending by account">
            <RankedBars items={byAccount} empty="No spending in this period." onPick={(name) => () => pickAccount(name)} />
          </Card>
        </div>

        <div className="grid grid-2" style={{ marginTop: 14 }}>
          {instalments.length > 0 && (
            <Card title="Fixed commitments" sub={`${inr(fixedMonthly)} / month`}>
              <ul className="rows">
                {instalments.map((x, i) => (
                  <li key={i} className="row">
                    <div className="row-main">
                      <div className="row-title">{x.category}</div>
                      <div className="row-sub">{inr(x.annually)} a year</div>
                    </div>
                    <span className="row-value num">{inr(x.monthly)}<span className="muted small"> /mo</span></span>
                  </li>
                ))}
                <li className="row row-total">
                  <span className="row-main">Total</span>
                  <span className="row-value num">{inr(instalments.reduce((s, x) => s + x.annually, 0))}<span className="muted small"> /yr</span></span>
                </li>
              </ul>
            </Card>
          )}
          {recurring.length > 0 && (
            <Card title="Repeating expenses" sub="Same description in 2+ months">
              <ul className="rows">
                {recurring.map(r => (
                  <li key={r.description} className="row">
                    <div className="row-main">
                      <div className="row-title">{r.description}</div>
                      <div className="row-sub">{r.monthCount} months</div>
                    </div>
                    <span className="row-value num">{inr(r.total)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </section>
    </>
  );
};

export default SpendingTab;
