import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, Variants } from 'framer-motion';
import * as Feather from 'react-feather';
import { useAuth } from '../auth/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';

// CORREÇÃO: Importar a imagem diretamente
import CamaroImage from '/CamaroBranco.png';

// --- Componentes de Background ---
const AnimatedBackground = () => (
  <div className="absolute inset-0 -z-10 h-full w-full pointer-events-none">
    <div className="absolute bottom-0 left-0 right-0 top-0 bg-[linear-gradient(to_right,#e4e4e7_1px,transparent_1px),linear-gradient(to_bottom,#e4e4e7_1px,transparent_1px)] bg-[size:14px_24px] [mask-image:radial-gradient(ellipse_80%_50%_at_50%_0%,#000_70%,transparent_110%)]"></div>
  </div>
);

// --- Componente Principal ---
export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await login(email, password);
      navigate('/sistema'); // Redireciona para a rota principal do sistema
    } catch (err: any) {
      if (err.message.includes('Invalid login credentials')) {
        setError('E-mail ou senha inválidos.');
      } else {
        setError('Ocorreu um erro ao tentar fazer login.');
      }
      console.error('Login error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fadeInUp: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeInOut' } },
  };

  return (
    <div className="min-h-screen bg-white text-zinc-800 font-sans relative overflow-hidden">
      <AnimatedBackground />
      <div className="w-full lg:grid lg:min-h-screen lg:grid-cols-2">
        <motion.div
          className="flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 relative z-10"
          initial="hidden"
          animate="visible"
          variants={fadeInUp}
        >
          <div className="mx-auto grid w-[380px] gap-6 bg-white/80 p-8 rounded-xl border border-zinc-200 shadow-lg backdrop-blur-md">
            <div className="grid gap-2 text-center">
              <div className="flex justify-center items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center shadow-lg">
                  <Feather.Zap className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-zinc-900">
                    Zailon<span className="text-amber-500">Soft</span>
                  </h1>
                  <p className="text-zinc-600">CRM Automotivo</p>
                </div>
              </div>
              <p className="text-balance text-muted-foreground text-zinc-600">
                Insira suas credenciais para acessar o painel.
              </p>
            </div>
            <form onSubmit={handleLogin} className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="email" className="text-zinc-800 font-medium">E-mail</Label>
                <Input
                  id="email" type="email" placeholder="seu@email.com"
                  value={email} onChange={(e) => setEmail(e.target.value)}
                  className="bg-white/50 focus:border-amber-500 focus:ring-amber-500/20"
                  required
                />
              </div>
              <div className="grid gap-2">
                 <Label htmlFor="password" className="text-zinc-800 font-medium">Senha</Label>
                <Input
                  id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="********"
                  className="bg-white/50 focus:border-amber-500 focus:ring-amber-500/20"
                  required
                />
              </div>
              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <Alert variant="destructive" className="bg-red-50 border-red-200 text-red-800">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Erro</AlertTitle>
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  </motion.div>
                )}
              </AnimatePresence>
              <Button
                type="submit"
                className="w-full bg-amber-500 text-white font-bold flex items-center justify-center gap-2 transition-all duration-300 shadow-lg shadow-amber-500/30 hover:bg-amber-600 hover:shadow-xl hover:shadow-amber-500/40"
                disabled={loading}
              >
                {loading ? 'Verificando...' : <><Feather.LogIn size={18} /> Entrar no Painel</>}
              </Button>
            </form>
          </div>
        </motion.div>
        <div className="hidden bg-zinc-100 lg:block">
          <img
            // CORREÇÃO: Usar a variável importada
            src={CamaroImage}
            alt="Imagem de um carro esportivo"
            className="h-full w-full object-cover"
          />
        </div>
      </div>
    </div>
  );
}