// src/components/WhatsAppConnection.tsx (CORRIGIDO)

import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MessageSquare, Smartphone, Wifi, WifiOff, QrCode, Loader2, AlertCircle, LogOut } from 'lucide-react';

export function WhatsAppConnection() {
    const [isConnected, setIsConnected] = useState(false);
    const [isConnecting, setIsConnecting] = useState(false);
    const [isDisconnecting, setIsDisconnecting] = useState(false);
    const [qrCodeUrl, setQrCodeUrl] = useState('');
    const [qrError, setQrError] = useState('');
    const [connectedNumber, setConnectedNumber] = useState('');

    const statusIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const qrRefreshIntervalRef = useRef<NodeJS.Timeout | null>(null);

    const clearAllIntervals = () => {
        if (statusIntervalRef.current) clearInterval(statusIntervalRef.current);
        statusIntervalRef.current = null;
        if (qrRefreshIntervalRef.current) clearInterval(qrRefreshIntervalRef.current);
        qrRefreshIntervalRef.current = null;
    };

    const refreshQrCode = () => {
        const newQrUrl = `http://localhost:5000/QRCODE/qrcode.png?t=${Date.now()}`;
        setQrCodeUrl(newQrUrl);
        setQrError('');
        console.log("QR Code atualizado.", new Date().toLocaleTimeString());
    };

    const checkConnectionStatus = async (initialCheck = false) => {
        try {
            const response = await fetch('http://localhost:5000/status');
            if (!response.ok) {
                if (initialCheck) setIsConnected(false);
                throw new Error('Falha ao verificar status.');
            }
            const data = await response.json();
            
            if (data.isReady) {
                setIsConnected(true);
                setConnectedNumber(data.phoneNumber || '');
                setIsConnecting(false);
                setQrCodeUrl('');
                clearAllIntervals();
            } else {
                if (!initialCheck) {
                    setIsConnected(false);
                    setConnectedNumber('');
                }
            }
        } catch (error) {
            console.error('Erro ao verificar status da conexão:', error);
            if (initialCheck) setIsConnected(false);
        }
    };
    
    const handleConnect = () => {
        setIsConnecting(true);
        setConnectedNumber('');
        clearAllIntervals();
        refreshQrCode();
        statusIntervalRef.current = setInterval(() => checkConnectionStatus(), 3000);
        qrRefreshIntervalRef.current = setInterval(refreshQrCode, 45000);
    };

    const handleDisconnect = async () => {
        setIsDisconnecting(true);
        clearAllIntervals();
        try {
            const response = await fetch('http://localhost:5000/api/bot/disconnect', {
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error('Falha ao solicitar a desconexão do bot.');
            }
            const result = await response.json();
            console.log(result.message);
            
            setIsConnected(false);
            setConnectedNumber('');
            setIsConnecting(false);
        } catch (error) {
            console.error("Erro ao desconectar:", error);
        } finally {
            setIsDisconnecting(false);
        }
    };

    useEffect(() => {
        checkConnectionStatus(true);
        return () => {
            clearAllIntervals();
        };
    }, []);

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
                {isConnected ? <Wifi className="h-5 w-5 text-green-500"/> : <WifiOff className="h-5 w-5 text-destructive"/>}
                <span className="font-semibold">Status</span>
              </div>
              <Badge variant={isConnected ? "default" : "destructive"} className={isConnected ? 'bg-green-500' : ''}>
                {isConnected ? "Conectado" : "Desconectado"}
              </Badge>
            </div>
            
            {isConnected && connectedNumber && (
              <div className="p-4 rounded-lg border text-sm">
                <p className="flex items-center gap-2"><Smartphone className="h-4 w-4 text-muted-foreground"/> Número Conectado: <strong>{connectedNumber}</strong></p>
              </div>
            )}

            {!isConnected && isConnecting && (
              <div className="flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-lg">
                {qrError ? (
                  <div className="text-center text-destructive space-y-2">
                    <AlertCircle className="h-8 w-8 mx-auto"/>
                    <p className="font-semibold">Erro ao carregar o QR Code</p>
                    <p className="text-xs">{qrError}</p>
                  </div>
                ) : qrCodeUrl ? (
                  <>
                    <QrCode className="h-6 w-6 mb-2 text-muted-foreground"/>
                    <p className="text-sm text-center mb-4">Leia o QR Code com o seu celular para conectar.</p>
                    <img src={qrCodeUrl} alt="QR Code do WhatsApp" className="w-56 h-56 rounded-lg" onError={() => setQrError('Não foi possível carregar a imagem.')} />
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin"/>
                    <span>Aguardando QR Code...</span>
                  </div>
                )}
              </div>
            )}
            
          </CardContent>
          <CardFooter>
            {isConnected ? (
              <Button className="w-full" variant="destructive" onClick={handleDisconnect} disabled={isDisconnecting}>
                {isDisconnecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <LogOut className="mr-2 h-4 w-4"/>}
                Desconectar
              </Button>
            ) : (
              <Button className="w-full bg-amber-500 hover:bg-amber-600" onClick={handleConnect} disabled={isConnecting}>
                {isConnecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Wifi className="mr-2 h-4 w-4"/>}
                {isConnecting ? "Conectando..." : "Conectar"}
              </Button>
            )}
          </CardFooter>
        </Card>
      </div>
    );
}