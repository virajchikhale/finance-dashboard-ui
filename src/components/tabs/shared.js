// Building blocks shared by the Spending and Insights pages
import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useMoney } from '../../privacy';
import { formatDay, daysSince } from '../../utils/insights';
import { useChartColors } from '../../theme';
import ChartTip from '../ChartTip';

const STALE_DAYS = 7;

export const Stat = ({ label, value, note, tone, children }) => (
  <div className="card stat">
    <span className="stat-label">{label}</span>
    <span className={`stat-value${tone ? ` ${tone}` : ''}`}>{value}</span>
    {children}
    {note && <span className="stat-note">{note}</span>}
  </div>
);

export const Meter = ({ value, over }) => (
  <div className={`meter${over ? ' over' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
    <span style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
  </div>
);

export const Card = ({ title, sub, children, className = '' }) => (
  <div className={`card ${className}`}>
    <div className="card-head">
      <h3 className="card-title">{title}</h3>
      {sub && <span className="card-sub">{sub}</span>}
    </div>
    {children}
  </div>
);

// Ranked horizontal bars in plain HTML: readable on a phone, no hover needed
// onPick(name) returns a click handler, or null when that row can't be filtered on
export const RankedBars = ({ items, empty, onPick = () => null }) => {
  const { inr } = useMoney();
  if (!items.length) return <p className="muted small">{empty}</p>;
  const max = Math.max(...items.map(i => i.value));
  return (
    <ul className="rows">
      {items.map(i => {
        const body = <>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span className="row-title">{i.name}</span>
            <span className="row-value num">{inr(i.value)}</span>
          </div>
          <div className="meter" style={{ marginTop: 6 }}><span style={{ width: `${(i.value / max) * 100}%` }} /></div>
        </>;
        const pick = onPick(i.name);
        return (
          <li key={i.name} className={pick ? undefined : 'row'} style={pick ? undefined : { display: 'block' }}>
            {pick ? <button type="button" className="row row-btn" style={{ display: 'block' }} title={`Show ${i.name} transactions`} onClick={pick}>{body}</button> : body}
          </li>
        );
      })}
    </ul>
  );
};

export const AccountRow = ({ account, today, credit, onPick }) => {
  const { inr, inrSigned } = useMoney();
  const idle = daysSince(account.lastDate, today);
  const owed = credit && account.balance < 0;
  return (
    <li>
      <button type="button" className="row row-btn" title={`Show ${account.name} transactions`} onClick={() => onPick(account.name)}>
        <div className="row-main">
          <div className="row-title">{account.name}</div>
          <div className="row-sub">
            {idle !== null && idle > STALE_DAYS
              ? <span className="badge badge-warn">No entries for {idle} days</span>
              : account.lastDate ? `Last entry ${formatDay(account.lastDate)}` : 'No entries yet'}
          </div>
        </div>
        <div className={`row-value num${account.balance < 0 && !credit ? ' neg' : ''}`}>
          {credit ? (owed ? `${inr(account.balance)} due` : account.balance > 0 ? `${inr(account.balance)} credit` : 'Nothing due') : inrSigned(account.balance).replace('+', '')}
        </div>
      </button>
    </li>
  );
};

// Bars per month for the given series (keys of each data row); a click on a bar narrows to that month
export const MonthlyChart = ({ data, series, caption, onPickMonth }) => {
  const c = useChartColors();
  const { inr, inrShort } = useMoney();
  const pick = (bar) => { const key = bar?.payload?.key ?? bar?.key; if (key) onPickMonth(key); };
  const color = { Income: c.series1, Spending: c.series2, Invested: c.series3 };
  return (
    <>
      <div className="legend" aria-hidden="true" style={{ marginBottom: 8 }}>
        {series.map(s => <span key={s}><i style={{ background: color[s] }} />{s}</span>)}
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} barGap={2} barCategoryGap="28%" margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tick={{ fill: c.axisText, fontSize: 12 }} axisLine={{ stroke: c.axis }} tickLine={false} />
          <YAxis tickFormatter={inrShort} tick={{ fill: c.axisText, fontSize: 12 }} axisLine={false} tickLine={false} width={52} />
          <Tooltip content={<ChartTip />} cursor={{ fill: c.grid, opacity: 0.5 }} />
          {series.map(s => <Bar key={s} dataKey={s} fill={color[s]} radius={[4, 4, 0, 0]} maxBarSize={28} onClick={pick} cursor="pointer" />)}
        </BarChart>
      </ResponsiveContainer>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead><tr><th>Month</th>{series.map(s => <th key={s}>{s}</th>)}</tr></thead>
        <tbody>{data.map(d => <tr key={d.key}><td>{d.label}</td>{series.map(s => <td key={s}>{inr(d[s])}</td>)}</tr>)}</tbody>
      </table>
    </>
  );
};
