import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from './i18n/LanguageContext';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { CreatorPage } from './pages/CreatorPage';
import { HostGamePage } from './pages/HostGamePage';
import { JoinGamePage } from './pages/JoinGamePage';
import { SoloGamePage } from './pages/SoloGamePage';

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-[#46178f] text-white">
          <Navbar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/create" element={<CreatorPage />} />
            <Route path="/edit/:id" element={<CreatorPage />} />
            <Route path="/host/:quizId" element={<HostGamePage />} />
            <Route path="/solo/:quizId" element={<SoloGamePage />} />
            <Route path="/join" element={<JoinGamePage />} />
          </Routes>
        </div>
      </BrowserRouter>
    </LanguageProvider>
  );
};

export default App;
