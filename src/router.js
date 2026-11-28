// A tiny pushState router: three pages do not need a routing library.
// Hosting must serve index.html for unknown paths (nginx.conf: try_files; vercel.json: rewrites).
import { useEffect, useState } from 'react';

const EVENT = 'app:navigate';

export const navigate = (path, { replace = false } = {}) => {
  if (path === window.location.pathname + window.location.search) return;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  window.dispatchEvent(new Event(EVENT));
  window.scrollTo(0, 0);
};

export const usePath = () => {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener('popstate', update);
    window.addEventListener(EVENT, update);
    update(); // a child may have navigated during the first render, before this listener existed
    return () => { window.removeEventListener('popstate', update); window.removeEventListener(EVENT, update); };
  }, []);
  return path.replace(/\/+$/, '') || '/';
};

// An <a> that changes page without a reload; modified clicks (new tab etc.) behave as normal links
export const Link = ({ to, onClick, children, ...rest }) => (
  <a
    href={to}
    onClick={(e) => {
      onClick?.(e);
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(to);
    }}
    {...rest}
  >
    {children}
  </a>
);
