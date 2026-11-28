import React from 'react';

// Ink-line money illustrations for the landing and setup pages. Decorative: hidden from screen readers.

export const Coin = ({ size = 64, className = '', style }) => (
  <svg className={className} style={style} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <circle cx="32" cy="32" r="30" fill="var(--x-paper)" stroke="currentColor" strokeWidth="2" />
    <circle cx="32" cy="32" r="24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 3" />
    {/* ₹ drawn as strokes so it needs no font */}
    <path d="M24 21h16M24 27h16M24 21h5a6 6 0 0 1 0 12h-5l13 12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Note = ({ width = 150, className = '', style }) => (
  <svg className={className} style={style} width={width} height={width * 0.5} viewBox="0 0 150 75" aria-hidden="true" focusable="false">
    <rect x="1.5" y="1.5" width="147" height="72" rx="4" fill="var(--x-paper)" stroke="currentColor" strokeWidth="2" />
    <rect x="8" y="8" width="134" height="59" rx="2" fill="none" stroke="currentColor" strokeWidth="1" />
    <circle cx="75" cy="37.5" r="16" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M68 28h14M68 33h14M68 28h4a5 5 0 0 1 0 10h-4l11 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M16 18h22M16 24h14M112 51h22M120 57h14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <text x="17" y="60" fontFamily="ui-monospace, Menlo, monospace" fontSize="9" fill="currentColor">500</text>
    <text x="114" y="24" fontFamily="ui-monospace, Menlo, monospace" fontSize="9" fill="currentColor">500</text>
  </svg>
);

const inr = (n) => `₹${n.toLocaleString('en-IN')}`;

// A printed till receipt. `lines` are [label, amount] or [label, amount, 'in'] for money in.
export const Receipt = ({ title = 'NOVEMBER', lines, total, stamp, className = '' }) => (
  <div className={`x-receipt ${className}`} aria-hidden="true">
    <div className="x-receipt-head">
      <b>FINANCES</b>
      <span>{title}</span>
    </div>
    <div className="x-receipt-rule" />
    {lines.map(([label, amount, dir]) => (
      <div className="x-receipt-line" key={label}>
        <span>{label}</span>
        <span>{dir === 'in' ? '+' : ''}{typeof amount === 'number' ? inr(amount) : amount}</span>
      </div>
    ))}
    <div className="x-receipt-rule" />
    {total && (
      <div className="x-receipt-line x-receipt-total">
        <span>{total[0]}</span>
        <span>{typeof total[1] === 'number' ? inr(total[1]) : total[1]}</span>
      </div>
    )}
    <div className="x-receipt-barcode" />
    <div className="x-receipt-foot">THANK YOU · KEEP THIS RECEIPT</div>
    {stamp && <div className="x-stamp">{stamp}</div>}
  </div>
);
