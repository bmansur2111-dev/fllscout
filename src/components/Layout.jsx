import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';

export default function Layout({ children }) {
  const navigate = useNavigate();
  const [theme, setTheme] = useState(() => localStorage.getItem('fllscout-theme') || 'dark');
  const [query, setQuery] = useState('');
  const [teams, setTeams] = useState([]);
  const [events, setEvents] = useState([]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('fllscout-theme', theme);
  }, [theme]);

  useEffect(() => {
    async function loadSearchData() {
      const [{ data: t }, { data: e }] = await Promise.all([
        supabase.from('teams').select('number, name, city, country'),
        supabase.from('events').select('id, name, date, city'),
      ]);
      setTeams(t || []);
      setEvents(e || []);
    }
    loadSearchData();
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { matchedTeams: [], matchedEvents: [] };

    const matchedTeams = teams
      .filter(
        (t) =>
          t.number.toLowerCase().includes(q) ||
          (t.name && t.name.toLowerCase().includes(q))
      )
      .slice(0, 5);

    const matchedEvents = events
      .filter((ev) => ev.name.toLowerCase().includes(q))
      .slice(0, 4);

    return { matchedTeams, matchedEvents };
  }, [query, teams, events]);

  const hasDropdown =
    query.trim().length > 0 &&
    (searchResults.matchedTeams.length > 0 || searchResults.matchedEvents.length > 0);

  return (
    <>
      <header className="topbar">
        <div className="topbar-left">
          <Link to="/" className="brand-title">
            FLLScout
          </Link>
          <span className="brand-badge">BIOGLOW · KZ</span>
        </div>

        <div className="topbar-right">
          <div className="search-box">
            <input
              className="search-input"
              placeholder="Search team # or name..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {hasDropdown && (
              <div className="search-dropdown">
                {searchResults.matchedTeams.map((t) => (
                  <div
                    key={t.number}
                    className="search-item"
                    onClick={() => {
                      setQuery('');
                      navigate(`/team/${t.number}`);
                    }}
                  >
                    <strong>#{t.number}</strong> — {t.name}
                    <div className="muted">Team · {t.city || t.country || 'Kazakhstan'}</div>
                  </div>
                ))}
                {searchResults.matchedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="search-item"
                    onClick={() => {
                      setQuery('');
                      navigate(`/events?highlight=${ev.id}`);
                    }}
                  >
                    <strong>{ev.name}</strong>
                    <div className="muted">Event · {ev.date}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            className="btn"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            title="Switch theme"
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>
      </header>

      <aside className="sidebar">
        <nav className="nav-list">
          <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            Season Records
          </NavLink>
          <NavLink to="/events" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            Events
          </NavLink>
          <NavLink to="/teams" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            Teams
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="muted" style={{ textAlign: 'center' }}>
            By FTC SipiSix (#34730)
          </div>
          <div className="social-row">
            <a
              className="social-btn"
              href="https://t.me/sipi6ftc"
              target="_blank"
              rel="noreferrer"
              title="Telegram @sipi6ftc"
            >
              TG
            </a>
            <a
              className="social-btn"
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              title="GitHub"
            >
              GH
            </a>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <div className="page-column">{children}</div>
      </main>
    </>
  );
}