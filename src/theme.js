import React, { useEffect, useState, useCallback } from 'react';
import { store } from './utils/storage';
import Icon from './components/Icon';

// Light / dark. With no saved choice the system setting decides (CSS handles that through
// prefers-color-scheme); a saved choice is written to <html data-theme>, which the CSS also reads.
const KEY = 'theme';
const EVENT = 'app:themechange';
const systemDark = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export const savedTheme = () => { const t = store.get(KEY); return t === 'light' || t === 'dark' ? t : null; };
export const currentTheme = () => savedTheme() || (systemDark() ? 'dark' : 'light');

export const applySavedTheme = () => {
  const t = savedTheme();
  if (t) document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
};

export const setTheme = (t) => {
  store.set(KEY, t);
  applySavedTheme();
  window.dispatchEvent(new Event(EVENT));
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
  const toggle = useCallback(() => setTheme(currentTheme() === 'dark' ? 'light' : 'dark'), []);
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
