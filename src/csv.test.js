import { render, screen, fireEvent } from '@testing-library/react';
import TransactionsTab from './components/tabs/TransactionsTab';
import { csvCell } from './utils/csv';

describe('csvCell', () => {
  test.each([
    ['=1+1', "'=1+1"],
    ['+1', "'+1"],
    ['-5', "'-5"], // typed as text, so it stays text
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\t=1+1', "'\t=1+1"],
    ['\r=1+1', '"\'\r=1+1"'],
    ['\n=1+1', '"\'\n=1+1"'],
    ['=HYPERLINK("https://example.com","x")', '"\'=HYPERLINK(""https://example.com"",""x"")"'],
  ])('text that could run as a formula is defused: %j', (value, cell) => expect(csvCell(value)).toBe(cell));

  test.each([
    [-1250.5, '-1250.5'], [0, '0'],
    ['Lunch - paid = yes', 'Lunch - paid = yes'], ['2026-12-01', '2026-12-01'], ['', ''], [undefined, ''], [null, ''],
    ['Tea, coffee', '"Tea, coffee"'], ['the "good" one', '"the ""good"" one"'], ['two\nlines', '"two\nlines"'], ['two\rlines', '"two\rlines"'],
  ])('numbers and ordinary text keep their value: %j', (value, cell) => expect(csvCell(value)).toBe(cell));
});

test('Export CSV defuses text in every column and keeps the amount a number', async () => {
  const { createObjectURL, revokeObjectURL } = URL;
  let blob;
  URL.createObjectURL = (b) => { blob = b; return 'blob:test'; };
  URL.revokeObjectURL = () => {};
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    render(<TransactionsTab onDrill={() => {}} filtered={[{
      DateISO: '2026-12-01', Description: '=1+1', Name: '@friend', Amount: -250, 'Transaction Type': '+type',
      Category: '-category', 'Account Name': '=account', 'To Account': '+to',
    }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    const text = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsText(blob);
    });
    expect(text.split('\n')).toEqual([
      'Date,Description,Name,Amount,Transaction Type,Category,Account Name,To Account',
      "2026-12-01,'=1+1,'@friend,-250,'+type,'-category,'=account,'+to",
    ]);
  } finally {
    click.mockRestore();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
  }
});
