import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Header from "./components/Header";
import Footer from "./components/Footer";
import MobileNav from "./components/MobileNav";
import { Toaster } from "react-hot-toast";
import { AuthProvider } from "./context/AuthContext";
import { InstallPrompt } from "./components/InstallPrompt";

const UploadPageV2 = lazy(() => import("./pages/UploadPage.v2"));
const DownloadPage = lazy(() => import("./pages/DownloadPage.v2"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const TermsPage = lazy(() => import("./pages/TermsPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const FAQPage = lazy(() => import("./pages/FAQPage"));
const HowItWorksPage = lazy(() => import("./pages/HowItWorksPage"));
const CookiePolicy = lazy(() => import("./pages/CookiePolicy"));
const FeedbackPage = lazy(() => import("./pages/FeedbackPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const DeepDivePage = lazy(() => import("./pages/DeepDivePage"));

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 container max-w-4xl mx-auto px-4 py-8">
        {children}
      </main>
      <Footer />
      <MobileNav />
      <InstallPrompt />
      <Toaster position="top-center" toastOptions={{ duration: 3000 }} />
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={null}>
          <Routes>
            {/* Default Starting Page */}
            <Route path="/" element={<Layout><UploadPageV2 /></Layout>} />

            {/* Auth Module (Login & Register) */}
            <Route path="/auth" element={<Layout><AuthPage /></Layout>} />
            <Route path="/login" element={<Layout><AuthPage /></Layout>} />
            <Route path="/register" element={<Layout><AuthPage /></Layout>} />

            {/* User Profile & Group Sharing Dashboard */}
            <Route path="/dashboard" element={<Layout><DashboardPage /></Layout>} />

            {/* Existing File Download & Info Pages */}
            <Route path="/file/:token" element={<Layout><DownloadPage /></Layout>} />
            <Route path="/deep-dive" element={<DeepDivePage />} />
            <Route path="/about" element={<Layout><AboutPage /></Layout>} />
            <Route path="/terms" element={<Layout><TermsPage /></Layout>} />
            <Route path="/privacy" element={<Layout><PrivacyPage /></Layout>} />
            <Route path="/faq" element={<Layout><FAQPage /></Layout>} />
            <Route path="/how" element={<Layout><HowItWorksPage /></Layout>} />
            <Route path="/cookies" element={<Layout><CookiePolicy /></Layout>} />
            <Route path="/feedback" element={<Layout><FeedbackPage /></Layout>} />

            {/* 404 */}
            <Route path="*" element={<Layout><NotFoundPage /></Layout>} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
