import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/app-shell';
import { CommandPalette } from './components/command-palette';
import { ProtectedRoute } from './components/protected-route';
import { LoadingState } from './components/states';
import { Toaster } from './components/toaster';
import { useKeyboardShortcuts } from './hooks/use-keyboard-shortcuts';
import { useUiStore } from './stores/ui-store';

const LoginPage = lazy(() => import('./pages/auth/login').then((module) => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import('./pages/auth/register').then((module) => ({ default: module.RegisterPage })));
const AuthCallbackPage = lazy(() => import('./pages/auth/callback').then((module) => ({ default: module.AuthCallbackPage })));
const DashboardPage = lazy(() => import('./pages/dashboard').then((module) => ({ default: module.DashboardPage })));
const InviteAcceptPage = lazy(() => import('./pages/invite-accept').then((module) => ({ default: module.InviteAcceptPage })));
const WorkspaceProjectsPage = lazy(() => import('./pages/workspace-projects').then((module) => ({ default: module.WorkspaceProjectsPage })));
const ProjectSpecPage = lazy(() => import('./pages/project-spec').then((module) => ({ default: module.ProjectSpecPage })));
const ProjectLogsPage = lazy(() => import('./pages/project-logs').then((module) => ({ default: module.ProjectLogsPage })));
const ProjectAnalyticsPage = lazy(() => import('./pages/project-analytics').then((module) => ({ default: module.ProjectAnalyticsPage })));

export function App() {
  const darkMode = useUiStore((state) => state.darkMode);
  useKeyboardShortcuts();

  return (
    <div className={darkMode ? 'dark' : ''}>
      <Suspense fallback={<LoadingState label="Loading page" />}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/auth/login" element={<LoginPage />} />
          <Route path="/auth/register" element={<RegisterPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/invites/accept" element={<InviteAcceptPage />} />
              <Route path="/workspace/:slug/projects" element={<WorkspaceProjectsPage />} />
              <Route path="/project/:id/spec" element={<ProjectSpecPage />} />
              <Route path="/project/:id/logs" element={<ProjectLogsPage />} />
              <Route path="/project/:id/analytics" element={<ProjectAnalyticsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
      <CommandPalette />
      <Toaster />
    </div>
  );
}
