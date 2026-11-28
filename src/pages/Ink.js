import React from 'react';
import { Link } from '../router';

// Square-cornered buttons from the landing/setup design: ■ label block, optional arrow block.
const Inner = ({ children, arrow }) => (
  <>
    <span className="x-btn-label"><span className="x-sq" aria-hidden="true" />{children}</span>
    {arrow && <span className="x-btn-arrow" aria-hidden="true">{arrow}</span>}
  </>
);
const cls = (ghost, light, className) => ['x-btn', ghost && 'x-btn-ghost', light && 'x-btn-light', className].filter(Boolean).join(' ');

export const InkButton = ({ to, href, children, ghost, light, arrow = '↗', className, ...rest }) => (to
  ? <Link className={cls(ghost, light, className)} to={to} {...rest}><Inner arrow={arrow}>{children}</Inner></Link>
  : <a className={cls(ghost, light, className)} href={href} {...rest}><Inner arrow={arrow}>{children}</Inner></a>);

export const InkAction = ({ children, ghost, arrow, className, type = 'button', ...rest }) => (
  <button type={type} className={cls(ghost, false, className)} {...rest}><Inner arrow={arrow}>{children}</Inner></button>
);
