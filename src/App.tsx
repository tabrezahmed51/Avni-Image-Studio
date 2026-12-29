import { useState, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import { AnimatePresence } from 'framer-motion';
import StartupOverlay from '@/components/features/StartupOverlay';
import { Analytics } from '@vercel/analytics/react';

const HomePage = lazy(() => import('@/pages/HomePage'));
const AuthPage = lazy(() => import('@/pages/AuthPage'));
const OAuthCallbackPage = lazy(() => import('@/pages/OAuthCallbackPage'));
const AdminPage = lazy(() => import('@/pages/AdminPage'));
const NotFound = lazy(() => import('@/pages/NotFound'));
const GalleryPage = lazy(() => import('@/pages/GalleryPage'));

// Robots / crawler meta tag is in index.html
// Additional security: block iframe embedding via CSP in index.html

export default function App() {
  const [showStartup, setShowStartup] = useState(true);

  return (
    <AuthProvider>
      <AnimatePresence>
        {showStartup && (
          <StartupOverlay onClose={() => setShowStartup(false)} />
        )}
      </AnimatePresence>
      <Router>
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: 'hsl(240, 12%, 8%)',
              color: 'hsl(280, 20%, 96%)',
              border: '1px solid hsl(240, 10%, 16%)',
            },
          }}
        />
        <Suspense fallback={
          <div className="min-h-screen bg-background mesh-bg flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          </div>
        }>
          <Routes>
            {/* Public routes */}
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/auth/callback" element={<OAuthCallbackPage />} />
            <Route path="/gallery" element={<GalleryPage />} />

            {/* Protected routes */}
            <Route path="/" element={
              <ProtectedRoute>
                <HomePage />
              </ProtectedRoute>
            } />
            <Route path="/admin" element={
              <ProtectedRoute>
                <AdminPage />
              </ProtectedRoute>
            } />
            <Route path="/admin/*" element={<Navigate to="/admin" replace />} />

            {/* 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </Router>
      <Analytics />
    </AuthProvider>
  );
}
