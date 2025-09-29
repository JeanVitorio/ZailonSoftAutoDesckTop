// src/components/WhatsAppConnection.tsx
import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MessageSquare, Smartphone, Wifi, WifiOff, QrCode, Loader2, Play, StopCircle } from 'lucide-react';

const API_URL = 'http://localhost:4000';

// Declare the electronAPI interface to satisfy TypeScript
declare global {
  interface Window {
    electronAPI?: {
      onBotStatus: (callback: (event: any, message: any) => void) => void;
    };
  }
}

export function WhatsAppConnection() {
    const [status, setStatus] = useState({
        isRunning: false,
        isReady: false,
        qrCodeUrl: null,
        connectedNumber: null,
        message: 'Verificando status...',
    });
    const [isLoading, setIsLoading] = useState(false);
    const intervalRef = useRef<NodeJS.Timeout | null>(null);

    const fetchStatus = async () => {
        try {
            const response = await fetch(`${API_URL}/status`);
            const data = await response.json();
            setStatus(data);
        } catch (error) {
            console.error('Falha ao conectar com o servidor do bot.', error);
            setStatus(prev => ({ ...prev, message: 'Erro: Não foi possível conectar ao servidor local.' }));
        }
    };

    useEffect(() => {
        fetchStatus();
        intervalRef.current = setInterval(fetchStatus, 3000);

        // Escuta mensagens IPC do main process
        if (window.electronAPI?.onBotStatus) {
            window.electronAPI.onBotStatus((event: any, message: any) => {
                console.log('Mensagem IPC recebida:', message);
                if (message.type === 'qr') {
                    setStatus(prev => ({ ...prev, qrCodeUrl: message.url, message: 'QR Code gerado. Escaneie para conectar.', isReady: false, isRunning: true }));
                } else if (message.type === 'ready') {
                    setStatus(prev => ({ ...prev, isReady: true, connectedNumber: message.number, qrCodeUrl: null, message: 'Bot conectado ao WhatsApp!', isRunning: true }));
                } else if (message.type === 'disconnected') {
                    setStatus(prev => ({ ...prev, isReady: false, connectedNumber: null, qrCodeUrl: null, message: `Bot desconectado: ${message.reason || 'Motivo desconhecido'}`, isRunning: false }));
                } else if (message.type === 'error') {
                    setStatus(prev => ({ ...prev, message: `Erro: ${message.message}`, isRunning: false }));
                }
            });
        }

        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
        };
    }, []);

    const handleStartBot = async () => {
        setIsLoading(true);
        try {
            await fetch(`${API_URL}/start-bot`, { method: 'POST' });
            await fetchStatus();
        } catch (error: unknown) {
            console.error('Erro ao iniciar o bot:', error);
            const errorMessage = error instanceof Error ? error.message : 'Erro desconhecido';
            setStatus(prev => ({ ...prev, message: `Erro ao iniciar o bot: ${errorMessage}` }));
        } finally {
            setIsLoading(false);
        }
    };

    const handleStopBot = async () => {
        setIsLoading(true);
        try {
            await fetch(`${API_URL}/stop-bot`, { method: 'POST' });
            await fetchStatus();
        } catch (error: unknown) {
            console.error('Erro ao parar o bot:', error);
            const errorMessage = error instanceof Error ? error.message : 'Erro desconhecido';
            setStatus(prev => ({ ...prev, message: `Erro ao parar o bot: ${errorMessage}` }));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="p-4 md:p-6">
            <Card className="w-full max-w-lg mx-auto">
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <MessageSquare className="h-8 w-8 text-amber-500" />
                        <div>
                            <CardTitle>Conexão com WhatsApp</CardTitle>
                            <CardDescription>Gerencie a conexão do seu bot com o WhatsApp.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="flex items-center justify-between p-4 rounded-lg bg-muted">
                        <div className="flex items-center gap-3">
                            {status.isReady ? <Wifi className="h-5 w-5 text-green-500" /> : <WifiOff className="h-5 w-5 text-destructive" />}
                            <span className="font-semibold">Status</span>
                        </div>
                        <Badge variant={status.isReady ? 'default' : 'destructive'} className={status.isReady ? 'bg-green-500' : ''}>
                            {status.isReady ? 'Conectado' : 'Desconectado'}
                        </Badge>
                    </div>
                    <div className="p-4 rounded-lg border text-sm text-center text-muted-foreground">
                        {status.message}
                    </div>
                    {status.connectedNumber && (
                        <div className="p-4 rounded-lg border text-sm">
                            <p className="flex items-center gap-2">
                                <Smartphone className="h-4 w-4 text-muted-foreground" />
                                Número Conectado: <strong>{status.connectedNumber}</strong>
                            </p>
                        </div>
                    )}
                    {status.isRunning && !status.isReady && status.qrCodeUrl && (
                        <div className="flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-lg">
                            <QrCode className="h-6 w-6 mb-2 text-muted-foreground" />
                            <p className="text-sm text-center mb-4">Leia o QR Code com o seu celular para conectar.</p>
                            <img src={status.qrCodeUrl} alt="QR Code do WhatsApp" className="w-56 h-56 rounded-lg" />
                        </div>
                    )}
                </CardContent>
                <CardFooter className="flex gap-4">
                    <Button
                        className="w-full bg-green-600 hover:bg-green-700"
                        onClick={handleStartBot}
                        disabled={isLoading || status.isRunning}
                    >
                        {isLoading && !status.isRunning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                        Ativar Bot
                    </Button>
                    <Button
                        className="w-full"
                        variant="destructive"
                        onClick={handleStopBot}
                        disabled={isLoading || !status.isRunning}
                    >
                        {isLoading && status.isRunning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <StopCircle className="mr-2 h-4 w-4" />}
                        Desativar Bot
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}