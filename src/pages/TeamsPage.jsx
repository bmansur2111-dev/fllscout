import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';

export default function TeamsPage() {
  const [teams, setTeams] = useState([]);
  const [results, setResults] = useState([]);
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadTeams() {
      setLoading(true);
      const [{ data: teamsData }, { data: resultsData }] = await Promise.all([
        supabase.from('teams').select('*').order('number', { ascending: true }),
        supabase.from('results').select('team_number, best_score'),
      ]);
      setTeams(teamsData || []);
      setResults(resultsData || []);
      setLoading(false);
    }
    loadTeams();
  }, []);

  const bestScoreMap = useMemo(() => {
    const map = new Map();
    for (const row of results) {
      const prev = map.get(row.team_number) ?? -1;
      if (row.best_score > prev) {
        map.set(row.team_number, row.best_score);
      }
    }
    return map;
  }, [results]);

  const filteredTeams = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) =>
        String(t.number || '').toLowerCase().includes(q) ||
        String(t.name || '').toLowerCase().includes(q) ||
        String(t.city || '').toLowerCase().includes(q)
    );
  }, [teams, filterText]);

  return (
    <div>
      <div className="page-header">
        <h1>Teams</h1>
        <p>Registered FLL Challenge teams and their season high scores</p>
      </div>

      <div className="panel">
        <div className="field">
          <label>Search by team number, name, or city</label>
          <input
            placeholder="310112, Farabi Robotics, Astana..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="panel">Loading teams...</div>
      ) : filteredTeams.length === 0 ? (
        <div className="panel muted">No teams found.</div>
      ) : (
        <div className="cards-grid">
          {filteredTeams.map((team) => {
            const topScore = bestScoreMap.get(team.number);
            return (
              <div key={team.number} className="info-card">
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  #{team.number} — {team.name}
                </div>
                <div className="muted" style={{ marginTop: 4 }}>
                  {team.city ? `${team.city}, ` : ''}
                  {team.country || 'Kazakhstan'}
                </div>
                <div style={{ marginTop: 12 }}>
                  <span className="score-pill">
                    {topScore !== undefined && topScore >= 0
                      ? `${topScore} / 530`
                      : 'No score yet'}
                  </span>
                </div>
                <div style={{ marginTop: 14 }}>
                  <Link className="btn" to={`/team/${team.number}`}>
                    Open Team Profile &gt;
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}