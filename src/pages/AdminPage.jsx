import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';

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
  const [teamInstagram, setTeamInstagram] = useState('');
  const [bestScore, setBestScore] = useState('');
  const [eventRank, setEventRank] = useState('');

  // Массовый импорт из Event Hub
  const [bulkText, setBulkText] = useState('');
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
    const scoreNum = Number(bestScore);
    const rankNum = Number(eventRank);

    if (Number.isNaN(scoreNum) || scoreNum < 0 || scoreNum > 530) {
      setStatusMsg('Баллы должны быть в диапазоне от 0 до 530.');
      return;
    }

    const teamPayload = {
      number: teamNumber.trim(),
      name: teamName.trim(),
      country: evCountry.trim() || 'Kazakhstan',
    };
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
        best_score: scoreNum,
        event_rank: rankNum,
      },
      { onConflict: 'event_id,team_number' }
    );

    if (resErr) {
      setStatusMsg(`Ошибка результата: ${resErr.message}`);
    } else {
      setStatusMsg(
        `Результат команды #${teamNumber.trim()} (${scoreNum}/530) сохранен.`
      );
      setTeamNumber('');
      setTeamName('');
      setTeamInstagram('');
      setBestScore('');
      setEventRank('');
    }
  }

  function parseEventHubTable(rawText) {
    // Разбиваем весь текст на отдельные токены (слова/числа/дефисы)
    const normalized = rawText
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!normalized) return [];

    // Ищем паттерны вида: "1 310112 - Farabi Robotics 440 360 440 420"
    const regex =
      /(?:^|\s)(\d+)\s+(\d+)\s*-\s*(.+?)\s+(\d+)(?=\s+\d+\s+\d+\s*-|\s*$)/g;

    const rows = [];
    let match;

    while ((match = regex.exec(normalized)) !== null) {
      const rankNum = Number(match[1]);
      const teamNum = match[2].trim();
      // Внутри match[3] могут идти название команды и числа матчей (High Score, Match 1, Match 2, Match 3).
      // Выделяем название до первой последовательности из 3–4 чисел в конце блока.
      const tailMatch = match[3].match(/^(.*?)\s+(\d+)(?:\s+\d+){0,3}$/);

      let teamName = '';
      let scoreCandidate = Number(match[4]);

      if (tailMatch) {
        teamName = tailMatch[1].trim();
        scoreCandidate = Number(tailMatch[2]);
      } else {
        // Запасной вариант, если числа шли после названия
        const parts = match[3].trim().split(/\s+/);
        const numIdx = parts.findIndex((p) => /^\d+$/.test(p));
        if (numIdx > 0) {
          teamName = parts.slice(0, numIdx).join(' ').trim();
          scoreCandidate = Number(parts[numIdx]);
        } else {
          teamName = match[3].trim();
        }
      }

      if (
        teamNum &&
        teamName &&
        !Number.isNaN(scoreCandidate) &&
        scoreCandidate >= 0 &&
        scoreCandidate <= 530
      ) {
        rows.push({
          event_rank: rankNum,
          team_number: teamNum,
          team_name: teamName,
          best_score: scoreCandidate,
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
      best_score: r.best_score,
      event_rank: r.event_rank,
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
              <label>Instagram (optional)</label>
              <input
                placeholder="@ctrlrex или https://instagram.com/..."
                value={teamInstagram}
                onChange={(e) => setTeamInstagram(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Best Score (out of 530)</label>
              <input
                type="number"
                min="0"
                max="530"
                placeholder="485"
                value={bestScore}
                onChange={(e) => setBestScore(e.target.value)}
                required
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