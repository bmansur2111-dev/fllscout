import { useEffect, useMemo, useState } from 'react';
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

function formatOrdinal(n) {
  if (!n) return '—';
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  const last = n % 10;
  if (last === 1) return `${n}st`;
  if (last === 2) return `${n}nd`;
  if (last === 3) return `${n}rd`;
  return `${n}th`;
}

export default function TeamProfile() {
  const { number } = useParams();
  const [team, setTeam] = useState(null);
  const [history, setHistory] = useState([]);
  const [allResults, setAllResults] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadTeam() {
      setLoading(true);
      const [{ data: teamData }, { data: resData }, { data: seasonResData }] =
        await Promise.all([
          supabase.from('teams').select('*').eq('number', number).single(),
          supabase.from('results').select('*, events(*)').eq('team_number', number),
          supabase.from('results').select('team_number, best_score, match_1, match_2, match_3'),
        ]);

      setTeam(teamData || null);
      const sorted = (resData || []).sort((a, b) =>
        (b.events?.date || '').localeCompare(a.events?.date || '')
      );
      setHistory(sorted);
      setAllResults(seasonResData || []);
      setLoading(false);
    }
    loadTeam();
  }, [number]);

  const maxScore = useMemo(() => {
    return history.reduce((max, item) => {
      const score = getEventHighScore(item);
      return score > max ? score : max;
    }, 0);
  }, [history]);

  const siteRankInfo = useMemo(() => {
    const bestByTeam = new Map();
    for (const r of allResults) {
      if (!r.team_number) continue;
      const score = getEventHighScore(r);
      const prev = bestByTeam.get(r.team_number) ?? 0;
      if (score > prev) bestByTeam.set(r.team_number, score);
    }

    if (!bestByTeam.has(number)) {
      return { rankLabel: '—', totalTeams: bestByTeam.size };
    }

    const sortedScores = Array.from(bestByTeam.entries()).sort((a, b) => b[1] - a[1]);
    let currentRank = 0;
    let foundRank = null;

    for (let i = 0; i < sortedScores.length; i += 1) {
      const [teamNum, score] = sortedScores[i];
      if (i === 0 || score !== sortedScores[i - 1][1]) {
        currentRank = i + 1;
      }
      if (teamNum === number) {
        foundRank = currentRank;
        break;
      }
    }

    return {
      rankLabel: formatOrdinal(foundRank),
      totalTeams: sortedScores.length,
    };
  }, [allResults, number]);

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

            <div style={{ marginTop: 18 }}>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>
                Quick Stats
              </div>
              <div className="stats-grid">
                <div className="stat-box">
                  <div className="muted">Season High Score</div>
                  <div className="val">{maxScore} / 530</div>
                </div>
                <div className="stat-box">
                  <div className="muted">Site Rank</div>
                  <div className="val">
                    {siteRankInfo.rankLabel}
                    {siteRankInfo.totalTeams > 0 ? ` / ${siteRankInfo.totalTeams}` : ''}
                  </div>
                </div>
                <div className="stat-box">
                  <div className="muted">Events Attended</div>
                  <div className="val">{history.length}</div>
                </div>
              </div>
            </div>
          </div>

          <h2 style={{ margin: '22px 0 12px', fontSize: 18 }}>Event History</h2>

          {history.length === 0 ? (
            <div className="panel muted">No recorded events yet.</div>
          ) : (
            history.map((item) => {
              const awardsList = parseAwards(item.awards);
              const eventHighScore = getEventHighScore(item);
              const m1 = item.match_1 ?? '—';
              const m2 = item.match_2 ?? '—';
              const m3 = item.match_3 ?? '—';

              return (
                <div key={item.id} className="event-history-card">
                  <div className="event-history-top">
                    <div>
                      <Link
                        to={`/event/${item.event_id}`}
                        style={{
                          fontWeight: 700,
                          fontSize: 16,
                          color: 'inherit',
                          textDecoration: 'none',
                        }}
                      >
                        {item.events?.name}
                      </Link>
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
                      {item.event_rank != null && (
                        <span className="rank-badge">Rank #{item.event_rank}</span>
                      )}
                      <span className="score-pill">High: {eventHighScore} / 530</span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      gap: 12,
                      flexWrap: 'wrap',
                      marginTop: 12,
                      paddingTop: 12,
                      borderTop: '1px solid var(--border)',
                      fontSize: 14,
                    }}
                  >
                    <span>
                      <strong>Match 1:</strong> {m1}
                    </span>
                    <span>·</span>
                    <span>
                      <strong>Match 2:</strong> {m2}
                    </span>
                    <span>·</span>
                    <span>
                      <strong>Match 3:</strong> {m3}
                    </span>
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