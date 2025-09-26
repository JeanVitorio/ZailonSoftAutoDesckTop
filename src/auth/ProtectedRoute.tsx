// src/auth/ProtectedRoute.tsx (VERSÃO SIMPLIFICADA)

import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

// Componente de carregamento
const FullPageLoader = () => (
  <div className="flex h-screen items-center justify-center bg-zinc-50">
    <div className="text-center p-4">
      <p className="text-lg font-semibold animate-pulse text-zinc-700">Carregando sessão...</p>
    </div>
  </div>
);

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  // Apenas precisamos de 'user' e 'loading' do contexto de autenticação
  const { user, loading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    // Log para depuração, pode ser removido depois
    console.log('ProtectedRoute Status:', { isLoading: loading, isAuthenticated: !!user });
  }, [user, loading]);

  // Se ainda estiver verificando a sessão, mostra a tela de carregamento
  if (loading) {
    return <FullPageLoader />;
  }

  // Se não houver usuário após o carregamento, redireciona para a tela de login
  if (!user) {
    console.log('ProtectedRoute: Usuário não autenticado. Redirecionando para /login.');
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Se o usuário estiver autenticado, permite o acesso à rota
  return <>{children}</>;
}