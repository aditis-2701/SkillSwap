import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { SkillSwapProvider } from './context/SkillSwapContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { GameZoneSideDock } from './components/GameZoneSideDock.tsx';
import { LumiAssistant } from './components/LumiAssistant.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { ExplorePage } from './pages/ExplorePage.tsx';
import { OfferDetailPage } from './pages/OfferDetailPage.tsx';
import { WalletPage } from './pages/WalletPage.tsx';
import { MySessionsPage } from './pages/MySessionsPage.tsx';
import { MentorDeskPage } from './pages/MentorDeskPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { GameZonePage } from './pages/GameZonePage.tsx';
import {
  AdminPage,
  MatchmakerPage,
  MessagesPage,
  NotificationsPage,
  ProjectsPage,
  QuestsPage,
} from './pages/EcosystemPages.tsx';

function Footer() {
  return (
    <footer className="border-t-2 border-[#39393E] bg-[#141414] text-[#B8B8BD]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#B8B8BD]">
        <div className="space-y-1">
          <div className="font-display text-base font-extrabold text-[#F1F1F1]">SkillSwap</div>
          <div className="font-medium text-[#85858B]">Teach what you know. Learn what you don&apos;t. Keep every credit honest.</div>
        </div>

        <div className="flex flex-wrap items-center gap-5 font-semibold text-[#C5C5C9]">
          <Link to="/explore" className="hover:text-[#B52D38] underline-offset-4 hover:underline">Explore</Link>
          <Link to="/wallet" className="hover:text-[#B52D38] underline-offset-4 hover:underline">Wallet</Link>
          <Link to="/sessions" className="hover:text-[#B52D38] underline-offset-4 hover:underline">My Sessions</Link>
          <Link to="/mentor-desk" className="hover:text-[#B52D38] underline-offset-4 hover:underline">Mentor Desk</Link>
          <Link to="/games" className="hover:text-[#B52D38] underline-offset-4 hover:underline">Game Zone</Link>
          <Link to="/admin" className="hover:text-[#B52D38] underline-offset-4 hover:underline">Moderation</Link>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-[#9E202B] border-2 border-[#39393E] text-[#F1F1F1] font-semibold">
          Created by Aditi Singh · Roll No. <span className="font-mono-tabular">2601070057</span>
        </div>
      </div>
    </footer>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SkillSwapProvider>
        <div className="min-h-screen flex flex-col bg-[#090909] text-[#F1F1F1]">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/home" element={<LandingPage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/offers/:id" element={<OfferDetailPage />} />
              <Route path="/wallet" element={<WalletPage />} />
              <Route path="/sessions" element={<MySessionsPage />} />
              <Route path="/mentor-desk" element={<MentorDeskPage />} />
              <Route path="/members/:id" element={<ProfilePage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/games" element={<GameZonePage />} />
              <Route path="/matchmaker" element={<MatchmakerPage />} />
              <Route path="/quests" element={<QuestsPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/messages" element={<MessagesPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
          <GameZoneSideDock />
          <LumiAssistant />
          <AuthModal />
        </div>
      </SkillSwapProvider>
    </BrowserRouter>
  );
}
