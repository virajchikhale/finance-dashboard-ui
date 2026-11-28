import React, { useEffect } from 'react';
import { usePath, Link } from './router';
import Landing from './pages/Landing';
import SetupTour from './pages/SetupTour';
import App from './App';

// "/" landing page, "/setup" guided setup, "/app" the dashboard (sends you to /setup until a sheet is connected)
const ROUTES = {
  '/': { page: Landing, title: 'pai² · har pai ka hisaab' },
  '/setup': { page: SetupTour, title: 'Set up · pai²' },
  '/app': { page: App, title: 'Dashboard · pai²' },
};

const NotFound = () => (
  <main className="center-screen">
    <div className="card setup">
      <h1 style={{ fontSize: 20, margin: '0 0 6px' }}>Page not found</h1>
      <p className="muted" style={{ margin: '0 0 18px' }}>There is nothing at this address.</p>
      <div style={{ display: 'flex', gap: 8 }}>
        <Link className="btn btn-primary" to="/app">Open dashboard</Link>
        <Link className="btn" to="/">Home</Link>
      </div>
    </div>
  </main>
);

export default function Root() {
  const path = usePath();
  const route = ROUTES[path];
  useEffect(() => { document.title = route ? route.title : 'Not found · pai²'; }, [route]);
  const Page = route ? route.page : NotFound;
  return <Page />;
}
