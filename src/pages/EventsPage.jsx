import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';

const SEASON_START = new Date('2026-08-04T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function formatShortRuDate(dateObj) {
  return dateObj.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getWeekGroupForDate(dateStr) {
  if (!dateStr) {
    return { key: 'unknown', order: 9999, title: 'Date TBD', dateRange: '' };
  }

  const evDate = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(evDate.getTime())) {
    return { key: 'unknown', order: 9999, title: 'Date TBD', dateRange: dateStr };
  }

  const diffDays = Math.floor((evDate.getTime() - SEASON_START.getTime()) / DAY_MS);

  if (diffDays < 0) {
    return {
      key: 'preseason',
      order: 0,
      title: 'Pre-Season',
      dateRange: `до ${formatShortRuDate(new Date(SEASON_START.getTime() - DAY_MS))}`,
    };
  }

  const weekNum = Math.floor(diffDays / 7) + 1;
  const weekStart = new Date(SEASON_START.getTime() + (weekNum - 1) * 7 * DAY_MS);
  const weekEnd = new Date(weekStart.getTime() + 6 * DAY_MS);

  return {
    key: `week-${weekNum}`,
    order: weekNum,
    title: `Week ${weekNum}`,
    dateRange: `${formatShortRuDate(weekStart)} — ${formatShortRuDate(weekEnd)}`,
  };
}

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [seasonFilter, setSeasonFilter] = useState('BIOGLOW');
  const [regionFilter, setRegionFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');

  useEffect(() => {
    async function loadEvents() {
      setLoading(true);
      const { data } = await supabase
        .from('events')
        .select('*')
        .order('date', { ascending: true });
      setEvents(data || []);
      setLoading(false);
    }
    loadEvents();
  }, []);

  const seasons = useMemo(() => {
    const set = new Set(['BIOGLOW']);
    events.forEach((e) => e.season && set.add(e.season));
    return Array.from(set);
  }, [events]);

  const regions = useMemo(() => {
    const set = new Set(['Kazakhstan']);
    events.forEach((e) => e.country && set.add(e.country));
    return Array.from(set);
  }, [events]);

  const groupedWeeks = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const filtered = events.filter((ev) => {
      if (seasonFilter !== 'ALL' && ev.season !== seasonFilter) return false;
      if (regionFilter !== 'ALL' && ev.country !== regionFilter) return false;
      if (q) {
        const hay = `${ev.name || ''} ${ev.city || ''} ${ev.country || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const map = new Map();
    for (const ev of filtered) {
      const grp = getWeekGroupForDate(ev.date);
      if (!map.has(grp.key)) {
        map.set(grp.key, { ...grp, items: [] });
      }
      map.get(grp.key).items.push(ev);
    }

    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  }, [events, seasonFilter, regionFilter, searchText]);

  return (
    <div>
      <div className="page-header">
        <h1>BIOGLOW Events</h1>
        <p>Season schedule grouped by week starting August 4, 2026</p>
      </div>

      <div className="panel">
        <div className="filters-grid">
          <div className="field">
            <label>Season</label>
            <select value={seasonFilter} onChange={(e) => setSeasonFilter(e.target.value)}>
              {seasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value="ALL">All Seasons</option>
            </select>
          </div>

          <div className="field">
            <label>Region</label>
            <select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)}>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value="ALL">All Regions</option>
            </select>
          </div>

          <div className="field">
            <label>Search Event</label>
            <input
              placeholder="Event name or city..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="panel">Loading events...</div>
      ) : groupedWeeks.length === 0 ? (
        <div className="panel muted">No events match your filters yet.</div>
      ) : (
        groupedWeeks.map((week) => (
          <div key={week.key} className="week-card">
            <div className="week-header">
              <span className="week-title">{week.title}</span>
              <span className="week-dates">{week.dateRange}</span>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                width: '100%',
              }}
            >
              {week.items.map((ev) => (
                <Link
                  key={ev.id}
                  to={`/event/${ev.id}`}
                  className="week-event-row"
                  style={{
                    width: '100%',
                    ...(ev.id === highlightId ? { borderColor: 'var(--accent)' } : {}),
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{ev.name}</div>
                    <div className="muted">
                      {ev.date}
                      {ev.city ? ` · ${ev.city}` : ''}
                    </div>
                  </div>
                  <span className="region-tag">
                    {ev.country === 'Kazakhstan' ? 'KZ' : ev.country || 'FLL'}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}