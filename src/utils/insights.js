// Pure calculations behind the dashboard. Nothing here touches React, so it is easy to test.
import { MONTH_NAMES, FRIEND_TYPES, isOpeningBalance } from './helpers';

// ── months ───────────────────────────────────────────────────────────────────
// Months are keyed "YYYY-MM" so November 2026 and November 2027 never merge.
export const monthKey = (year, monthIndex) => `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
export const monthKeyOf = (date) => monthKey(date.getFullYear(), date.getMonth());
export const monthLabel = (key) => {
  const [y, m] = key.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
};
export const monthShort = (key) => {
  const [y, m] = key.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ’${String(y).slice(2)}`;
};
export const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const formatDay = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
};

// The month keys a preset covers, counted back from `today`
export function presetMonths(preset, today, available) {
  if (preset === 'all') return [...available];
  if (preset === 'thisYear') return available.filter(k => k.startsWith(`${today.getFullYear()}-`));
  const count = { thisMonth: 1, last3: 3, last6: 6 }[preset];
  if (!count) return [...available];
  const keys = [];
  for (let i = 0; i < count; i++) keys.push(monthKeyOf(new Date(today.getFullYear(), today.getMonth() - i, 1)));
  return available.filter(k => keys.includes(k));
}

// ── row kinds ────────────────────────────────────────────────────────────────
const typeOf = (r) => r['Transaction Type'];
export const isSpending = (r) => typeOf(r) === 'Debit' && !isOpeningBalance(r);
export const isIncome = (r) => typeOf(r) === 'Credit' && !isOpeningBalance(r);
// Money put into SIPs, FDs, stocks…: leaves the account but is not spending
export const isInvestment = (r) => typeOf(r) === 'Invest' && !isOpeningBalance(r);
export const sum = (rows) => rows.reduce((s, r) => s + r.Amount, 0);

// Credit cards and pay-later accounts: money owed, not money held.
// Default guess from the name (…CC, …PL); the user can change the list in Settings.
export const looksLikeCredit = (name) => /cc$/i.test(name) || /pl$/i.test(name);

// ── period totals ────────────────────────────────────────────────────────────
// net: income minus spending (what you kept, invested or not).
// leftOver: what is left after investing too, i.e. cash that stayed in the accounts.
// savingsRate counts investments as saved; cashSavingsRate does not.
export function periodTotals(rows) {
  const income = sum(rows.filter(isIncome));
  const spending = sum(rows.filter(isSpending));
  const invested = sum(rows.filter(isInvestment));
  const net = income - spending;
  const leftOver = net - invested;
  const rate = (v) => (income > 0 ? (v / income) * 100 : null);
  return { income, spending, invested, net, leftOver, savingsRate: rate(net), cashSavingsRate: rate(leftOver) };
}

export function monthlySeries(rows, keys) {
  return keys.map(key => {
    const inMonth = rows.filter(r => r.MonthKey === key);
    return {
      key, label: monthShort(key),
      Income: sum(inMonth.filter(isIncome)), Spending: sum(inMonth.filter(isSpending)), Invested: sum(inMonth.filter(isInvestment)),
    };
  });
}

// Top categories by spending (or by whatever `pick` selects); the tail folds into one row so the chart stays readable
export function categoryBreakdown(rows, limit = 7, pick = isSpending) {
  const map = {};
  rows.filter(pick).forEach(r => { const c = r.Category || 'Uncategorised'; map[c] = (map[c] || 0) + r.Amount; });
  const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
  if (sorted.length <= limit) return sorted;
  const rest = sorted.slice(limit - 1);
  return [...sorted.slice(0, limit - 1), { name: `${rest.length} more categories`, value: rest.reduce((s, r) => s + r.value, 0) }];
}

// Share of spending that sits in "Other" or has no category
export function unclassifiedShare(rows) {
  const spend = rows.filter(isSpending);
  const total = sum(spend);
  if (!total) return { share: 0, amount: 0, count: 0 };
  const loose = spend.filter(r => !r.Category || r.Category.toLowerCase() === 'other');
  return { share: sum(loose) / total, amount: sum(loose), count: loose.length };
}

export function spendingByAccount(rows) {
  const map = {};
  rows.filter(isSpending).forEach(r => { if (r['Account Name']) map[r['Account Name']] = (map[r['Account Name']] || 0) + r.Amount; });
  return Object.entries(map).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
}

// Money moved between your own accounts: neither income nor spending
export function transferSummary(rows) {
  const moves = rows.filter(r => typeOf(r) === 'Transfer');
  const map = {};
  moves.forEach(r => {
    const k = `${r['Account Name']}→${r['To Account'] || '?'}`;
    if (!map[k]) map[k] = { from: r['Account Name'], to: r['To Account'] || '—', amount: 0, count: 0 };
    map[k].amount += r.Amount; map[k].count += 1;
  });
  return { total: sum(moves), count: moves.length, routes: Object.values(map).sort((a, b) => b.amount - a.amount) };
}

// Same description in 2+ months: likely a subscription or fixed cost
export function recurringSpending(rows, limit = 6) {
  const map = {};
  rows.filter(r => isSpending(r) && r.Description).forEach(r => {
    const k = r.Description.toLowerCase().trim();
    if (!map[k]) map[k] = { description: r.Description, months: new Set(), total: 0 };
    map[k].months.add(r.MonthKey); map[k].total += r.Amount;
  });
  return Object.values(map).filter(d => d.months.size >= 2).sort((a, b) => b.total - a.total).slice(0, limit)
    .map(d => ({ description: d.description, monthCount: d.months.size, total: d.total }));
}

// ── this month ───────────────────────────────────────────────────────────────
export function thisMonth(records, today, budget, fixedMonthly = 0) {
  const key = monthKeyOf(today);
  const spend = records.filter(r => r.MonthKey === key && isSpending(r));
  const spent = sum(spend);
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const day = today.getDate();
  const dailyAvg = spent / day;
  const projected = dailyAvg * daysInMonth;
  return {
    key, spent, count: spend.length, day, daysInMonth, dailyAvg, projected, fixedMonthly,
    budget, budgetLeft: budget > 0 ? budget - spent : null,
    budgetUsed: budget > 0 ? spent / budget : null,
    projectedOver: budget > 0 ? projected > budget : false,
  };
}

// ── balances ─────────────────────────────────────────────────────────────────
// Balance and last entry date per account, from every row (filters do not apply to balances)
export function accountBalances(records) {
  const acc = {};
  const touch = (name, date) => {
    if (!acc[name]) acc[name] = { name, balance: 0, lastDate: '' };
    if (date && date > acc[name].lastDate) acc[name].lastDate = date;
    return acc[name];
  };
  records.forEach(r => {
    const name = r['Account Name'];
    if (!name) return;
    const a = touch(name, r.DateISO);
    switch (typeOf(r)) {
      case 'Credit': a.balance += r.Amount; break;
      case 'Debit': a.balance -= r.Amount; break;
      case 'Invest': a.balance -= r.Amount; break; // money left the account for an investment
      case 'Transfer':
        a.balance -= r.Amount;
        if (r['To Account']) touch(r['To Account'], r.DateISO).balance += r.Amount;
        break;
      case 'Owed': a.balance -= r.Amount; break; // you paid for or lent to a friend: money left your account
      case 'Owes': a.balance += r.Amount; break; // a friend paid for or lent to you: money came in
      default: break;                            // Settled moves no money
    }
  });
  return Object.values(acc);
}

// Balance of one account after each of its rows, oldest first (same rules as accountBalances).
// Rows on the same day keep their sheet order. Returns a Map from row to balance.
export function runningBalances(records, name) {
  const out = new Map();
  let balance = 0;
  records.map((r, i) => [r, i])
    .filter(([r]) => r['Account Name'] === name || (typeOf(r) === 'Transfer' && r['To Account'] === name))
    .sort(([a, i], [b, j]) => (a.DateISO < b.DateISO ? -1 : a.DateISO > b.DateISO ? 1 : i - j))
    .forEach(([r]) => {
      if (r['Account Name'] === name) {
        const t = typeOf(r);
        if (t === 'Credit' || t === 'Owes') balance += r.Amount;
        else if (t === 'Debit' || t === 'Invest' || t === 'Transfer' || t === 'Owed') balance -= r.Amount;
      }
      if (typeOf(r) === 'Transfer' && r['To Account'] === name) balance += r.Amount;
      out.set(r, balance);
    });
  return out;
}

export function friendBalances(records) {
  const map = {};
  records.filter(r => FRIEND_TYPES.has(typeOf(r)) && r.Name).forEach(r => {
    if (!(r.Name in map)) map[r.Name] = 0;
    // Same direction as the account: money you paid out (Owed) is owed back to you, money you received (Owes) you owe.
    // That way paying for a friend moves value from your account to "friends", and net worth does not change.
    if (typeOf(r) === 'Owed') map[r.Name] += r.Amount;      // the friend owes you
    else if (typeOf(r) === 'Owes') map[r.Name] -= r.Amount; // you owe the friend
  });
  return Object.entries(map)
    .map(([name, balance]) => ({ name, balance, status: balance > 0 ? 'owes-you' : balance < 0 ? 'you-owe' : 'settled' }))
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
}

// Everything ever put into investments, by category, from every row (filters do not apply).
// It is the amount put in, not today's market value; Opening Balance rows count as holdings you already had.
export function investmentHoldings(records) {
  const map = {};
  records.filter(r => typeOf(r) === 'Invest').forEach(r => {
    const c = isOpeningBalance(r) ? 'Held before tracking' : (r.Category || 'Uncategorised');
    map[c] = (map[c] || 0) + r.Amount;
  });
  const items = Object.entries(map).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
  return { total: items.reduce((s, i) => s + i.value, 0), items };
}

// total leaves investments out; totalWithInvested adds what has been put into them
export function netWorth(balances, creditAccounts, friendsNet, invested = 0) {
  const isCredit = (a) => creditAccounts.includes(a.name);
  const bank = balances.filter(a => !isCredit(a)).sort((a, b) => b.balance - a.balance);
  const credit = balances.filter(isCredit).sort((a, b) => a.balance - b.balance);
  const cash = bank.reduce((s, a) => s + a.balance, 0);
  const creditNet = credit.reduce((s, a) => s + a.balance, 0); // negative = owed to the card
  const total = cash + creditNet + friendsNet;
  return { bank, credit, cash, dues: Math.max(0, -creditNet), creditNet, friendsNet, invested, total, totalWithInvested: total + invested };
}

export function daysSince(iso, today) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((start - new Date(y, m - 1, d)) / 86400000);
}

// ── net worth over time ──────────────────────────────────────────────────────
// How much one row changes net worth, without and with investments. Same rules as accountBalances,
// friendBalances and investmentHoldings: every account counts (cards are negative balances), money moved
// between your accounts or to a friend changes nothing, and Invest moves value from an account into investments.
function worthDelta(r) {
  const t = typeOf(r);
  let without = 0;
  if (r['Account Name']) {
    if (t === 'Credit' || t === 'Owes') without += r.Amount;
    else if (t === 'Debit' || t === 'Invest' || t === 'Owed') without -= r.Amount;
    else if (t === 'Transfer' && !r['To Account']) without -= r.Amount; // to an account not in the sheet
  }
  if (r.Name && t === 'Owed') without += r.Amount;
  if (r.Name && t === 'Owes') without -= r.Amount;
  return { without, invested: t === 'Invest' ? r.Amount : 0 };
}

// Net worth at the end of each week (weeks end on Sunday) or month, from the first entry up to `today`.
// The last point is today, inside the current week or month. Filters do not apply, as for the Net worth card.
export function netWorthTimeline(records, today, step = 'month') {
  const rows = records.filter(r => r.DateISO).sort((a, b) => (a.DateISO < b.DateISO ? -1 : a.DateISO > b.DateISO ? 1 : 0));
  if (!rows.length) return [];
  const [y, m, d] = rows[0].DateISO.split('-').map(Number);
  const todayIso = isoDate(today);
  const ends = [];
  if (step === 'week') {
    const end = new Date(y, m - 1, d + ((7 - new Date(y, m - 1, d).getDay()) % 7)); // the Sunday on or after the first entry
    for (; isoDate(end) < todayIso; end.setDate(end.getDate() + 7)) ends.push(isoDate(end));
  } else {
    for (let i = 0; ; i++) {
      const end = isoDate(new Date(y, m - 1 + i + 1, 0)); // last day of the month
      if (end >= todayIso) break;
      ends.push(end);
    }
  }
  ends.push(todayIso);

  let without = 0;
  let invested = 0;
  let i = 0;
  return ends.map(end => {
    for (; i < rows.length && rows[i].DateISO <= end; i++) {
      const dlt = worthDelta(rows[i]);
      without += dlt.without;
      invested += dlt.invested;
    }
    const [ey, em, ed] = end.split('-').map(Number);
    const label = step === 'week' ? `${ed} ${MONTH_NAMES[em - 1]} ’${String(ey).slice(2)}` : monthShort(end.slice(0, 7));
    return { key: end, label, 'With investments': without + invested, 'Without investments': without };
  });
}

// ── this month in context ────────────────────────────────────────────────────
const dayOf = (r) => Number(r.DateISO.slice(8, 10));
const prevMonthKeys = (today, n) => Array.from({ length: n }, (_, i) => monthKeyOf(new Date(today.getFullYear(), today.getMonth() - 1 - i, 1)));

// Spending added up day by day: this month up to today, last month in full, and an even budget line
export function monthPace(records, today, budget) {
  const key = monthKeyOf(today);
  const [prevKey] = prevMonthKeys(today, 1);
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const prevDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
  const daily = (k) => {
    const out = {};
    records.filter(r => r.MonthKey === k && isSpending(r)).forEach(r => { out[dayOf(r)] = (out[dayOf(r)] || 0) + r.Amount; });
    return out;
  };
  const cur = daily(key);
  const prev = daily(prevKey);
  const hasPrev = Object.keys(prev).length > 0;
  let c = 0;
  let p = 0;
  return Array.from({ length: Math.max(days, prevDays) }, (_, i) => {
    const d = i + 1;
    c += cur[d] || 0;
    p += prev[d] || 0;
    const point = { key: d, label: String(d) };
    if (d <= today.getDate()) point['This month'] = c;
    if (hasPrev && d <= prevDays) point['Last month'] = p;
    if (budget > 0 && d <= days) point.Budget = Math.round((budget * d) / days);
    return point;
  });
}

// Spending per category so far this month, against the same days of the last 3 months that have entries.
// Comparing the same days keeps a half-finished month fair.
export function categoryPace(records, today, limit = 6) {
  const day = today.getDate();
  const key = monthKeyOf(today);
  const known = new Set(records.map(r => r.MonthKey));
  const prev = prevMonthKeys(today, 3).filter(k => known.has(k));
  const cur = {};
  const past = {};
  records.filter(r => isSpending(r) && dayOf(r) <= day).forEach(r => {
    const c = r.Category || 'Uncategorised';
    if (r.MonthKey === key) cur[c] = (cur[c] || 0) + r.Amount;
    else if (prev.includes(r.MonthKey)) past[c] = (past[c] || 0) + r.Amount;
  });
  const items = Object.entries(cur).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, value]) => {
    const usual = prev.length ? (past[name] || 0) / prev.length : null;
    return { name, value, usual, change: usual ? (value - usual) / usual : null };
  });
  return { months: prev.length, items };
}

// Average monthly spending over the last 3 complete months that have entries (0 when there are none)
export function averageMonthlySpending(records, today) {
  const known = new Set(records.map(r => r.MonthKey));
  const prev = prevMonthKeys(today, 3).filter(k => known.has(k));
  if (!prev.length) return 0;
  return sum(records.filter(r => prev.includes(r.MonthKey) && isSpending(r))) / prev.length;
}
