import React from 'react';
import { useMoney } from '../../privacy';
import Icon from '../Icon';
import { Stat, Card, RankedBars, AccountRow, MonthlyChart } from './shared';

const rateValue = (rate) => (rate === null || rate < -100 ? '—' : `${Math.round(rate)}%`);

// Income, savings, investments and what you are worth
const InsightsTab = ({ today, worth, holdings, periodLabel, totals, monthly, incomeCategories, investCategories, transfers, onDrill, categoryKey }) => {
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
