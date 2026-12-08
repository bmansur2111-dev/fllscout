import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import SeasonRecords from './pages/SeasonRecords';
import EventsPage from './pages/EventsPage';
import EventHub from './pages/EventHub';
import TeamsPage from './pages/TeamsPage';
import TeamProfile from './pages/TeamProfile';
import AdminPage from './pages/AdminPage';

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<SeasonRecords />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/event/:eventId" element={<EventHub />} />
          <Route path="/teams" element={<TeamsPage />} />
          <Route path="/team/:number" element={<TeamProfile />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}