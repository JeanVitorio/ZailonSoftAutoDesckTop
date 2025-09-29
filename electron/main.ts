// electron/main.ts
import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fork } from 'child_process';
import fs from 'node:fs';

// --- Configuração do Logging ---
const logPath = path.join(app.getPath('userData'), 'app-log.txt');
function writeToLog(message: string) {
  // Limpa o log antigo no início para facilitar a leitura
  if (!fs.existsSync(logPath)) {
    fs.writeFileSync(logPath, '');
  }
  const timestamp = new Date().toISOString();
  fs.appendFileSync(logPath, `${timestamp} - ${message}\n`);
}

// Limpa o log ao iniciar a aplicação
try {
  if (fs.existsSync(logPath)) {
    fs.unlinkSync(logPath);
  }
} catch (e) {
  console.error('Falha ao limpar o log antigo:', e);
  writeToLog(`Falha ao limpar o log antigo: ${e}`);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

process.env.DIST = path.join(__dirname, '../dist');
process.env.VITE_PUBLIC = app.isPackaged ? process.env.DIST : path.join(process.env.DIST, '../public');

let win: BrowserWindow | null;
let serverProcess: any = null;

const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];

function startLocalServer() {
  writeToLog('[MAIN] A tentar iniciar o servidor local...');
  
  const serverPath = app.isPackaged
    ? path.join(process.resourcesPath, 'electron', 'chatbotZailo.cjs') // Caminho em produção
    : path.join(__dirname, '..', 'electron', 'chatbotZailo.cjs');       // Caminho em desenvolvimento
    
  writeToLog(`[MAIN] O caminho do servidor foi resolvido para: ${serverPath}`);

  if (!fs.existsSync(serverPath)) {
    writeToLog(`[MAIN] ERRO: O ficheiro do servidor não existe no caminho: ${serverPath}`);
    return;
  }

  try {
    // Capturar stdout e stderr do processo filho
    serverProcess = fork(serverPath, [], { stdio: ['pipe', 'pipe', 'pipe', 'ipc'] });
    writeToLog('[MAIN] Processo do servidor iniciado com sucesso.');

    serverProcess.stdout?.on('data', (data: any) => {
        writeToLog(`[SERVER STDOUT] ${data.toString()}`);
    });

    serverProcess.stderr?.on('data', (data: any) => {
        writeToLog(`[SERVER STDERR] ERRO: ${data.toString()}`);
    });

    serverProcess.on('message', (message: any) => {
      writeToLog(`[MAIN] Mensagem do servidor: ${JSON.stringify(message)}`);
      if (win) {
        win.webContents.send('bot-status', message); // Enviar mensagem ao frontend
      }
    });

    serverProcess.on('exit', (code: number) => {
      writeToLog(`[MAIN] O processo do servidor terminou com o código ${code}`);
    });

    serverProcess.on('error', (err: Error) => {
        writeToLog(`[MAIN] Erro no processo do servidor: ${err.stack || err.message}`);
    });

  } catch (err: any) {
    writeToLog(`[MAIN] ERRO CRÍTICO ao iniciar o processo do servidor: ${err.stack || err.message}`);
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: path.join(process.env.VITE_PUBLIC, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.setMenu(null);

  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString());
  });

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(process.env.DIST, 'index.html'));
  }
}

app.on('ready', () => {
  startLocalServer();
  createWindow();
});

app.on('window-all-closed', () => {
  if (serverProcess) {
    serverProcess.kill();
  }
  if (process.platform !== 'darwin') {
    app.quit();
    win = null;
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Encaminhar mensagens do processo filho para o frontend
ipcMain.on('bot-status', (event, message) => {
  if (win) {
    win.webContents.send('bot-status', message);
  }
});