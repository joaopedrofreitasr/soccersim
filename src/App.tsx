import { HashRouter, Link, Route, Routes } from 'react-router-dom';
import { CompetitionPage } from './pages/CompetitionPage';
import { EditGroups } from './pages/EditGroups';
import { EditParticipants } from './pages/EditParticipants';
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
          <Route path="/editar" element={<EditParticipants />} />
          <Route path="/editar/:family" element={<EditParticipants />} />
          <Route path="/grupos/:id" element={<EditGroups />} />
        </Routes>
      </main>
      <footer className="footer">
        Simulador não oficial. Participantes, regulamentos e forças dos times são estimativas — os placares ficam salvos
        apenas no seu navegador.
        <br />
        Escudos: marcas dos respectivos clubes, obtidos de{' '}
        <a href="https://github.com/washingtonos/escudos-futebol-api">escudos-futebol-api</a> e{' '}
        <a href="https://github.com/Brasfoot-Next/database">Brasfoot Next</a> (CC BY-SA 4.0).
      </footer>
    </HashRouter>
  );
}
