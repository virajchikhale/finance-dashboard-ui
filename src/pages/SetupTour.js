import React, { useEffect, useRef, useState } from 'react';
import { Link, navigate } from '../router';
import { store, saveSheetUrl, loadSheetUrl, TOUR_KEY } from '../utils/storage';
import { checkDashboardLink } from '../utils/connect';
import { copyText } from '../utils/clipboard';
import '@fontsource-variable/fraunces';
import Icon from '../components/Icon';
import { Coin } from './Money';
import { InkButton, InkAction } from './Ink';
import { ThemeToggle } from '../theme';
import './money.css';
import './setup.css';

const REPO = 'https://github.com/virajchikhale/finance-dashboard-ui';
const PROGRESS_KEY = 'setupProgress';

export const STEPS = [
  { id: 'sheet', title: 'Make a Google Sheet', time: '1 min' },
  { id: 'script', title: 'Add the script', time: '3 min' },
  { id: 'run', title: 'Run setup', time: '2 min' },
  { id: 'deploy', title: 'Deploy it', time: '2 min' },
  { id: 'connect', title: 'Connect the dashboard', time: '1 min' },
  { id: 'phone', title: 'Add from iPhone', time: 'optional' },
];

const loadProgress = () => {
  try {
    const p = JSON.parse(store.get(PROGRESS_KEY));
    if (p && Number.isInteger(p.step) && Array.isArray(p.done)) {
      return { step: Math.min(Math.max(p.step, 0), STEPS.length - 1), done: p.done.filter(id => STEPS.some(s => s.id === id)) };
    }
  } catch { /* start fresh */ }
  return { step: 0, done: [] };
};

// A menu path such as Extensions → Apps Script, shown like keys
const Path = ({ children }) => (
  <span className="st-path">
    {String(children).split('→').map((part, i) => (
      <React.Fragment key={i}>{i > 0 && <span className="st-arrow" aria-hidden="true">→</span>}<b>{part.trim()}</b></React.Fragment>
    ))}
  </span>
);

const CopyButton = ({ text, label = 'Copy', disabled }) => {
  const [state, setState] = useState('idle');
  useEffect(() => {
    if (state === 'idle') return undefined;
    const t = setTimeout(() => setState('idle'), 1600);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <InkAction ghost={state !== 'done'} disabled={disabled}
      onClick={async () => setState((await copyText(text)) ? 'done' : 'failed')}>
      {state === 'done' ? 'Copied' : state === 'failed' ? 'Press Ctrl+C' : label}
    </InkAction>
  );
};

// One Apps Script file, fetched from the copy bundled with this build (scripts/copy-apps-script.js)
const ScriptFile = ({ name, where }) => {
  const [text, setText] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(() => fetch(`/apps-script/${name}.txt`))
      .then(r => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(t => { if (live) setText(t); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [name]);
  const lines = text ? text.split('\n').length : 0;
  return (
    <div className="st-file">
      <div className="st-file-head">
        <div>
          <div className="st-file-name"><Icon name="file" className="icon" />{name}</div>
          <div className="st-file-where">{where}</div>
        </div>
        {failed
          ? <InkButton ghost href={`${REPO}/blob/main/apps-script/${name}`} target="_blank" rel="noopener noreferrer">Open on GitHub</InkButton>
          : <CopyButton text={text || ''} label={text ? `Copy ${lines} lines` : 'Loading…'} disabled={!text} />}
      </div>
      {text && (
        <details className="st-code">
          <summary>Show the code</summary>
          <pre><code>{text}</code></pre>
        </details>
      )}
    </div>
  );
};

const ConnectStep = ({ onConnected }) => {
  const [link, setLink] = useState('');
  const [state, setState] = useState({ status: 'idle' });
  const inputRef = useRef(null);
  useEffect(() => { inputRef.current?.focus(); }, []);

  const test = async (e) => {
    e.preventDefault();
    setState({ status: 'checking' });
    const result = await checkDashboardLink(link);
    setState(result.ok ? { status: 'ok', ...result } : { status: 'error', ...result });
  };

  return (
    <>
      <p>In your sheet, open <Path>pai² → Connection details</Path> and press <b>Copy</b> next to the <b>Dashboard link</b>. Paste it here.</p>
      <form className="st-connect" onSubmit={test}>
        <label className="field">
          <span className="field-label">Dashboard link</span>
          <input ref={inputRef} className={`input${state.status === 'error' ? ' invalid' : ''}`} type="url" value={link}
            onChange={e => { setLink(e.target.value); if (state.status !== 'checking') setState({ status: 'idle' }); }}
            placeholder="https://script.google.com/macros/s/…/exec?key=…" autoComplete="off" spellCheck="false"
            aria-invalid={state.status === 'error'} aria-describedby="connect-status" />
        </label>
        <InkAction type="submit" arrow="→" disabled={!link.trim() || state.status === 'checking'}>
          {state.status === 'checking' ? 'Checking…' : 'Test connection'}
        </InkAction>
      </form>
      <div id="connect-status" aria-live="polite">
        {state.status === 'error' && <div className="st-note st-note-bad"><span className="x-label">■ Not yet</span>{state.message}</div>}
        {state.status === 'ok' && (
          <div className="st-note st-note-ok">
            <span className="x-label">■ Connected</span>
            <b>Connected.</b> Your sheet has {state.records} {state.records === 1 ? 'entry' : 'entries'}
            {state.records ? '' : ': add a few and they will show up'}.
            <div style={{ marginTop: 14 }}>
              <InkAction light arrow="→" onClick={() => onConnected(state.url)}>Open my dashboard</InkAction>
            </div>
          </div>
        )}
      </div>
      <p className="st-small">The link is saved only in this browser and sent only to Google. Use the same link on your phone or another computer.</p>
    </>
  );
};

const StepBody = ({ id, onConnected }) => {
  switch (id) {
    case 'sheet':
      return (
        <>
          <p>Your spreadsheet is the database: every entry is a plain row you can see, edit and keep.</p>
          <ol className="st-list">
            <li>Create a new, empty spreadsheet. Any name works, for example <i>pai²</i>.</li>
            <li>Leave it open in that tab. You do not need to add anything: the script builds the tabs for you.</li>
          </ol>
          <InkButton href="https://sheets.new" target="_blank" rel="noopener noreferrer">Create a sheet</InkButton>
          <p className="st-small">Already tracking money in a sheet? Use a copy of it. Setup adds the tabs it needs and leaves the others alone.</p>
        </>
      );
    case 'script':
      return (
        <>
          <p>In your sheet, open <Path>Extensions → Apps Script</Path>. A code editor opens in a new tab. Add these three files:</p>
          <ScriptFile name="Code.gs" where="Select everything in Code.gs and replace it with this." />
          <ScriptFile name="Connection.html" where={<>Click <b>+</b> next to <i>Files</i> → <b>HTML</b>, name it <b>Connection</b>, and replace its contents.</>} />
          <ScriptFile name="appsscript.json" where={<>In <Path>Project Settings</Path> (gear icon) tick <b>Show "appsscript.json" manifest file</b>. Back in the editor, replace its contents.</>} />
          <p className="st-small">Then save with Ctrl+S (⌘S on a Mac). Not in India? Change <code>timeZone</code> in appsscript.json to yours, e.g. <code>Europe/London</code>.</p>
        </>
      );
    case 'run':
      return (
        <>
          <p>One run creates your tabs and two private keys.</p>
          <ol className="st-list">
            <li>In the editor toolbar, choose <b>setup</b> in the function list, then click <b>Run</b>.</li>
            <li>Google asks for permission: <b>Review permissions</b> → pick your account.</li>
            <li>You will see <i>"Google hasn't verified this app"</i>. That is expected for your own script: click <b>Advanced</b> → <b>Go to … (unsafe)</b> → <b>Allow</b>.</li>
            <li>Switch back to the sheet and <b>reload it</b>. You now have <i>Records</i>, <i>Dropdowns</i>, <i>Instalments</i> and <i>Setup</i> tabs, and a <b>pai²</b> menu.</li>
          </ol>
          <div className="st-note">
            <span className="x-label">■ What you are allowing</span> the script can read and change <i>this one spreadsheet</i> and show its own dialog in it. It cannot open your other files, email or anything else in your account.
          </div>
        </>
      );
    case 'deploy':
      return (
        <>
          <p>This gives your script a private web address the dashboard can talk to.</p>
          <ol className="st-list">
            <li>In the editor: <Path>Deploy → New deployment</Path>. Click the gear next to <i>Select type</i> and choose <b>Web app</b>.</li>
            <li>Set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>, then <b>Deploy</b>.</li>
            <li>Copy the <b>Web app URL</b> (it ends in <code>/exec</code>).</li>
            <li>In the sheet: <Path>pai² → Connection details</Path>, paste the URL and click <b>Save</b>.</li>
          </ol>
          <div className="st-note">
            <span className="x-label">■ “Anyone” sounds open. It is not.</span> Anyone can reach the address, and every request without your key is refused. Your keys never leave your sheet's dialog unless you copy them.
          </div>
        </>
      );
    case 'connect':
      return <ConnectStep onConnected={onConnected} />;
    case 'phone':
      return (
        <>
          <p>Log an expense in about five seconds with an Apple Shortcut: amount, category, account, done. It goes straight into your sheet.</p>
          <ol className="st-list">
            <li>Install the <b>Add Expense</b> Shortcut on your iPhone.</li>
            <li>Run it once. It asks for your <b>Shortcut link</b>: copy it from <Path>pai² → Connection details</Path> and paste it. It is checked, then remembered.</li>
            <li>Link stops working, say after new keys? The Shortcut tells you and asks for the new one. No editing the Shortcut.</li>
          </ol>
          <InkButton ghost href={`${REPO}/blob/main/docs/shortcut.md`} target="_blank" rel="noopener noreferrer">Shortcut guide</InkButton>
          <p className="st-small">No iPhone? Type rows straight into the Records tab: the dashboard reads them the same way.</p>
        </>
      );
    default:
      return null;
  }
};

const SetupTour = () => {
  const [{ step, done }, setProgress] = useState(loadProgress);
  const headingRef = useRef(null);
  const connected = Boolean(loadSheetUrl());
  const current = STEPS[step];
  const isConnect = current.id === 'connect';

  useEffect(() => { store.set(PROGRESS_KEY, JSON.stringify({ step, done })); }, [step, done]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const go = (n) => setProgress(p => ({ ...p, step: n }));
  const finishStep = () => setProgress(p => ({
    step: Math.min(p.step + 1, STEPS.length - 1),
    done: p.done.includes(current.id) ? p.done : [...p.done, current.id],
  }));

  const onConnected = (url) => {
    saveSheetUrl(url);
    store.set(TOUR_KEY, 'pending'); // the dashboard offers its tour once
    setProgress(p => ({ step: STEPS.length - 1, done: [...new Set([...p.done, 'connect'])] }));
    navigate('/app');
  };

  const pct = Math.round((done.length / STEPS.length) * 100);
  return (
    <div className="x st">
      <header className="st-top">
        <Link className="st-brand" to="/" aria-label="pai² home"><span className="wordmark">pai²</span></Link>
        <div className="st-top-right">
          {connected
            ? <InkButton to="/app" arrow="→">Open dashboard</InkButton>
            : <span className="x-label">■ About 10 minutes · ₹0</span>}
          <ThemeToggle className="x-theme" />
        </div>
      </header>

      <div className="st-layout">
        {/* the steps, printed as a receipt */}
        <nav className="st-rail" aria-label="Setup steps">
          <div className="x-receipt st-receipt">
            <div className="x-receipt-head"><b>SETUP</b><span>{done.length}/{STEPS.length} DONE</span></div>
            <div className="x-receipt-rule" />
            <ol>
              {STEPS.map((s, i) => {
                const isDone = done.includes(s.id);
                return (
                  <li key={s.id}>
                    <button type="button" className="st-step" aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
                      <span className="st-step-n" aria-hidden="true">{isDone ? '✓' : String(i + 1).padStart(2, '0')}</span>
                      <span className="st-step-title">{s.title}</span>
                      <span className="st-step-time">{isDone ? 'DONE' : s.time.toUpperCase()}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="x-receipt-rule" />
            <div className="x-receipt-line x-receipt-total"><span>TOTAL</span><span>~10 MIN</span></div>
            <div className="st-meter" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
            <div className="x-receipt-foot">COST: ₹0 · NO SIGN-UP</div>
            {done.includes('connect') && <div className="x-stamp st-stamp">Paid in full</div>}
          </div>
          <Coin size={58} className="st-coin" />
        </nav>

        <main className="st-main">
          <div className="st-card">
            <div className="st-num" aria-hidden="true">{String(step + 1).padStart(2, '0')}</div>
            <p className="x-label st-kicker">■ Step {step + 1} of {STEPS.length} · {current.time}</p>
            <h1 className="x-display st-title" ref={headingRef} tabIndex={-1}>{current.title}</h1>
            <div className="x-rule" />
            <div className="st-body">
              <StepBody id={current.id} onConnected={onConnected} />
            </div>
            <div className="st-nav">
              {step > 0 ? <InkAction ghost onClick={() => go(step - 1)}>Back</InkAction> : <span />}
              {current.id !== 'phone'
                ? !isConnect && <InkAction arrow="→" onClick={finishStep}>Done, next step</InkAction>
                : connected
                  ? <InkButton to="/app" arrow="→" onClick={() => setProgress(p => ({ ...p, done: [...new Set([...p.done, 'phone'])] }))}>Go to my dashboard</InkButton>
                  : <InkAction arrow="→" onClick={() => go(STEPS.findIndex(s => s.id === 'connect'))}>Connect the dashboard</InkAction>}
            </div>
          </div>
          <p className="st-help">Stuck? <a href={`${REPO}/blob/main/docs/troubleshooting.md`} target="_blank" rel="noopener noreferrer">Troubleshooting</a> covers the usual errors.</p>
        </main>
      </div>
    </div>
  );
};

export default SetupTour;
