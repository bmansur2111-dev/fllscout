import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';

function parseAwards(rawAwards) {
  if (!rawAwards) return [];
  if (Array.isArray(rawAwards)) return rawAwards.filter(Boolean);
  return String(rawAwards)
    .split(/[,\n;|]+/)
    .map((a) => a.trim())
    .filter(Boolean);
}

function getEventHighScore(item) {
  return Math.max(
    Number(item.best_score) || 0,
    Number(item.match_1) || 0,
    Number(item.match_2) || 0,
    Number(item.match_3) || 0
  );
}

export default function EventHub() {
  const { eventId } = useParams();
  const [eventInfo, setEventInfo] = useState(null);
  const [eventResults, setEventResults] = useState([]);
  const [allResultsAwards, setAllResultsAwards] = useState([]);
  const [activeTab, setActiveTab] = useState('rankings'); // 'rankings' | 'awards' | 'teams'
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadEventHub() {
      setLoading(true);
      const [{ data: evData }, { data: resData }, { data: allRes }] =
        await Promise.all([
          supabase.from('events').select('*').eq('id', eventId).single(),
          supabase
            .from('results')
            .select('*, teams(*)')
            .eq('event_id', eventId),
          supabase.from('results').select('awards'),
        ]);

      setEventInfo(evData || null);
      setEventResults(resData || []);
      setAllResultsAwards(allRes || []);
      setLoading(false);
    }
    loadEventHub();
  }, [eventId]);

  const rankedTeams = useMemo(() => {
    const rows = eventResults
      .filter((r) => r.teams)
      .map((r) => ({
        id: r.id,
        team_number: r.team_number,
        team_name: r.teams.name,
        city: r.teams.city,
        country: r.teams.country,
        match_1: r.match_1 ?? '—',
        match_2: r.match_2 ?? '—',
        match_3: r.match_3 ?? '—',
        highScore: getEventHighScore(r),
        event_rank: r.event_rank,
      }));

    rows.sort((a, b) => {
      if (a.event_rank != null && b.event_rank != null) {
        return a.event_rank - b.event_rank;
      }
      if (b.highScore !== a.highScore) return b.highScore - a.highScore;
      return String(a.team_number).localeCompare(String(b.team_number));
    });

    return rows;
  }, [eventResults]);

  const eventTeamsList = useMemo(() => {
    const map = new Map();
    for (const r of eventResults) {
      if (!r.teams || map.has(r.team_number)) continue;
      map.set(r.team_number, {
        number: r.team_number,
        name: r.teams.name,
        city: r.teams.city,
        country: r.teams.country,
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      String(a.number).localeCompare(String(b.number), undefined, { numeric: true })
    );
  }, [eventResults]);

  const groupedAwards = useMemo(() => {
    const awardMap = new Map();

    // Сначала добавляем все известные награды из других ивентов (чтобы пустые тоже отображались)
    for (const row of allResultsAwards) {
      for (const awardName of parseAwards(row.awards)) {
        if (!awardMap.has(awardName)) {
          awardMap.set(awardName, []);
        }
      }
    }

    // Затем привязываем команды текущего ивента к их наградам
    for (const r of eventResults) {
      if (!r.teams) continue;
      for (const awardName of parseAwards(r.awards)) {
        if (!awardMap.has(awardName)) {
          awardMap.set(awardName, []);
        }
        const list = awardMap.get(awardName);
        if (!list.some((t) => t.number === r.team_number)) {
          list.push({
            number: r.team_number,
            name: r.teams.name,
            city: r.teams.city,
          });
        }
      }
    }

    return Array.from(awardMap.entries()).map(([awardName, teams]) => ({
      awardName,
      teams,
    }));
  }, [eventResults, allResultsAwards]);

  return (
    <div>
      <div className="toolbar">
        <Link className="btn" to="/events">
          &lt; All Events
        </Link>
        <Link className="btn" to="/">
          Season Records
        </Link>
      </div>

      {loading ? (
        <div className="panel">Loading event...</div>
      ) : !eventInfo ? (
        <div className="panel">Event not found.</div>
      ) : (
        <>
          <div className="panel">
            <h1 style={{ margin: 0, fontSize: 24 }}>{eventInfo.name}</h1>
            <div className="team-meta-list" style={{ marginTop: 10 }}>
              <div>Date: {eventInfo.date || 'TBD'}</div>
              <div>
                Location: {eventInfo.city ? `${eventInfo.city}, ` : ''}
                {eventInfo.country || 'Kazakhstan'}
              </div>
              {eventInfo.season && <div>Season: {eventInfo.season}</div>}
            </div>
          </div>

          <div className="toolbar" style={{ marginTop: 16 }}>
            <div className="tabs">
              <button
                className={`tab-btn ${activeTab === 'rankings' ? 'active' : ''}`}
                onClick={() => setActiveTab('rankings')}
              >
                Rankings &amp; Matches
              </button>
              <button
                className={`tab-btn ${activeTab === 'awards' ? 'active' : ''}`}
                onClick={() => setActiveTab('awards')}
              >
                Awards
              </button>
              <button
                className={`tab-btn ${activeTab === 'teams' ? 'active' : ''}`}
                onClick={() => setActiveTab('teams')}
              >
                Teams ({eventTeamsList.length})
              </button>
            </div>
          </div>

          {activeTab === 'rankings' && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Team</th>
                    <th>Match 1</th>
                    <th>Match 2</th>
                    <th>Match 3</th>
                    <th>High Score</th>
                  </tr>
                </thead>
                <tbody>
                  {rankedTeams.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="muted">
                        No results recorded for this event yet.
                      </td>
                    </tr>
                  ) : (
                    rankedTeams.map((row, idx) => (
                      <tr key={row.id} className="team-row">
                        <td>
                          <strong>#{row.event_rank ?? idx + 1}</strong>
                        </td>
                        <td>
                          <Link
                            to={`/team/${row.team_number}`}
                            style={{ color: 'inherit', textDecoration: 'none' }}
                          >
                            <strong>{row.team_number}</strong> — {row.team_name}
                          </Link>
                        </td>
                        <td>{row.match_1}</td>
                        <td>{row.match_2}</td>
                        <td>{row.match_3}</td>
                        <td>
                          <span className="score-pill">{row.highScore} / 530</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'awards' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {groupedAwards.length === 0 ? (
                <div className="panel muted">No awards available yet.</div>
              ) : (
                groupedAwards.map((group) => (
                  <div key={group.awardName} className="panel">
                    <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>
                      {group.awardName}
                    </div>
                    {group.teams.length === 0 ? (
                      <div className="muted">No teams recorded for this award yet</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {group.teams.map((t) => (
                          <Link
                            key={t.number}
                            to={`/team/${t.number}`}
                            style={{ color: 'var(--accent)', fontWeight: 600 }}
                          >
                            {t.number} — {t.name}
                            {t.city ? ` (${t.city})` : ''}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'teams' && (
            <div className="panel">
              {eventTeamsList.length === 0 ? (
                <div className="muted">No teams registered for this event yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {eventTeamsList.map((t) => (
                    <div
                      key={t.number}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingBottom: 8,
                        borderBottom: '1px solid var(--border)',
                      }}
                    >
                      <Link
                        to={`/team/${t.number}`}
                        style={{ color: 'inherit', textDecoration: 'none' }}
                      >
                        <strong>{t.number}</strong> — {t.name}
                      </Link>
                      <span className="muted">{t.city || t.country || '—'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}