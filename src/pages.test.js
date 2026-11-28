import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import Root from './Root';
import DashboardTour from './components/DashboardTour';
import { checkDashboardLink } from './utils/connect';
import { loadSheetUrl, store, TOUR_KEY } from './utils/storage';

const LINK = 'https://script.google.com/macros/s/AKfy123/exec?key=read-key';
const json = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
const goTo = (path) => window.history.pushState({}, '', path);

beforeEach(() => { localStorage.clear(); delete global.fetch; });

describe('routes', () => {
  test('/ shows the landing page with the guided setup as the main action', () => {
    goTo('/');
    render(<Root />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/where did it all go/i);
    expect(screen.getAllByRole('link', { name: /start the guided setup/i })[0]).toHaveAttribute('href', '/setup');
  });

  test('/ offers the dashboard instead once a sheet is connected', () => {
    store.set('sheetUrl', btoa('x')); // any stored value counts as connected
    goTo('/');
    render(<Root />);
    expect(screen.getAllByRole('link', { name: /open your dashboard/i })[0]).toHaveAttribute('href', '/app');
  });

  test('/app without a sheet goes to /setup', async () => {
    goTo('/app');
    render(<Root />);
    expect(await screen.findByRole('heading', { name: 'Make a Google Sheet' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/setup');
  });

  test('an unknown path shows a not-found page', () => {
    goTo('/nope');
    render(<Root />);
    expect(screen.getByText(/page not found/i)).toBeInTheDocument();
  });
});

describe('setup tour', () => {
  test('moves through the steps and remembers where you are', async () => {
    // no fetch here: the files cannot load, so each offers its GitHub link instead
    goTo('/setup');
    const { unmount } = render(<Root />);
    fireEvent.click(screen.getByRole('button', { name: /done, next step/i }));
    expect(screen.getByRole('heading', { name: 'Add the script' })).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: 'Open on GitHub' })).toHaveLength(3);
    unmount();
    render(<Root />);
    expect(screen.getByRole('heading', { name: 'Add the script' })).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: 'Open on GitHub' })).toHaveLength(3);
  });

  test('the script step offers each file with a copy button', async () => {
    global.fetch = jest.fn((u) => Promise.resolve({ ok: true, text: () => Promise.resolve(`// ${u}\nline 2`) }));
    store.set('setupProgress', JSON.stringify({ step: 1, done: ['sheet'] }));
    goTo('/setup');
    render(<Root />);
    expect(await screen.findAllByRole('button', { name: 'Copy 2 lines' })).toHaveLength(3);
    expect(global.fetch).toHaveBeenCalledWith('/apps-script/Code.gs.txt');
  });

  test('connect: explains a wrong key, then saves a working link and opens the dashboard with its tour', async () => {
    store.set('setupProgress', JSON.stringify({ step: 4, done: [] }));
    goTo('/setup');
    render(<Root />);
    const input = screen.getByLabelText('Dashboard link');

    global.fetch = jest.fn(() => json({ error: 'Unauthorized' }));
    fireEvent.change(input, { target: { value: LINK } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /test connection/i })); });
    expect(screen.getByText(/READ_KEY/)).toBeInTheDocument();
    expect(loadSheetUrl()).toBe('');

    global.fetch = jest.fn(() => json({ Records: [], Instalments: [] }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /test connection/i })); });
    expect(screen.getByText(/connected\./i)).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /open my dashboard/i })); });
    expect(window.location.pathname).toBe('/app');
    expect(loadSheetUrl()).toBe(LINK);
    expect(store.get(TOUR_KEY)).toBe('pending');
  });
});

describe('checkDashboardLink', () => {
  const kind = async (link, fetchImpl) => (await checkDashboardLink(link, fetchImpl)).kind;
  const never = () => { throw new Error('should not fetch'); };

  test('catches bad links before calling Google', async () => {
    expect(await kind('', never)).toBe('empty');
    expect(await kind('https://example.com/exec?key=x', never)).toBe('format');
    expect(await kind('https://script.google.com/macros/s/x/dev?key=x', never)).toBe('dev');
    expect(await kind('https://script.google.com/macros/s/x/exec', never)).toBe('nokey');
  });

  test('turns each answer into a specific problem', async () => {
    expect(await kind(LINK, () => Promise.reject(new TypeError('Failed to fetch')))).toBe('network');
    expect(await kind(LINK, () => Promise.resolve({ ok: false, status: 404 }))).toBe('http');
    expect(await kind(LINK, () => Promise.resolve({ ok: true, json: () => Promise.reject(new SyntaxError('x')) }))).toBe('notjson');
    expect(await kind(LINK, () => json({ error: 'Unauthorized' }))).toBe('key');
    expect(await kind(LINK, () => json({ error: 'Server not configured: set the READ_KEY…' }))).toBe('setup');
    expect(await kind(LINK, () => json({ Instalments: [] }))).toBe('norecords');
    expect(await checkDashboardLink(` ${LINK} `, () => json({ Records: [{}, {}] }))).toEqual({ ok: true, records: 2, url: LINK });
  });
});

describe('DashboardTour', () => {
  test('walks the steps whose element is on screen, skipping the rest', async () => {
    const onClose = jest.fn();
    render(
      <>
        <div data-tour="a" />
        <div data-tour="c" />
        <DashboardTour onClose={onClose} steps={[
          { target: 'a', title: 'First', body: '' },
          { target: 'b', title: 'Missing', body: '' },
          { target: 'c', title: 'Last', body: '' },
        ]} />
      </>,
    );
    expect(await screen.findByText('First')).toBeInTheDocument();
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Last')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });

  test('Escape closes it', async () => {
    const onClose = jest.fn();
    render(<><div data-tour="a" /><DashboardTour onClose={onClose} steps={[{ target: 'a', title: 'T', body: '' }]} /></>);
    await screen.findByText('T');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});

describe('theme toggle', () => {
  test('switches between light and dark, remembers the choice, and applies it to the page', () => {
    goTo('/');
    render(<Root />);
    const toggle = screen.getByRole('button', { name: /switch to dark mode/i }); // jsdom reports a light system
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(store.get('theme')).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: /switch to light mode/i }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
