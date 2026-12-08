import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';

function toNullableInt(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
}

export default function AdminPage() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [events, setEvents] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');

  // Форма ивента
  const [evId, setEvId] = useState('');
  const [evName, setEvName] = useState('');
  const [evSeason, setEvSeason] = useState('BIOGLOW');
  const [evCountry, setEvCountry] = useState('Kazakhstan');
  const [evCity, setEvCity] = useState('');
  const [evDate, setEvDate] = useState('');

  // Форма результата команды
  const [resEventId, setResEventId] = useState('');
  const [teamNumber, setTeamNumber] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teamCity, setTeamCity] = useState('');
  const [teamInstagram, setTeamInstagram] = useState('');
  const [match1, setMatch1] = useState('');
  const [match2, setMatch2] = useState('');
  const [match3, setMatch3] = useState('');
  const [bestScore, setBestScore] = useState('');
  const [eventRank, setEventRank] = useState('');
  const [awardsInput, setAwardsInput] = useState('');

  // Массовый импорт из Event Hub
  const [bulkText, setBulkText] = useState('');
  const [bulkAwardsText, setBulkAwardsText] = useState('');
  const [parsedRows, setParsedRows] = useState([]);

  async function refreshEvents() {
    const { data } = await supabase
      .from('events')
      .select('*')
      .order('date', { ascending: false });
    setEvents(data || []);
    if (data && data.length > 0 && !resEventId) {
      setResEventId(data[0].id);
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) refreshEvents();
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) refreshEvents();
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthError(error.message);
  }

  async function handleAddEvent(e) {
    e.preventDefault();
    setStatusMsg('');
    const slugId =
      evId.trim() ||
      `${evName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${evDate || '2026'}`;

    const { error } = await supabase.from('events').upsert({
      id: slugId,
      name: evName.trim(),
      season: evSeason.trim() || 'BIOGLOW',
      country: evCountry.trim() || 'Kazakhstan',
      city: evCity.trim() || null,
      date: evDate,
    });

    if (error) {
      setStatusMsg(`Ошибка ивента: ${error.message}`);
    } else {
      setStatusMsg(`Ивент "${evName}" сохранен.`);
      setEvId('');
      setEvName('');
      setEvCity('');
      setEvDate('');
      await refreshEvents();
      setResEventId(slugId);
    }
  }

  async function handleAddResult(e) {
    e.preventDefault();
    setStatusMsg('');

    const m1 = toNullableInt(match1);
    const m2 = toNullableInt(match2);
    const m3 = toNullableInt(match3);
    const manualBest = toNullableInt(bestScore);
    const rankNum = toNullableInt(eventRank);

    const computedBest = Math.max(
      manualBest ?? 0,
      m1 ?? 0,
      m2 ?? 0,
      m3 ?? 0
    );

    if (computedBest < 0 || computedBest > 530) {
      setStatusMsg('Баллы должны быть в диапазоне от 0 до 530.');
      return;
    }

    const teamPayload = {
      number: teamNumber.trim(),
      name: teamName.trim(),
      country: evCountry.trim() || 'Kazakhstan',
    };
    if (teamCity.trim()) {
      teamPayload.city = teamCity.trim();
    }
    if (teamInstagram.trim()) {
      teamPayload.instagram = teamInstagram.trim();
    }

    const { error: teamErr } = await supabase.from('teams').upsert(teamPayload);

    if (teamErr) {
      setStatusMsg(`Ошибка команды: ${teamErr.message}`);
      return;
    }

    const { error: resErr } = await supabase.from('results').upsert(
      {
        event_id: resEventId,
        team_number: teamNumber.trim(),
        match_1: m1,
        match_2: m2,
        match_3: m3,
        best_score: computedBest,
        event_rank: rankNum,
        awards: awardsInput.trim() || null,
      },
      { onConflict: 'event_id,team_number' }
    );

    if (resErr) {
      setStatusMsg(`Ошибка результата: ${resErr.message}`);
    } else {
      setStatusMsg(
        `Результат команды #${teamNumber.trim()} (High: ${computedBest}/530) сохранен.`
      );
      setTeamNumber('');
      setTeamName('');
      setTeamCity('');
      setTeamInstagram('');
      setMatch1('');
      setMatch2('');
      setMatch3('');
      setBestScore('');
      setEventRank('');
      setAwardsInput('');
    }
  }

  function parseEventHubTable(rawText) {
    const normalized = rawText
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!normalized) return [];

    const regex =
      /(?:^|\s)(\d+)\s+(\d+)\s*-\s*(.+?)\s+(\d+)(?=\s+\d+\s+\d+\s*-|\s*$)/g;

    const rows = [];
    let match;

    while ((match = regex.exec(normalized)) !== null) {
      const rankNum = Number(match[1]);
      const teamNum = match[2].trim();
      const tailMatch = match[3].match(/^(.*?)\s+(\d+)(?:\s+(\d+))?(?:\s+(\d+))?(?:\s+(\d+))?$/);

      let teamName = '';
      let highScore = Number(match[4]);
      let m1 = null;
      let m2 = null;
      let m3 = null;

      if (tailMatch) {
        teamName = tailMatch[1].trim();
        const nums = [tailMatch[2], tailMatch[3], tailMatch[4], tailMatch[5]]
          .filter(Boolean)
          .map(Number);

        if (nums.length >= 4) {
          highScore = nums[0];
          m1 = nums[1];
          m2 = nums[2];
          m3 = nums[3];
        } else if (nums.length === 3) {
          m1 = nums[0];
          m2 = nums[1];
          m3 = nums[2];
          highScore = Math.max(m1, m2, m3);
        } else if (nums.length > 0) {
          highScore = Math.max(...nums);
        }
      } else {
        const parts = match[3].trim().split(/\s+/);
        const numIdx = parts.findIndex((p) => /^\d+$/.test(p));
        if (numIdx > 0) {
          teamName = parts.slice(0, numIdx).join(' ').trim();
          highScore = Number(parts[numIdx]);
        } else {
          teamName = match[3].trim();
        }
      }

      if (
        teamNum &&
        teamName &&
        !Number.isNaN(highScore) &&
        highScore >= 0 &&
        highScore <= 530
      ) {
        rows.push({
          event_rank: rankNum,
          team_number: teamNum,
          team_name: teamName,
          match_1: m1,
          match_2: m2,
          match_3: m3,
          best_score: highScore,
        });
      }
    }

    return rows;
  }

  function handlePreviewBulk() {
    setStatusMsg('');
    const rows = parseEventHubTable(bulkText);
    setParsedRows(rows);
    if (rows.length === 0) {
      setStatusMsg(
        'Не удалось распознать строки. Скопируйте таблицу от Rank до последней команды.'
      );
    }
  }

  async function handleSaveBulk() {
    if (!resEventId) {
      setStatusMsg('Сначала выберите турнир (Target Event).');
      return;
    }
    if (parsedRows.length === 0) return;

    setStatusMsg(`Сохраняем ${parsedRows.length} команд...`);

    const teamsPayload = parsedRows.map((r) => ({
      number: r.team_number,
      name: r.team_name,
      country: evCountry.trim() || 'Kazakhstan',
    }));

    const resultsPayload = parsedRows.map((r) => ({
      event_id: resEventId,
      team_number: r.team_number,
      match_1: r.match_1,
      match_2: r.match_2,
      match_3: r.match_3,
      best_score: r.best_score,
      event_rank: r.event_rank,
      awards: bulkAwardsText.trim() || null,
    }));

    const { error: tErr } = await supabase
      .from('teams')
      .upsert(teamsPayload, { onConflict: 'number' });

    if (tErr) {
      setStatusMsg(`Ошибка при сохранении команд: ${tErr.message}`);
      return;
    }

    const { error: rErr } = await supabase
      .from('results')
      .upsert(resultsPayload, { onConflict: 'event_id,team_number' });

    if (rErr) {
      setStatusMsg(`Ошибка при сохранении результатов: ${rErr.message}`);
      return;
    }

    setStatusMsg(`Успешно загружено команд: ${parsedRows.length}`);
    setBulkText('');
    setBulkAwardsText('');
    setParsedRows([]);
  }

  if (!session) {
    return (
      <div style={{ maxWidth: 420 }}>
        <div className="page-header">
          <h1>Admin Login</h1>
          <p>Sign in with your Supabase admin account</p>
        </div>
        <div className="panel">
          <form onSubmit={handleLogin} className="form-stack">
            <div className="field">
              <label>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {authError && (
              <div style={{ color: '#f87171', fontSize: 13 }}>{authError}</div>
            )}
            <button type="submit" className="btn btn-primary">
              Sign In
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="toolbar">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h1>FLLScout Admin</h1>
          <p>{session.user.email}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link className="btn" to="/">
            View Leaderboard
          </Link>
          <button className="btn" onClick={() => supabase.auth.signOut()}>
            Sign Out
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="panel" style={{ borderColor: 'var(--green)', marginTop: 12 }}>
          {statusMsg}
        </div>
      )}

      <div className="admin-grid" style={{ marginTop: 12 }}>
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>1. Add / Update Event</h3>
          <form onSubmit={handleAddEvent} className="form-stack">
            <div className="field">
              <label>Event Name</label>
              <input
                placeholder="Astana Scrimmage"
                value={evName}
                onChange={(e) => setEvName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Season</label>
              <input
                value={evSeason}
                onChange={(e) => setEvSeason(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Country</label>
              <input
                value={evCountry}
                onChange={(e) => setEvCountry(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>City</label>
              <input
                placeholder="Astana"
                value={evCity}
                onChange={(e) => setEvCity(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Date</label>
              <input
                type="date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Save Event
            </button>
          </form>
        </div>

        <div className="panel">
          <h3 style={{ marginTop: 0 }}>2. Add / Update Team Result</h3>
          <form onSubmit={handleAddResult} className="form-stack">
            <div className="field">
              <label>Event</label>
              <select
                value={resEventId}
                onChange={(e) => setResEventId(e.target.value)}
                required
              >
                <option value="">Select event</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.date})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Team Number</label>
              <input
                placeholder="310403"
                value={teamNumber}
                onChange={(e) => setTeamNumber(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Team Name</label>
              <input
                placeholder="CTRL REX"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>City (optional)</label>
              <input
                placeholder="Kokshetau"
                value={teamCity}
                onChange={(e) => setTeamCity(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Instagram (optional)</label>
              <input
                placeholder="@ctrlrex или https://instagram.com/..."
                value={teamInstagram}
                onChange={(e) => setTeamInstagram(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Match 1 (out of 530)</label>
              <input
                type="number"
                min="0"
                max="530"
                placeholder="420"
                value={match1}
                onChange={(e) => setMatch1(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Match 2 (out of 530)</label>
              <input
                type="number"
                min="0"
                max="530"
                placeholder="455"
                value={match2}
                onChange={(e) => setMatch2(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Match 3 (out of 530)</label>
              <input
                type="number"
                min="0"
                max="530"
                placeholder="485"
                value={match3}
                onChange={(e) => setMatch3(e.target.value)}
              />
            </div>
            <div className="field">
              <label>High Score / Best Score (auto if empty)</label>
              <input
                type="number"
                min="0"
                max="530"
                placeholder="485"
                value={bestScore}
                onChange={(e) => setBestScore(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Event Rank</label>
              <input
                type="number"
                min="1"
                placeholder="1"
                value={eventRank}
                onChange={(e) => setEventRank(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Awards (comma or new line separated)</label>
              <input
                placeholder="Robot Performance, Engineering Excellence"
                value={awardsInput}
                onChange={(e) => setAwardsInput(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Save Team Result
            </button>
          </form>
        </div>

        <div className="panel">
          <h3 style={{ marginTop: 0 }}>3. Bulk Import (Event Hub)</h3>
          <div className="form-stack">
            <div className="field">
              <label>Target Event</label>
              <select
                value={resEventId}
                onChange={(e) => setResEventId(e.target.value)}
              >
                <option value="">Select event</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.date})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Paste copied table from Event Hub</label>
              <textarea
                rows={7}
                style={{
                  width: '100%',
                  background: 'var(--bg)',
                  color: 'var(--text)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: 10,
                  fontSize: 13,
                }}
                placeholder={'1\n310112 - Farabi Robotics\n440\n360\n440\n420'}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Default Awards for batch (optional)</label>
              <input
                placeholder="Champion's Award, Robot Performance"
                value={bulkAwardsText}
                onChange={(e) => setBulkAwardsText(e.target.value)}
              />
            </div>
            <button type="button" className="btn" onClick={handlePreviewBulk}>
              Preview ({parsedRows.length} teams)
            </button>

            {parsedRows.length > 0 && (
              <>
                <div className="muted">
                  First: #{parsedRows[0].team_number} {parsedRows[0].team_name} —{' '}
                  {parsedRows[0].best_score} pts (Rank #{parsedRows[0].event_rank})
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSaveBulk}
                >
                  Import {parsedRows.length} Teams to Event
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}