import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '../components/layout/AppShell';
import { GuestOnly } from '../features/auth/GuestOnly';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { RequireAuth } from '../features/auth/RequireAuth';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { IncidentPage } from '../features/incidents/IncidentPage';
import { IncidentsPage } from '../features/incidents/IncidentsPage';
import { NewIncidentPage } from '../features/incidents/NewIncidentPage';
import { NotFoundPage } from '../features/not-found/NotFoundPage';
import { ServicesPage } from '../features/services/ServicesPage';
import { PublicStatusPage } from '../features/status/PublicStatusPage';
import { CrashPage } from './CrashPage';

export const routes: RouteObject[] = [
  {
    errorElement: <CrashPage />,
    children: [
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'incidents', element: <IncidentsPage /> },
              { path: 'incidents/new', element: <NewIncidentPage /> },
              { path: 'incidents/:id', element: <IncidentPage /> },
              { path: 'services', element: <ServicesPage /> },
            ],
          },
        ],
      },
      {
        element: <GuestOnly />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
        ],
      },
      { path: '/status', element: <PublicStatusPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
