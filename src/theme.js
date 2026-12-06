import React, { useEffect, useState, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { store } from './utils/storage';
import Icon from './components/Icon';

// Light / dark. With no saved choice the system setting decides (CSS handles that through
// prefers-color-scheme); a saved choice is written to <html data-theme>, which the CSS also reads.
const KEY = 'theme';
const EVENT = 'app:themechange';
const systemDark = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export const savedTheme = () => { const t = store.get(KEY); return t === 'light' || t === 'dark' ? t : null; };
export const currentTheme = () => savedTheme() || (systemDark() ? 'dark' : 'light');

const BAR = { light: '#f1eee9', dark: '#0b0b0b' }; // browser bar colour (meta theme-color)

export const applySavedTheme = () => {
  const t = savedTheme();
  if (t) document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  // A chosen theme overrides the light/dark pair in index.html
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.content = t ? BAR[t] : (m.media.includes('dark') ? BAR.dark : BAR.light);
  });
};

export const setTheme = (t) => {
  store.set(KEY, t);
  applySavedTheme();
  window.dispatchEvent(new Event(EVENT));
};

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Switches theme with a circle of the new theme growing out of (x, y), usually the toggle button.
// Browsers without View Transitions fade the colours instead (html.theme-fade in index.css).
export const switchTheme = (t, x = window.innerWidth / 2, y = 0) => {
  const root = document.documentElement;
  if (reducedMotion()) { setTheme(t); return; }
  if (document.startViewTransition) {
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.style.setProperty('--tx', `${x}px`);
    root.style.setProperty('--ty', `${y}px`);
    root.style.setProperty('--tr', `${Math.ceil(r)}px`);
    // flushSync: React (and the charts) must repaint inside the transition, not after it
    document.startViewTransition(() => flushSync(() => setTheme(t)));
    return;
  }
  root.classList.add('theme-fade');
  setTheme(t);
  setTimeout(() => root.classList.remove('theme-fade'), 450);
};

// Re-renders when the theme changes, by toggle or by the system
const useThemeChange = (fn) => {
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', fn);
    window.addEventListener(EVENT, fn);
    return () => { mq?.removeEventListener?.('change', fn); window.removeEventListener(EVENT, fn); };
  }, [fn]);
};

export function useTheme() {
  const [theme, setState] = useState(currentTheme);
  const update = useCallback(() => setState(currentTheme()), []);
  useThemeChange(update);
  const toggle = useCallback((e) => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    const box = e?.currentTarget?.getBoundingClientRect?.();
    if (box && box.width) switchTheme(next, box.left + box.width / 2, box.top + box.height / 2);
    else switchTheme(next);
  }, []);
  return [theme, toggle];
}

export const ThemeToggle = ({ className = 'btn btn-ghost' }) => {
  const [theme, toggle] = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" className={className} onClick={toggle} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
};

// Recharts draws SVG attributes, which cannot use CSS variables, so the chart colours are read
// from the tokens in index.css and re-read whenever the theme changes.
const readColors = () => {
  const style = typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const v = (name, fallback) => (style && style.getPropertyValue(name).trim()) || fallback;
  return {
    series1: v('--series-1', '#0b0b0b'),
    series2: v('--series-2', '#9a958c'),
    series3: v('--series-3', '#1e6b34'),
    grid: v('--grid', '#e3dfd7'),
    axis: v('--axis', '#c9c4ba'),
    axisText: v('--axis-text', '#8a857c'),
    surface: v('--surface', '#fbfaf7'),
  };
};

export function useChartColors() {
  const [colors, setColors] = useState(readColors);
  const update = useCallback(() => setColors(readColors()), []);
  useThemeChange(update);
  return colors;
}
