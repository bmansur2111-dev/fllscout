import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';

function formatOrdinal(n) {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  const last = n % 10;
  if (last === 1) return `${n}st`;
  if (last === 2) return `${n}nd`;
  if (last === 3) return `${n}rd`;
  return `${n}th`;
}

function attachCompetitionRanks(rows) {
  let currentRank = 0;
  return rows.map((row, idx) => {
    if (idx === 0 || row.best_score !== rows[idx - 1].best_score) {
      currentRank = idx + 1;
    }
    return {
      ...row,
      rankNum: currentRank,
      rankLabel: formatOrdinal(currentRank),
    };
  });
}

export default function SeasonRecords() {
  const [events, setEvents] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);

  const [season, setSeason] = useState('BIOGLOW');
  const [country, setCountry] = useState('Kazakhstan');
  const [eventId, setEventId] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [mode, setMode] = useState('best'); // 'best' | 'all'
  const [selectedRowKey, setSelectedRowKey] = useState(null);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const [{ data: evData }, { data: resData }] = await Promise.all([
        supabase.from('events').select('*').order('date', { ascending: false }),
        supabase.from('results').select('*, teams(*), events(*)'),
      ]);
      setEvents(evData || []);
      setResults(resData || []);
      setLoading(false);
    }
    loadData();
  }, []);

  const seasons = useMemo(() => {
    const set = new Set(['BIOGLOW']);
    events.forEach((e) => e.season && set.add(e.season));
    return Array.from(set);
  }, [events]);

  const countries = useMemo(() => {
    const set = new Set(['Kazakhstan']);
    events.forEach((e) => e.country && set.add(e.country));
    return Array.from(set);
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (season !== 'ALL' && ev.season !== season) return false;
      if (country !== 'ALL' && ev.country !== country) return false;
      if (dateFrom && ev.date < dateFrom) return false;
      if (dateTo && ev.date > dateTo) return false;
      return true;
    });
  }, [events, season, country, dateFrom, dateTo]);

  const rankedRows = useMemo(() => {
    const allowedEventIds = new Set(filteredEvents.map((e) => e.id));

    const matching = results.filter((r) => {
      if (!r.events || !r.teams) return false;
      if (!allowedEventIds.has(r.event_id)) return false;
      if (eventId !== 'ALL' && r.event_id !== eventId) return false;
      return true;
    });

    let prepared = matching.map((r) => ({
      rowKey: `${r.event_id}-${r.team_number}`,
      team_number: r.team_number,
      team_name: r.teams.name,
      best_score: r.best_score,
      event_rank: r.event_rank,
      event_id: r.event_id,
      event_name: r.events.name,
      event_date: r.events.date,
    }));

    if (mode === 'best') {
      const bestByTeam = new Map();
      for (const item of prepared) {
        const prev = bestByTeam.get(item.team_number);
        if (!prev || item.best_score > prev.best_score) {
          bestByTeam.set(item.team_number, item);
        }
      }
      prepared = Array.from(bestByTeam.values());
    }

    prepared.sort((a, b) => {
      if (b.best_score !== a.best_score) return b.best_score - a.best_score;
      return a.team_number.localeCompare(b.team_number);
    });

    return attachCompetitionRanks(prepared);
  }, [results, filteredEvents, eventId, mode]);

  const selectedTeam = useMemo(() => {
    return rankedRows.find((r) => r.rowKey === selectedRowKey) || null;
  }, [rankedRows, selectedRowKey]);

  return (
    <div>
      <div className="page-header">
        <h1>Season Records</h1>
        <p>FLL Challenge leaderboard by best robot game score (out of 530)</p>
      </div>

      <div className="panel">
        <div className="filters-grid">
          <div className="field">
            <label>Season</label>
            <select value={season} onChange={(e) => setSeason(e.target.value)}>
              {seasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Region (Country)</label>
            <select
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setEventId('ALL');
              }}
            >
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="ALL">All Countries</option>
            </select>
          </div>

          <div className="field">
            <label>Event</label>
            <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="ALL">All Events</option>
              {filteredEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.date})
                </option>
              ))}
            </select>
          </div>

          <div className="date-range-group">
            <div className="field">
              <label>Date From</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Date To</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs">
          <button
            className={`tab-btn ${mode === 'best' ? 'active' : ''}`}
            onClick={() => setMode('best')}
          >
            Rank Best Results
          </button>
          <button
            className={`tab-btn ${mode === 'all' ? 'active' : ''}`}
            onClick={() => setMode('all')}
          >
            All Event Results
          </button>
        </div>
        <div className="muted">
          {loading ? 'Loading...' : `${rankedRows.length} entries`}
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Team</th>
              <th>Best Score (530)</th>
              <th>Event Rank</th>
              <th>Event</th>
            </tr>
          </thead>
          <tbody>
            {!loading && rankedRows.length === 0 && (
              <tr>
                <td colSpan="5" className="muted">
                  No results match the selected filters yet.
                </td>
              </tr>
            )}
            {rankedRows.map((row) => {
              const isSelected = row.rowKey === selectedRowKey;
              return (
                <tr
                  key={row.rowKey}
                  className={`team-row ${isSelected ? 'selected' : ''}`}
                  onClick={() =>
                    setSelectedRowKey(isSelected ? null : row.rowKey)
                  }
                >
                  <td>
                    <strong>{row.rankLabel}</strong>
                  </td>
                  <td>
                    <div>
                      <strong>{row.team_number}</strong> — {row.team_name}
                    </div>
                  </td>
                  <td>
                    <span className="score-pill">{row.best_score} / 530</span>
                  </td>
                  <td>
                    <span className="rank-badge">#{row.event_rank}</span>
                  </td>
                  <td>
                    <div>{row.event_name}</div>
                    <div className="muted">{row.event_date}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="panel muted" style={{ marginTop: 16 }}>
        Want to suggest a feature, report a score typo, or add an event? Reach out on Telegram:{' '}
        <a
          href="https://t.me/sipi6ftc"
          target="_blank"
          rel="noreferrer"
          style={{ color: 'var(--accent)', fontWeight: 600 }}
        >
          @sipi6ftc
        </a>
      </div>

      {selectedTeam && (
        <div className="bottom-bar">
          <div>
            <div style={{ fontWeight: 700 }}>
              {selectedTeam.team_number} — {selectedTeam.team_name}
            </div>
            <div className="muted">
              {selectedTeam.best_score} pts · {selectedTeam.event_name}
            </div>
          </div>
          <Link className="btn btn-primary" to={`/team/${selectedTeam.team_number}`}>
            View Team &gt;
          </Link>
        </div>
      )}
    </div>
  );
}