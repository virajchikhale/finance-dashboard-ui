import React, { useEffect, useRef } from 'react';
import '@fontsource-variable/fraunces';
import { Link } from '../router';
import { loadSheetUrl } from '../utils/storage';
import { Coin, Note, Receipt } from './Money';
import { InkButton } from './Ink';
import { ThemeToggle, useTheme } from '../theme';
import './money.css';
import './landing.css';

const REPO = 'https://github.com/virajchikhale/finance-dashboard-ui';

// Fades blocks in as they scroll into view. Without IntersectionObserver (old browsers, tests) everything shows at once.
const useReveal = () => {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const items = root.querySelectorAll('.x-rv');
    if (typeof IntersectionObserver === 'undefined') { items.forEach(el => el.classList.add('x-in')); return undefined; }
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('x-in'); io.unobserve(e.target); }
    }), { threshold: 0.15 });
    items.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);
  return ref;
};

const TICKER = [
  ['▼', 'Groceries', '₹1,240'], ['▲', 'Salary', '₹85,000'], ['▼', 'Eating out', '₹860'], ['▼', 'Metro', '₹60'],
  ['⇄', 'Bank → Cash', '₹10,000'], ['▼', 'Rent', '₹22,000'], ['●', 'Alex owes you', '₹1,200'], ['▼', 'Coffee', '₹180'],
  ['▼', 'Card bill', '₹15,000'], ['◆', 'SIP', '₹5,000'], ['▲', 'Refund', '₹499'], ['▼', 'Cab', '₹320'], ['●', 'You owe Sam', '₹1,500'],
  ['■', 'One pai', '₹0.0052'],
];

const STORY = ['Salary in.', 'Rent out.', 'Card bill, somewhere.', 'Coffee. Coffee. Cab.', 'Then the month is over.'];

const FEATURES = [
  ['Budget and projection', "This month's spending, your daily average, and where the month will end against your budget."],
  ['Where the money went', 'A Spending page with nothing else on it: by category, by account and by month. Moving money between your own accounts is never spending.'],
  ['Savings and investments', 'SIPs, FDs and PPF are their own type, never spending. Insights shows income, what you invested and your savings rate, with and without investments.'],
  ['Net worth that counts card dues', 'Bank and cash, minus what you owe on credit cards, plus what friends owe you. Shown with and without what you have invested.'],
  ['Friends and splits', 'Who paid for what, each friend’s balance, and a clean settle-up when you are square.'],
  ['Fixed commitments', 'Insurance and subscriptions spread into a monthly figure, so a yearly bill never ambushes you.'],
  ['Any screen', 'Built for the phone in your hand first. Light or dark, it follows your system.'],
];

const PRIVACY = [
  ['Your data stays in your sheet', 'No backend, no account. Your browser talks to your own Apps Script and nothing else.'],
  ['Two keys, two jobs', 'The dashboard’s key reads but cannot write. The Shortcut’s key writes but cannot read.'],
  ['The script sees one file', 'It can open only the spreadsheet it lives in. Nothing else in your Drive.'],
  ['Keys never sit in a cell', 'They show only in a dialog, so sharing the sheet view-only does not share them.'],
];

const Landing = () => {
  const ref = useReveal();
  const [theme] = useTheme();
  const connected = Boolean(loadSheetUrl());
  const primary = connected
    ? <InkButton to="/app">Open your dashboard</InkButton>
    : <InkButton to="/setup">Start the guided setup</InkButton>;

  return (
    <div className="x lp" ref={ref}>
      <header className="lp-top">
        <div className="lp-wrap lp-top-row">
          <Link className="lp-brand" to="/" aria-label="pai² home"><span className="wordmark">pai²</span></Link>
          <nav className="lp-nav" aria-label="Page">
            <a className="x-tag" href="#how"><span className="x-sq" aria-hidden="true" />How</a>
            <a className="x-tag" href="#privacy"><span className="x-sq" aria-hidden="true" />Privacy</a>
            {connected
              ? <Link className="x-tag" to="/app"><span className="x-sq" aria-hidden="true" />Dashboard</Link>
              : <Link className="x-tag" to="/setup"><span className="x-sq" aria-hidden="true" />Get started</Link>}
            <ThemeToggle className="x-theme" />
          </nav>
        </div>
      </header>

      <main>
        {/* hero: drifting money, a giant question and this month's receipt */}
        <section className="lp-hero">
          <div className="lp-drift" aria-hidden="true">
            <Coin size={92} className="lp-f lp-f1" />
            <Note width={190} className="lp-f lp-f2" />
            <Coin size={54} className="lp-f lp-f3" />
            <Note width={130} className="lp-f lp-f4" />
            <Coin size={70} className="lp-f lp-f5" />
          </div>
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="x-label">■ pai² · a finance dashboard for your Google Sheet</p>
              <h1 className="x-display lp-h1">Where did it all go?</h1>
            </div>
            <Receipt
              className="lp-hero-receipt"
              lines={[['SALARY', 85000, 'in'], ['RENT', 22000], ['GROCERIES', 9840], ['EATING OUT', 6215], ['CABS & METRO', 2890], ['SHOPPING', 7110], ['COFFEE ×23', 4140]]}
              total={['SPENT', 52195]}
              stamp="Over budget"
            />
          </div>
          <div className="lp-wrap">
            <div className="x-rule" />
            <div className="lp-hero-foot">
              <p className="lp-lede">Log an expense from your iPhone in five seconds. See what you spent, what you saved and invested, your real net worth and who owes whom. Your sheet is the database, so your money data never leaves your Google account.</p>
              <div className="lp-actions">
                {primary}
                <InkButton href="#how" ghost arrow={null}>How it works</InkButton>
              </div>
            </div>
          </div>
        </section>

        {/* ticker of transactions */}
        <div className="lp-ticker" aria-label="Example transactions">
          <div className="lp-ticker-track">
            {[0, 1].map(copy => (
              <div className="lp-ticker-set" key={copy} aria-hidden={copy === 1 ? 'true' : undefined}>
                {TICKER.map(([sym, label, amt]) => (
                  <span className="lp-tick" key={label}><b>{sym}</b> {label} <i>{amt}</i></span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* the month, in short sentences, on black */}
        <section className="lp-story x-dark">
          <div className="x-ruler x-ruler-l" aria-hidden="true" />
          <div className="x-ruler x-ruler-r" aria-hidden="true" />
          <div className="lp-wrap">
            <p className="x-label">■ Every month</p>
            <ol className="lp-story-list">
              {STORY.map((line, i) => <li key={line} className="x-rv" style={{ transitionDelay: `${i * 60}ms` }}>{line}</li>)}
            </ol>
            <p className="lp-story-end x-rv">You need one honest number.</p>
          </div>
        </section>

        {/* the name, as a dictionary entry */}
        <section id="name" className="lp-section lp-name">
          <div className="lp-wrap">
            <p className="x-label">■ The name</p>
            <div className="lp-name-head">
              <h2 className="lp-name-word">pai²</h2>
              <p className="lp-name-say">
                <span className="lp-name-ipa">/paɪ · paɪ/</span>
                Say it twice, the way your nani did.
              </p>
            </div>
            <dl className="lp-dict">
              <div className="x-rv">
                <dt><b>pai</b> <span lang="hi">पाई · पै</span> <i>noun</i></dt>
                <dd>The smallest coin India ever minted: twelve to an anna, 192 to a rupee. Last struck in 1942, withdrawn in 1947. Worth about half a paisa, and never forgotten.</dd>
              </div>
              <div className="x-rv">
                <dt><b>pai-pai ka hisaab</b> <span lang="hi">पाई-पाई का हिसाब</span> <i>idiom</i></dt>
                <dd>An account of every last pai. Asked for by every Indian parent, at every month-end, since forever. Also: <span lang="mr">पै न पै</span>, in Marathi.</dd>
              </div>
              <div className="x-rv">
                <dt><b>pai²</b> <i>app</i></dt>
                <dd>Pai pai, written the way an engineer would. Every rupee you spend, down to the last pai, kept in your own Google Sheet.</dd>
              </div>
            </dl>
            <blockquote className="lp-quote x-rv">
              <p>“Pai-pai ka hisaab rakhna.”</p>
              <footer>Every Indian parent, ever. We just built the app for it.</footer>
            </blockquote>
          </div>
        </section>

        {/* the dashboard and what it shows, as a ledger */}
        <section className="lp-section">
          <div className="lp-wrap">
            <div className="lp-head">
              <p className="x-label">■ 01 · The dashboard</p>
              <h2 className="x-display lp-h2">One honest number.</h2>
            </div>
            <figure className="lp-shot x-rv">
              <picture>
                <source srcSet={`/landing/mobile-${theme}.png`} media="(max-width: 640px)" width="390" height="844" />
                <img src={`/landing/desktop-${theme}.png`} width="1440" height="1000" loading="lazy"
                  alt="The Insights page: net worth with and without investments, investments by category, account balances, income, spending and both savings rates." />
              </picture>
              <figcaption>Fig. 1: Insights, with made-up demo data.</figcaption>
            </figure>
            <ol className="lp-ledger">
              {FEATURES.map(([title, body], i) => (
                <li key={title} className="x-rv">
                  <span className="lp-ledger-n">{String(i + 1).padStart(2, '0')}</span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* how it works */}
        <section id="how" className="lp-section lp-how">
          <div className="lp-wrap">
            <div className="lp-head">
              <p className="x-label">■ 02 · How it works</p>
              <h2 className="x-display lp-h2">Three pieces. All yours.</h2>
            </div>
            <div className="lp-flow" role="img" aria-label="The iPhone Shortcut adds rows through your Apps Script, which reads and writes your Google Sheet. The dashboard reads through the same script.">
              <div className="lp-node x-rv"><span className="x-label">Write</span><b>iPhone Shortcut</b><span>Amount, category, account. Done.</span></div>
              <div className="lp-wire"><span>write key →</span></div>
              <div className="lp-node lp-node-ink x-rv"><span className="x-label">API</span><b>Apps Script</b><span>Runs in your Google account and checks every entry</span></div>
              <div className="lp-wire"><span>← rows →</span></div>
              <div className="lp-node x-rv"><span className="x-label">Store</span><b>Google Sheet</b><span>Plain rows you can edit, sort and keep forever</span></div>
            </div>
            <div className="lp-flow-read x-rv">
              <span className="lp-wire-v" aria-hidden="true">↑ read key</span>
              <div className="lp-node"><span className="x-label">Read</span><b>This dashboard</b><span>Runs in your browser and talks only to Google</span></div>
            </div>
          </div>
        </section>

        {/* setup, as a receipt */}
        <section id="setup" className="lp-section">
          <div className="lp-wrap lp-setup">
            <div>
              <div className="lp-head">
                <p className="x-label">■ 03 · Setup</p>
                <h2 className="x-display lp-h2">Ten minutes. No manual.</h2>
              </div>
              <p className="lp-copy">A guided setup with copy buttons for every file. It tests your connection before it saves anything, and tells you exactly what to fix if something is off.</p>
              <div className="lp-actions">{primary}</div>
            </div>
            <Receipt
              className="lp-setup-receipt x-rv"
              title="SETUP"
              lines={[['SHEET', '1 MIN'], ['SCRIPT', '3 MIN'], ['RUN SETUP', '2 MIN'], ['DEPLOY', '2 MIN'], ['CONNECT', '1 MIN'], ['IPHONE', 'OPTIONAL']]}
              total={['TOTAL', '~10 MIN']}
              stamp="₹0 to pay"
            />
          </div>
        </section>

        {/* privacy, on black */}
        <section id="privacy" className="lp-section x-dark">
          <div className="lp-wrap">
            <div className="lp-head">
              <p className="x-label">■ 04 · Privacy</p>
              <h2 className="x-display lp-h2">Nobody else’s business.</h2>
            </div>
            <ol className="lp-ledger lp-ledger-dark">
              {PRIVACY.map(([title, body], i) => (
                <li key={title} className="x-rv">
                  <span className="lp-ledger-n">{String(i + 1).padStart(2, '0')}</span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* close */}
        <section className="lp-end">
          <div className="lp-end-coins" aria-hidden="true">
            <Coin size={84} className="lp-c1" /><Coin size={60} className="lp-c2" /><Coin size={72} className="lp-c3" /><Note width={150} className="lp-c4" />
          </div>
          <div className="lp-wrap">
            <h2 className="x-display lp-h1 lp-end-title">Har pai ka hisaab.</h2>
            <div className="x-rule" />
            <div className="lp-hero-foot">
              <p className="lp-lede">Know where every rupee goes, down to the last pai. Free, no sign-up, and the code is on GitHub.</p>
              <div className="lp-actions">{primary}</div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-row">
          <span className="lp-foot-brand"><span className="wordmark">pai²</span><span className="x-label">Har pai ka hisaab</span></span>
          <nav className="lp-foot-links" aria-label="Footer">
            <Link to="/setup">Setup guide</Link>
            <a href={REPO} target="_blank" rel="noopener noreferrer">GitHub</a>
            <a href={`${REPO}/blob/main/docs/security.md`} target="_blank" rel="noopener noreferrer">Security</a>
            <a href={`${REPO}/blob/main/docs/troubleshooting.md`} target="_blank" rel="noopener noreferrer">Help</a>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
