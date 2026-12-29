import { render, screen, act, fireEvent } from '@testing-library/react';
import App from './App';
import { obfuscate } from './utils/helpers';
import {
  monthKey, monthLabel, presetMonths, periodTotals, categoryBreakdown, unclassifiedShare, transferSummary,
  thisMonth, accountBalances, runningBalances, friendBalances, netWorth, looksLikeCredit, daysSince,
  monthlySeries, investmentHoldings, isInvestment, netWorthTimeline, monthPace, categoryPace, averageMonthlySpending,
} from './utils/insights';

// Minimal rows in the shape useSheetData produces
const row = (date, type, amount, extra = {}) => ({
  DateISO: date, MonthKey: date.slice(0, 7), Description: extra.Description || 'x', Name: '', Category: '',
  'Account Name': 'MapleBank', 'To Account': '', Amount: amount, 'Transaction Type': type, ...extra,
});

const rows = [
  row('2026-11-01', 'Credit', 77453, { Category: 'Opening Balance' }),
  row('2026-11-01', 'Credit', 1000, { 'Account Name': 'CedarCC', Category: 'Opening Balance' }),
  row('2026-11-01', 'Debit', 52404, { 'Account Name': 'CedarCC', Category: 'Other' }),
  row('2026-11-02', 'Debit', 6815, { 'Account Name': 'CedarCC', Category: 'Clothing & Shopping' }),
  row('2026-11-02', 'Transfer', 5000, { 'To Account': 'BirchBank' }),
  row('2026-11-02', 'Credit', 205, { Category: 'Other' }),
  row('2026-11-03', 'Owed', 900, { Name: 'Alex' }),
  row('2026-11-03', 'Owes', 300, { Name: 'Sam', 'Account Name': '', Category: 'Opening Balance' }),
  row('2027-11-05', 'Debit', 10, { Category: 'Trip' }),
];

describe('months', () => {
  test('keys keep years apart', () => {
    expect(monthKey(2026, 10)).toBe('2026-11');
    expect(monthLabel('2027-11')).toBe('Nov 2027');
    const keys = [...new Set(rows.map(r => r.MonthKey))];
    expect(keys).toEqual(['2026-11', '2027-11']);
  });

  test('presets count back from today, including the year', () => {
    const avail = ['2025-12', '2026-01', '2026-02', '2026-11'];
    expect(presetMonths('last3', new Date(2026, 1, 10), avail)).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(presetMonths('thisYear', new Date(2026, 1, 10), avail)).toEqual(['2026-01', '2026-02', '2026-11']);
    expect(presetMonths('thisMonth', new Date(2026, 10, 2), avail)).toEqual(['2026-11']);
  });
});

describe('totals', () => {
  test('opening balances and transfers are neither income nor spending', () => {
    const t = periodTotals(rows.filter(r => r.MonthKey === '2026-11'));
    expect(t.income).toBe(205);
    expect(t.spending).toBe(52404 + 6815);
  });

  test('categories fold their tail and flag a large "Other" share', () => {
    const many = Array.from({ length: 10 }, (_, i) => row('2026-11-01', 'Debit', 10 - i, { Category: `C${i}` }));
    const out = categoryBreakdown(many, 5);
    expect(out).toHaveLength(5);
    expect(out[4].name).toBe('6 more categories');
    expect(unclassifiedShare(rows).share).toBeGreaterThan(0.8);
  });

  test('transfers are summarised by route', () => {
    expect(transferSummary(rows)).toMatchObject({ total: 5000, count: 1, routes: [{ from: 'MapleBank', to: 'BirchBank', amount: 5000 }] });
  });
});

describe('this month', () => {
  test('daily average, projection and budget', () => {
    const m = thisMonth(rows, new Date(2026, 10, 2), 60000);
    expect(m.spent).toBe(59219);
    expect(m.dailyAvg).toBeCloseTo(29609.5);
    expect(m.projected).toBeCloseTo(29609.5 * 30);
    expect(m.budgetLeft).toBe(781);
    expect(m.projectedOver).toBe(true);
  });
});

describe('balances and net worth', () => {
  const balances = accountBalances(rows.filter(r => r.MonthKey === '2026-11'));
  const by = Object.fromEntries(balances.map(b => [b.name, b]));

  test('per account, with the last entry date', () => {
    expect(by.MapleBank.balance).toBe(77453 - 5000 + 205 - 900);
    expect(by.BirchBank.balance).toBe(5000);
    expect(by.CedarCC.balance).toBe(1000 - 52404 - 6815);
    expect(by.MapleBank.lastDate).toBe('2026-11-03');
  });

  test('running balance ends at the account balance', () => {
    const nov = rows.filter(r => r.MonthKey === '2026-11');
    ['MapleBank', 'BirchBank', 'CedarCC'].forEach(name => {
      const run = runningBalances(nov, name);
      const ordered = nov.filter(r => run.has(r)).sort((a, b) => (a.DateISO < b.DateISO ? -1 : a.DateISO > b.DateISO ? 1 : 0));
      expect(run.get(ordered[ordered.length - 1])).toBe(by[name].balance);
    });
    expect(runningBalances(nov, 'MapleBank').get(nov[0])).toBe(77453); // first row: just the opening balance
  });

  test('cards are dues, friends add to net worth', () => {
    const friends = friendBalances(rows);
    expect(friends.find(f => f.name === 'Alex')).toMatchObject({ balance: 900, status: 'owes-you' }); // you paid for Alex
    expect(friends.find(f => f.name === 'Sam')).toMatchObject({ balance: -300, status: 'you-owe' });
    const credit = ['CedarCC'].filter(looksLikeCredit);
    const w = netWorth(balances, credit, -600);
    expect(w.dues).toBe(58219);
    expect(w.cash).toBe(by.MapleBank.balance + 5000);
    expect(w.total).toBe(w.cash - 58219 - 600);
  });

  test('paying for a friend moves value, it does not change net worth', () => {
    const before = [row('2026-11-01', 'Credit', 1000, { Category: 'Opening Balance' })];
    const after = [...before, row('2026-11-02', 'Owed', 400, { Name: 'Alex' })];
    const worthOf = (rs) => netWorth(accountBalances(rs), [], friendBalances(rs).reduce((s, f) => s + f.balance, 0)).total;
    expect(worthOf(after)).toBe(worthOf(before));
  });

  test('credit accounts are guessed from the name', () => {
    expect(looksLikeCredit('MapleBank')).toBe(false);
  });
});

describe('investments', () => {
  const inv = [
    row('2026-11-01', 'Credit', 50000, { Category: 'Opening Balance' }),
    row('2026-11-01', 'Invest', 200000, { Category: 'Opening Balance', 'Account Name': '' }), // already held
    row('2026-11-02', 'Credit', 100000, { Category: 'Salary' }),
    row('2026-11-03', 'Debit', 40000, { Category: 'Rent' }),
    row('2026-11-05', 'Invest', 10000, { Category: 'SIP' }),
    row('2026-11-06', 'Invest', 5000, { Category: 'PPF' }),
  ];

  test('investing leaves the account but is not spending', () => {
    const t = periodTotals(inv);
    expect(t).toMatchObject({ income: 100000, spending: 40000, invested: 15000, net: 60000, leftOver: 45000 });
    expect(t.savingsRate).toBe(60);
    expect(t.cashSavingsRate).toBe(45);
    expect(accountBalances(inv).find(a => a.name === 'MapleBank').balance).toBe(50000 + 100000 - 40000 - 15000);
    const run = runningBalances(inv, 'MapleBank');
    expect(run.get(inv[5])).toBe(95000);
    expect(monthlySeries(inv, ['2026-11'])[0]).toMatchObject({ Income: 100000, Spending: 40000, Invested: 15000 });
    expect(categoryBreakdown(inv, 7, isInvestment)).toEqual([{ name: 'SIP', value: 10000 }, { name: 'PPF', value: 5000 }]);
  });

  test('net worth with and without investments; investing does not lower the first', () => {
    const h = investmentHoldings(inv);
    expect(h.total).toBe(215000);
    expect(h.items[0]).toEqual({ name: 'Held before tracking', value: 200000 });
    const w = netWorth(accountBalances(inv), [], 0, h.total);
    expect(w.total).toBe(95000);
    expect(w.totalWithInvested).toBe(95000 + 215000);
    const before = inv.slice(0, 4);
    expect(netWorth(accountBalances(before), [], 0, investmentHoldings(before).total).totalWithInvested).toBe(w.totalWithInvested);
  });
});

describe('net worth over time', () => {
  const rs = [
    row('2026-10-01', 'Credit', 50000, { Category: 'Opening Balance' }),
    row('2026-10-01', 'Invest', 100000, { Category: 'Opening Balance', 'Account Name': '' }),
    row('2026-10-15', 'Debit', 2000, { 'Account Name': 'BirchCC' }),
    row('2026-10-20', 'Transfer', 5000, { 'To Account': 'Cash' }),
    row('2026-10-25', 'Owed', 1000, { Name: 'Alex' }),
    row('2026-11-05', 'Invest', 10000, { Category: 'SIP' }),
    row('2026-11-06', 'Owes', 300, { Name: 'Sam', 'Account Name': '' }), // Sam paid a shop for you
    row('2026-12-02', 'Credit', 85000, { Category: 'Salary' }),
  ];
  const today = new Date(2026, 11, 3);

  test('monthly: month ends, then today, matching the Net worth card at the end', () => {
    const t = netWorthTimeline(rs, today, 'month');
    expect(t.map(p => p.key)).toEqual(['2026-10-31', '2026-11-30', '2026-12-03']);
    expect(t[0]).toMatchObject({ 'Without investments': 48000, 'With investments': 148000 });
    expect(t[1]).toMatchObject({ 'Without investments': 48000 - 10000 - 300, 'With investments': 148000 - 300 });
    const friends = friendBalances(rs).reduce((s, f) => s + f.balance, 0);
    const w = netWorth(accountBalances(rs), ['BirchCC'], friends, investmentHoldings(rs).total);
    expect(t[2]['Without investments']).toBe(w.total);
    expect(t[2]['With investments']).toBe(w.totalWithInvested);
  });

  test('weekly: weeks end on Sunday', () => {
    const t = netWorthTimeline(rs, today, 'week');
    expect(t[0].key).toBe('2026-10-04');
    expect(t[1].key).toBe('2026-10-11');
    expect(t[t.length - 1].key).toBe('2026-12-03');
    expect(t[0].label).toBe('4 Oct ’26');
    expect(netWorthTimeline([], today)).toEqual([]);
  });
});

describe('this month in context', () => {
  const rs = [
    row('2026-09-02', 'Debit', 300, { Category: 'Food' }),
    row('2026-10-03', 'Debit', 900, { Category: 'Food' }),
    row('2026-10-20', 'Debit', 5000, { Category: 'Food' }), // after day 12: not part of the same-days comparison
    row('2026-11-01', 'Debit', 2000, { Category: 'Rent' }),
    row('2026-11-02', 'Debit', 600, { Category: 'Food' }),
    row('2026-11-05', 'Debit', 400, { Category: 'Food' }),
    row('2026-11-05', 'Invest', 9000, { Category: 'SIP' }), // not spending
    row('2026-12-01', 'Debit', 100, { Category: 'Food' }),
    row('2026-12-03', 'Debit', 1200, { Category: 'Food' }),
    row('2026-12-04', 'Debit', 500, { Category: 'Travel' }),
  ];
  const today = new Date(2026, 11, 12);

  test('pace adds spending up by day, with last month and an even budget line', () => {
    const p = monthPace(rs, today, 31000);
    expect(p).toHaveLength(31);
    expect(p[0]).toMatchObject({ 'This month': 100, 'Last month': 2000, Budget: 1000 });
    expect(p[11]).toMatchObject({ 'This month': 1800, 'Last month': 3000 });
    expect(p[12]['This month']).toBeUndefined(); // after today
    expect(p[29]['Last month']).toBe(3000);
    expect(p[30]['Last month']).toBeUndefined(); // November has 30 days
    expect(monthPace(rs, today, 0)[0].Budget).toBeUndefined();
  });

  test('categories compare the same days of the last 3 months with entries', () => {
    const c = categoryPace(rs, today);
    expect(c.months).toBe(3);
    expect(c.items[0]).toMatchObject({ name: 'Food', value: 1300, usual: (300 + 900 + 1000) / 3 });
    expect(c.items[1]).toMatchObject({ name: 'Travel', value: 500, usual: 0, change: null });
    expect(categoryPace(rs, new Date(2026, 8, 12)).months).toBe(0);
  });

  test('average monthly spending uses complete months only', () => {
    expect(averageMonthlySpending(rs, today)).toBe((300 + 5900 + 3000) / 3);
  });
});

describe('names', () => {
  test('credit accounts are guessed from the name', () => {
    expect(['CedarCC', 'BirchCC', 'ParcelPL', 'MapleBank', 'Cash'].filter(looksLikeCredit)).toEqual(['CedarCC', 'BirchCC', 'ParcelPL']);
    expect(daysSince('2026-10-20', new Date(2026, 10, 2, 15))).toBe(13);
  });
});

test('dashboard renders the main sections from sheet data', async () => {
  localStorage.setItem('sheetUrl', obfuscate('https://script.google.com/macros/s/x/exec?key=k'));
  global.fetch = jest.fn(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve({
      Records: [
        { Date: '2026-11-01T00:00:00.000Z', Description: 'Opening', Amount: '77,453', 'Transaction Type': 'Credit', Category: 'Opening Balance', 'Account Name': 'MapleBank' },
        { Date: '2026-11-02T00:00:00.000Z', Description: 'Clothes shopping', Amount: 6815, 'Transaction Type': 'Debit', Category: 'Other', 'Account Name': 'CedarCC' },
        { Date: '2026-11-02T00:00:00.000Z', Description: 'Rent', Amount: 6000, 'Transaction Type': 'Transferd', 'Account Name': 'MapleBank', 'To Account': 'BirchBank' },
      ],
      Instalments: [{ Category: 'Life insurance', Annually: 12000, Monthly: 1000, Daily: 33 }],
    }),
  }));
  await act(async () => { render(<App />); });
  // Spending opens first: expenditure only
  expect(await screen.findByText('Spending by category')).toBeInTheDocument();
  expect(screen.getByText(/is under “Other”/)).toBeInTheDocument();
  expect(screen.getByText('Fixed commitments')).toBeInTheDocument();
  expect(screen.queryByText('Net worth')).not.toBeInTheDocument();
  // Insights: income, savings, net worth
  fireEvent.click(screen.getByRole('tab', { name: 'Insights' }));
  expect(screen.getByText('Net worth')).toBeInTheDocument();
  expect(screen.getAllByText('Without investments').length).toBeGreaterThan(0);
  expect(screen.getByRole('heading', { name: 'Net worth over time' })).toBeInTheDocument();
  expect(screen.getByText('Card and pay-later dues')).toBeInTheDocument();
  expect(screen.getByText('Moved between accounts')).toBeInTheDocument();
  expect(screen.getByText('Savings rate, without investments')).toBeInTheDocument();
  localStorage.clear();
});
