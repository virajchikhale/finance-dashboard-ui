import React from 'react';
import { useMoney } from '../../privacy';
import { monthLabel, formatDay } from '../../utils/insights';
import Icon from '../Icon';
import { Stat, Meter, Card, RankedBars, MonthlyChart } from './shared';

const MIN_DAYS_FOR_PROJECTION = 7; // one large purchase early in the month makes the projection meaningless

// Expenditure only: no income, savings or balances (those are on Insights)
const SpendingTab = ({ month, periodLabel, totals, spendCount, monthly, categories, unclassified, byAccount, topSpending, instalments, recurring, onDrill, categoryKey }) => {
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
