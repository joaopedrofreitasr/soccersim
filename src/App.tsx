import { HashRouter, Link, Route, Routes } from 'react-router-dom';
import { CompetitionPage } from './pages/CompetitionPage';
import { Home } from './pages/Home';

export default function App() {
  return (
    <HashRouter>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="ball">⚽</span> SoccerSim
          <small>simulador de campeonatos</small>
        </Link>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/c/:id" element={<CompetitionPage />} />
        </Routes>
      </main>
      <footer className="footer">
        Simulador não oficial. Participantes, regulamentos e forças dos times são estimativas — os placares ficam salvos
        apenas no seu navegador.
      </footer>
    </HashRouter>
  );
}
