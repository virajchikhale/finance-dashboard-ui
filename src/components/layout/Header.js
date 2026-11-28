import React from 'react';
import Icon from '../Icon';
import { Link } from '../../router';
import { ThemeToggle } from '../../theme';

const LABELS = { overview: 'Overview', transactions: 'Transactions', friends: 'Friends' };

const Header = ({ tabs, activeTab, setActiveTab, filtersOpen, setFiltersOpen, lastUpdated, loading, onRefresh, onOpenSettings, hideAmounts, onToggleHide }) => (
  <header className="topbar">
    <div className="topbar-inner">
      <Link className="brand" to="/" title="Home">
        <span className="brand-mark" aria-hidden="true" />
        Finances
      </Link>

      <nav className="tabs" role="tablist" aria-label="Sections" data-tour="tabs">
        {tabs.map(t => (
          <button key={t} type="button" role="tab" className="tab" aria-selected={activeTab === t} onClick={() => setActiveTab(t)}>
            {LABELS[t]}
          </button>
        ))}
      </nav>

      <div className="topbar-actions">
        {lastUpdated && <span className="updated">Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
        <button type="button" className="btn" aria-pressed={hideAmounts} onClick={onToggleHide}
          title={hideAmounts ? 'Show amounts' : 'Hide amounts'}>
          <Icon name={hideAmounts ? 'eyeOff' : 'eye'} /><span className="btn-label">{hideAmounts ? 'Hidden' : 'Hide'}</span>
        </button>
        <button type="button" className="btn" aria-pressed={filtersOpen} onClick={() => setFiltersOpen(f => !f)} title="Filters" data-tour="filters">
          <Icon name="filter" /><span className="btn-label">Filters</span>
        </button>
        <button type="button" className="btn" onClick={onRefresh} disabled={loading} title="Refresh" data-tour="refresh">
          <Icon name="refresh" /><span className="btn-label">{loading ? 'Refreshing…' : 'Refresh'}</span>
        </button>
        <ThemeToggle />
        <button type="button" className="btn btn-ghost" onClick={onOpenSettings} title="Settings" aria-label="Settings" data-tour="settings">
          <Icon name="settings" />
        </button>
      </div>
    </div>
  </header>
);

export default Header;
