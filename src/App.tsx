// src/App.tsx (CORRIGIDO)

import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Routes, Route, Outlet } from 'react-router-dom'; // MUDANÇA IMPORTANTE AQUI
import { AuthProvider } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';

// Páginas e Componentes
import { LoginPage } from './pages/LoginPage';
import CRMKanban from './components/CRMKanban';
import { WhatsAppConnection } from './components/WhatsAppConnection';
import { Sidebar } from './components/Sidebar';

const queryClient = new QueryClient();

const SistemaLayout = () => (
  <div className="flex h-screen bg-muted/40">
    <Sidebar />
    <main className="flex-1 overflow-y-auto">
      <Outlet />
    </main>
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      {/* MUDANÇA IMPORTANTE: Use HashRouter para Electron */}
      <HashRouter>
        {/* CORREÇÃO: Passar queryClient para o AuthProvider */}
        <AuthProvider queryClient={queryClient}> 
          <Routes>
            <Route path="/" element={<LoginPage />} />
            <Route path="/login" element={<LoginPage />} />
            
            <Route
              path="/sistema"
              element={
                <ProtectedRoute>
                  <SistemaLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<CRMKanban />} />
              <Route path="crm" element={<CRMKanban />} />
              <Route path="conexao" element={<WhatsAppConnection />} />
            </Route>

            <Route path="*" element={<LoginPage />} /> {/* Redireciona para login se não encontrar a rota */}
          </Routes>
        </AuthProvider>
      </HashRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;