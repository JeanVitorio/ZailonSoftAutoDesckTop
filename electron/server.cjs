require('dotenv').config();
const express = require('express');
const { fork } = require('child_process');
const path = require('path');
const cors = require('cors');

const app = express();
const port = 4000;

app.use(cors());

let botProcess = null;
let botStatus = {
  isRunning: false,
  isReady: false,
  qrCodeUrl: null,
  connectedNumber: null,
  message: 'Bot está desligado.'
};

app.post('/start-bot', (req, res) => {
  if (botProcess) {
    return res.status(400).json({ message: 'O bot já está em execução.' });
  }

  console.log('[SERVER] Iniciando o processo do bot...');
  const botScriptPath = path.join(__dirname, 'chatbotZailo.cjs');
  
  botProcess = fork(botScriptPath, [], {
    env: process.env,
    // Adiciona stdio para capturar logs em tempo real
    stdio: ['pipe', 'pipe', 'pipe', 'ipc'] 
  });

  botStatus.isRunning = true;
  botStatus.message = 'Iniciando bot...';

  // --- CAPTURA DE LOGS E ERROS ---
  botProcess.stdout.on('data', (data) => {
    console.log(`[LOG DO BOT]: ${data.toString()}`);
  });

  botProcess.stderr.on('data', (data) => {
    console.error(`[ERRO DO BOT]: ${data.toString()}`);
    botStatus.message = `Erro ao iniciar: ${data.toString()}`;
  });
  
  botProcess.on('error', (err) => {
    console.error('[SERVER] Falha ao iniciar subprocesso do bot.', err);
  });
  // --- FIM DA CAPTURA ---

  botProcess.on('message', (msg) => {
    console.log('[SERVER] Mensagem recebida do bot:', msg);
    if (msg.type === 'qr') {
      botStatus.qrCodeUrl = msg.url;
      botStatus.isReady = false;
      botStatus.message = 'QR Code recebido. Aguardando escaneamento.';
    } else if (msg.type === 'ready') {
      botStatus.isReady = true;
      botStatus.qrCodeUrl = null;
      botStatus.connectedNumber = msg.number;
      botStatus.message = 'Bot conectado e pronto!';
    } else if (msg.type === 'disconnected') {
      botStatus.isReady = false;
      botStatus.isRunning = true;
      botStatus.message = 'Bot desconectado. Tentando reconectar...';
      botStatus.connectedNumber = null;
    } else if (msg.type === 'error') {
        botStatus.message = `Erro no bot: ${msg.message}`;
    }
  });

  botProcess.on('exit', (code) => {
    console.log(`[SERVER] Processo do bot foi encerrado com código ${code}.`);
    botProcess = null;
    botStatus.isRunning = false;
    botStatus.isReady = false;
    botStatus.qrCodeUrl = null;
    botStatus.connectedNumber = null;
    botStatus.message = 'Bot foi desligado.';
  });

  res.json({ message: 'Comando para iniciar o bot enviado.' });
});

app.post('/stop-bot', (req, res) => {
  if (!botProcess) {
    return res.status(400).json({ message: 'O bot não está em execução.' });
  }

  console.log('[SERVER] Parando o processo do bot...');
  botProcess.kill('SIGINT');
  res.json({ message: 'Comando para parar o bot enviado.' });
});

app.get('/status', (req, res) => {
  res.json(botStatus);
});

app.listen(port, () => {
    console.log(`[SERVER] Servidor de controle do bot rodando em http://localhost:${port}`);
});

