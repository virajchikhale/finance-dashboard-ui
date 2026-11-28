import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';

// A short spotlight tour of the dashboard. Each step points at an element marked data-tour="<target>";
// steps whose element is not on screen (e.g. no data yet) are skipped.
export const TOUR_STEPS = [
  { target: 'month', title: 'This month at a glance', body: 'What you have spent so far, your daily average, and where the month will end against your budget.' },
  { target: 'worth', title: 'Your real net worth', body: 'Bank and cash, minus credit card dues, plus what friends owe you. It always counts every entry, whatever the filters say.' },
  { target: 'tabs', title: 'Three views', body: 'Overview for the big picture, Transactions to search every entry, Friends for who owes whom.' },
  { target: 'filters', title: 'Filters', body: 'Pick a period (this month, last 3 months…) or narrow down by type, account, category or text.' },
  { target: 'refresh', title: 'Refresh', body: 'Added something from your phone or the sheet? Refresh pulls in the latest rows.' },
  { target: 'settings', title: 'Settings', body: 'Set your monthly budget, mark which accounts are credit cards, or replay this tour.' },
];

const PAD = 6;
const CARD_W = 320;
const find = (target) => document.querySelector(`[data-tour="${target}"]`);

const DashboardTour = ({ onClose, steps = TOUR_STEPS }) => {
  // Looked up after mount: the dashboard sections render in the same pass as the tour
  const [available, setAvailable] = useState(null);
  useEffect(() => { setAvailable(steps.filter(s => find(s.target))); }, [steps]);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const nextRef = useRef(null);
  const step = available?.[i];
  const last = available ? i === available.length - 1 : false;

  const measure = useCallback(() => {
    const el = step && find(step.target);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step]);

  // Bring the element into view, then measure it once the scroll has settled
  useLayoutEffect(() => {
    const el = step && find(step.target);
    if (!el) return undefined;
    const r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > window.innerHeight) el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    measure();
    const t = setTimeout(measure, 350);
    return () => clearTimeout(t);
  }, [step, measure]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [measure]);

  const next = useCallback(() => (last ? onClose() : setI(n => n + 1)), [last, onClose]);
  const back = useCallback(() => setI(n => Math.max(0, n - 1)), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, back, onClose]);

  useEffect(() => { nextRef.current?.focus({ preventScroll: true }); }, [i]);

  useEffect(() => { if (available && !available.length) onClose(); }, [available, onClose]);
  if (!step) return null;

  // Card below the element when there is room, otherwise above; kept inside the window
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(CARD_W, vw - 24);
  let cardStyle = { width, left: 12, top: 80 };
  if (rect && rect.width) {
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), vw - width - 12);
    const below = rect.bottom + PAD + 12;
    cardStyle = below + 190 < vh
      ? { width, left, top: below }
      : { width, left, bottom: Math.max(12, vh - rect.top + PAD + 12) };
  }

  return (
    <div className="tour" role="presentation">
      {rect && rect.width ? (
        <div className="tour-spot" style={{
          top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2,
        }} />
      ) : <div className="tour-dim" />}
      <div className="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body" style={cardStyle}>
        <div className="tour-count">{i + 1} of {available.length}</div>
        <h2 id="tour-title" className="tour-title">{step.title}</h2>
        <p id="tour-body" className="tour-body">{step.body}</p>
        <div className="tour-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Skip</button>
          <span style={{ flex: 1 }} />
          {i > 0 && <button type="button" className="btn" onClick={back}>Back</button>}
          <button type="button" className="btn btn-primary" onClick={next} ref={nextRef}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
};

export default DashboardTour;
