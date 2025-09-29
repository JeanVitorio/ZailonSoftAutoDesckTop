// electron/chatbotZailo.cjs
// ===================================================================
// =================== ZailonSoft WhatsApp Bot v2.3 ==================
// =================== Com Lógica de Mensagens Completa ===============
// ===================================================================
const qrcode = require('qrcode');
const { Client, MessageMedia, LocalAuth } = require('whatsapp-web.js');
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');

const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY, BOT_OWNER_USER_ID } = process.env;

console.log('[BOT] Verificando variáveis de ambiente...');
if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_KEY || !BOT_OWNER_USER_ID) {
    console.error('[BOT] ERRO CRÍTICO: As variáveis de ambiente do Supabase não foram definidas. Verifique seu arquivo .env');
    process.send({ type: 'error', message: 'Variáveis de ambiente ausentes.' });
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const documentsFolder = path.join(__dirname, 'documents');
if (!fs.existsSync(documentsFolder)) {
    fs.mkdirSync(documentsFolder, { recursive: true });
    console.log('[BOT] Pasta documents criada:', documentsFolder);
}

let isBotReady = false;
let storeData = {};
let carData = { modelos: [] };
let storeId = null;

// Estado do bot para comunicação com o frontend
let botStatus = {
    isRunning: true,
    isReady: false,
    qrCodeUrl: null,
    connectedNumber: null,
    message: 'Inicializando bot...',
};

function getTimestamp() { return new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }); }
function parseCurrency(text) { if (!text) return 0; const cleanValue = String(text).replace(/R\$\s?/, '').replace(/\./g, '').replace(',', '.'); return parseFloat(cleanValue) || 0; }
function formatCurrency(value) { if (value === null || value === undefined) return 'N/A'; return `R$ ${parseFloat(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function extractNumber(text) { if (!text) return null; const match = text.match(/\d+/); return match ? parseInt(match[0], 10) : null; }
function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
const VOLTAR_KEYWORD = '(Digite *"voltar"* a qualquer momento para retornar ao passo anterior)';

async function loadStoreAndCarData() {
    console.log(`[BOT] Buscando dados do estabelecimento no Supabase...`);
    try {
        const { data, error } = await supabaseAdmin.from('stores').select('*').eq('user_id', BOT_OWNER_USER_ID).single();
        if (error || !data) {
            console.error(`[BOT] CRÍTICO: Não foi possível carregar dados da loja. Erro:`, error?.message);
            throw new Error(`Não foi possível carregar dados da loja: ${error?.message}`);
        }
        storeData = { loja: { nome: data.name, atendente: data.attendant_name }, vendedores: data.sellers || [] };
        storeId = data.id;
        console.log(`[BOT] Dados da loja "${data.name}" carregados.`);
        process.send({ type: 'log', message: `Dados da loja "${data.name}" carregados.` });

        if (!storeId) { throw new Error("Não é possível carregar carros sem um ID de loja."); }
        console.log(`[BOT] Buscando catálogo de veículos...`);
        const { data: vehicles, error: carError } = await supabaseAdmin.from('vehicles').select('*').eq('store_id', storeId);
        if (carError) { throw new Error(`Erro ao buscar veículos: ${carError.message}`); }
        carData = { modelos: vehicles.map(v => ({ nome: v.name, ano: v.year, preco: v.price, descricao: v.description, imagens: v.images || [] })) };
        console.log(`[BOT] ${vehicles.length} veículos carregados.`);
        process.send({ type: 'log', message: `${vehicles.length} veículos carregados.` });
    } catch (error) {
        console.error('[BOT] Erro ao carregar dados:', error.message);
        process.send({ type: 'error', message: `Erro ao carregar dados: ${error.message}` });
        throw error;
    }
}

const client = new Client({
    authStrategy: new LocalAuth({ clientId: BOT_OWNER_USER_ID }),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    },
});

client.on('qr', async (qr) => {
    console.log(`[BOT] QR Code gerado.`);
    isBotReady = false;
    botStatus.isReady = false;
    try {
        const qrCodeBuffer = await qrcode.toBuffer(qr, { scale: 4 });
        const fileName = `${BOT_OWNER_USER_ID}_qrcode.png`;
        const { error: uploadError } = await supabase.storage.from('qr-code').upload(fileName, qrCodeBuffer, { contentType: 'image/png', upsert: true });
        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage.from('qr-code').getPublicUrl(fileName);
        botStatus.qrCodeUrl = `${publicUrlData.publicUrl}?t=${Date.now()}`;
        botStatus.message = 'QR Code gerado. Escaneie para conectar.';
        process.send({ type: 'qr', url: botStatus.qrCodeUrl });
    } catch (error) {
        console.error(`[BOT] Erro ao salvar o QR Code:`, error.message);
        botStatus.message = `Erro ao gerar QR Code: ${error.message}`;
        process.send({ type: 'error', message: `Erro ao gerar QR Code: ${error.message}` });
    }
});

client.on('ready', async () => {
    console.log(`[BOT] Bot está online e pronto!`);
    isBotReady = true;
    botStatus.isReady = true;
    botStatus.qrCodeUrl = null;
    botStatus.connectedNumber = client.info.wid.user;
    botStatus.message = 'Bot conectado ao WhatsApp!';
    process.send({ type: 'ready', number: botStatus.connectedNumber });
});

client.on('disconnected', (reason) => {
    console.log(`[BOT] Bot desconectado:`, reason);
    isBotReady = false;
    botStatus.isReady = false;
    botStatus.qrCodeUrl = null;
    botStatus.connectedNumber = null;
    botStatus.message = `Bot desconectado: ${reason}`;
    process.send({ type: 'disconnected', reason });
});

// Configuração do servidor Express
const app = express();
app.use(cors());
app.use(express.json());

app.get('/status', (req, res) => {
    console.log('[BOT] Requisição para /status recebida.');
    res.json(botStatus);
});

app.post('/start-bot', async (req, res) => {
    console.log('[BOT] Requisição para /start-bot recebida.');
    try {
        if (!botStatus.isRunning) {
            await startBot();
            botStatus.isRunning = true;
            botStatus.message = 'Bot iniciado com sucesso.';
            res.json({ success: true, message: 'Bot iniciado.' });
            process.send({ type: 'log', message: 'Bot iniciado via /start-bot.' });
        } else {
            res.json({ success: true, message: 'Bot já está rodando.' });
        }
    } catch (error) {
        console.error('[BOT] Erro ao iniciar o bot:', error.message);
        botStatus.message = `Erro ao iniciar o bot: ${error.message}`;
        res.status(500).json({ success: false, message: botStatus.message });
        process.send({ type: 'error', message: `Erro ao iniciar o bot: ${error.message}` });
    }
});

app.post('/stop-bot', async (req, res) => {
    console.log('[BOT] Requisição para /stop-bot recebida.');
    try {
        if (botStatus.isRunning) {
            await client.destroy();
            botStatus.isRunning = false;
            botStatus.isReady = false;
            botStatus.qrCodeUrl = null;
            botStatus.connectedNumber = null;
            botStatus.message = 'Bot parado.';
            res.json({ success: true, message: 'Bot parado com sucesso.' });
            process.send({ type: 'log', message: 'Bot parado via /stop-bot.' });
        } else {
            res.json({ success: true, message: 'Bot já está parado.' });
        }
    } catch (error) {
        console.error('[BOT] Erro ao parar o bot:', error.message);
        botStatus.message = `Erro ao parar o bot: ${error.message}`;
        res.status(500).json({ success: false, message: botStatus.message });
        process.send({ type: 'error', message: `Erro ao parar o bot: ${error.message}` });
    }
});

// Iniciar o servidor
const PORT = 4000;
app.listen(PORT, () => {
    console.log(`[BOT] Servidor rodando em http://localhost:${PORT}`);
    process.send({ type: 'log', message: `Servidor Express iniciado na porta ${PORT}` });
}).on('error', (error) => {
    console.error(`[BOT] Erro ao iniciar o servidor Express: ${error.message}`);
    process.send({ type: 'error', message: `Erro ao iniciar o servidor Express: ${error.message}` });
});

// Funções auxiliares fictícias (substitua pelas suas implementações reais)
async function getClientState(chatId, client) {
    console.log(`[BOT] getClientState chamado para ${chatId}`);
    return { bot_data: { state: 'leed_recebido' } }; // Placeholder
}

async function updateClientState(chatId, data) {
    console.log(`[BOT] updateClientState chamado para ${chatId}:`, data);
    // Placeholder
}

async function findCarByName(text) {
    console.log(`[BOT] findCarByName chamado com texto: ${text}`);
    return []; // Placeholder
}

async function sendCarList(chatId, client) {
    console.log(`[BOT] sendCarList chamado para ${chatId}`);
    await client.sendMessage(chatId, 'Lista de carros indisponível no momento.');
}

async function sendCarDetailsAndAskForConfirmation(chatId, car, client) {
    console.log(`[BOT] sendCarDetailsAndAskForConfirmation chamado para ${chatId}, carro: ${car.nome}`);
    await client.sendMessage(chatId, `Detalhes do carro ${car.nome} indisponíveis no momento.`);
}

function detectInterestIntent(text) {
    console.log(`[BOT] detectInterestIntent chamado com texto: ${text}`);
    return text.toLowerCase().includes('lista') ? 'ver_lista' : null; // Placeholder
}

function detectGreetingIntent(text) {
    console.log(`[BOT] detectGreetingIntent chamado com texto: ${text}`);
    return text.toLowerCase().includes('olá') || text.toLowerCase().includes('oi'); // Placeholder
}

function detectConfirmationIntent(text) {
    console.log(`[BOT] detectConfirmationIntent chamado com texto: ${text}`);
    return text.toLowerCase().includes('sim') ? 'confirmar' : text.toLowerCase().includes('não') ? 'negar' : null; // Placeholder
}

async function resetClientState(chatId, client) {
    console.log(`[BOT] resetClientState chamado para ${chatId}`);
    // Placeholder
}

function normalizeText(text) {
    console.log(`[BOT] normalizeText chamado com texto: ${text}`);
    return text.toLowerCase().trim(); // Placeholder
}

// Iniciar o bot
async function startBot() {
    try {
        console.log(`[BOT] Iniciando o bot...`);
        process.send({ type: 'log', message: 'Iniciando o bot...' });
        await loadStoreAndCarData();
        console.log(`[BOT] Preparando para inicializar o cliente WhatsApp...`);
        process.send({ type: 'log', message: 'Preparando para inicializar o cliente WhatsApp...' });
        await client.initialize();
        console.log(`[BOT] client.initialize() foi chamado com sucesso.`);
        process.send({ type: 'log', message: 'client.initialize() chamado com sucesso.' });
    } catch (err) {
        console.error(`[BOT] Erro fatal durante a inicialização (startBot):`, err.message);
        botStatus.message = `Erro ao iniciar o bot: ${err.message}`;
        process.send({ type: 'error', message: `Erro ao iniciar o bot: ${err.message}` });
        process.exit(1);
    }
}

startBot();

process.on('uncaughtException', (err) => {
    console.error('[BOT] Exceção não capturada!', err);
    botStatus.message = `Exceção não capturada: ${err.message}`;
    process.send({ type: 'error', message: `Exceção não capturada: ${err.message}` });
    process.exit(1);
});