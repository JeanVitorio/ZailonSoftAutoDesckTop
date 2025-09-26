// src/components/Sidebar.tsx (Refatorado para usar React Router)

import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import * as Feather from 'react-feather';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { useAuth } from '@/auth/AuthContext';
import { cn } from '@/lib/utils';

// 1. Menu simplificado apenas com as rotas do app desktop
const menuItems = [
  { to: "/sistema/crm", icon: Feather.Users, label: "CRM" },
  { to: "/sistema/conexao", icon: Feather.MessageSquare, label: "Conexão" },
];

function NavContent({ onLinkClick }: { onLinkClick?: () => void }) {
  const { logout } = useAuth();

  const handleLogout = async () => {
    try {
      await logout();
      if (onLinkClick) onLinkClick();
    } catch (error) {
      console.error('Erro ao fazer logout:', error);
    }
  };

  return (
    <div className="flex flex-col justify-between h-full p-4">
      <nav className="space-y-2">
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            // 2. Usando NavLink em vez de button para navegação
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onLinkClick}
              // 3. NavLink sabe qual link está ativo e aplica a classe correta
              className={({ isActive }) =>
                cn(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-all duration-200",
                  "hover:bg-zinc-100 text-zinc-800",
                  isActive && "bg-amber-500 text-white hover:bg-amber-500/90"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={cn("w-5 h-5", isActive ? "text-white" : "text-amber-500")} />
                  <span className="font-medium">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
      <Button
        variant="ghost"
        className="w-full flex items-center justify-start gap-3 px-4 py-3 mt-4 text-zinc-800 hover:bg-zinc-100"
        onClick={handleLogout}
      >
        <Feather.LogOut className="w-5 h-5 text-amber-500" />
        <span className="font-medium">Sair</span>
      </Button>
    </div>
  );
}


export function Sidebar() {
  const [isMobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <>
      {/* Sidebar para Desktop (sempre visível) */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-zinc-200">
        <div className="p-6 border-b border-zinc-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center">
                <Feather.Zap className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-zinc-900">
                  Zailon<span className="text-amber-500">Soft</span>
                </h1>
                <p className="text-sm text-zinc-600">App Desktop</p>
              </div>
            </div>
          </div>
        <NavContent />
      </aside>

      {/* Header e Sidebar para Mobile (aparece ao clicar) */}
      <header className="md:hidden flex items-center justify-between w-full h-16 px-4 border-b bg-white sticky top-0 z-30">
        <div className="flex items-center gap-3 font-semibold">
           <Feather.Zap className="h-6 w-6 text-amber-500" />
           <span>ZailonSoft</span>
        </div>
        <Sheet open={isMobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon">
              <Feather.Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-4/5 max-w-[280px] p-0 bg-white">
            <NavContent onLinkClick={() => setMobileMenuOpen(false)} />
          </SheetContent>
        </Sheet>
      </header>
    </>
  );
}