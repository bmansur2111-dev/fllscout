import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';

function formatInstagram(raw) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const clean = trimmed.replace(/\/+$/, '');
    const handle = clean.split('/').pop() || trimmed;
    return {
      url: trimmed,
      label: handle.startsWith('@') ? handle : `@${handle}`,
    };
  }

  const username = trimmed.replace(/^@+/, '').replace(/\/+$/, '');
  return {
    url: `https://instagram.com/${username}`,
    label: `@${username}`,
  };
}

export default function TeamProfile() {
  const { number } = useParams();
  const [team, setTeam] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadTeam() {
      setLoading(true);
      const [{ data: teamData }, { data: resData }] = await Promise.all([
        supabase.from('teams').select('*').eq('number', number).single(),
        supabase
          .from('results')
          .select('*, events(*)')
          .eq('team_number', number),
      ]);

      setTeam(teamData || null);
      const sorted = (resData || []).sort((a, b) =>
        (b.events?.date || '').localeCompare(a.events?.date || '')
      );
      setHistory(sorted);
      setLoading(false);
    }
    loadTeam();
  }, [number]);

  const maxScore = history.reduce(
    (max, item) => (item.best_score > max ? item.best_score : max),
    0
  );

  function parseAwards(rawAwards) {
    if (!rawAwards) return [];
    if (Array.isArray(rawAwards)) return rawAwards.filter(Boolean);
    return String(rawAwards)
      .split(/[,\n;|]+/)
      .map((a) => a.trim())
      .filter(Boolean);
  }

  const insta = formatInstagram(team?.instagram);

  return (
    <div>
      <div className="toolbar">
        <Link className="btn" to="/">
          &lt; Season Records
        </Link>
        <Link className="btn" to="/teams">
          All Teams
        </Link>
      </div>

      {loading ? (
        <div className="panel">Loading team profile...</div>
      ) : !team ? (
        <div className="panel">Team #{number} not found.</div>
      ) : (
        <>
          <div className="panel">
            <h1 style={{ margin: 0, fontSize: 24 }}>
              {team.number} — {team.name}
            </h1>

            <div className="team-meta-list">
              <div>
                Location: {team.city ? `${team.city}, ` : ''}
                {team.country || 'Kazakhstan'}
              </div>
              {team.organization && <div>Organization: {team.organization}</div>}
              {insta && (
                <div>
                  Instagram:{' '}
                  <a
                    href={insta.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--accent)', fontWeight: 600 }}
                  >
                    {insta.label}
                  </a>
                </div>
              )}
              <div>Season: BIOGLOW (2026–2027)</div>
            </div>

            <div className="stats-grid" style={{ marginTop: 16 }}>
              <div className="stat-box">
                <div className="muted">Season High Score</div>
                <div className="val">{maxScore} / 530</div>
              </div>
              <div className="stat-box">
                <div className="muted">Events Attended</div>
                <div className="val">{history.length}</div>
              </div>
            </div>
          </div>

          <h2 style={{ margin: '22px 0 12px', fontSize: 18 }}>Event History</h2>

          {history.length === 0 ? (
            <div className="panel muted">No recorded events yet.</div>
          ) : (
            history.map((item) => {
              const awardsList = parseAwards(item.awards);

              return (
                <div key={item.id} className="event-history-card">
                  <div className="event-history-top">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>
                        {item.events?.name}
                      </div>
                      <div className="muted" style={{ marginTop: 4 }}>
                        {item.events?.season || 'BIOGLOW'} ·{' '}
                        {item.events?.city ? `${item.events.city} · ` : ''}
                        {item.events?.country || 'Kazakhstan'} · {item.events?.date}
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        gap: 8,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span className="rank-badge">Rank #{item.event_rank}</span>
                      <span className="score-pill">{item.best_score} / 530</span>
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: 12,
                      paddingTop: 12,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div className="muted" style={{ marginBottom: 8, fontWeight: 600 }}>
                      Awards
                    </div>
                    {awardsList.length === 0 ? (
                      <div className="muted">No awards recorded for this event yet</div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {awardsList.map((award, idx) => (
                          <span key={idx} className="rank-badge">
                            {award}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </>
      )}
    </div>
  );
}