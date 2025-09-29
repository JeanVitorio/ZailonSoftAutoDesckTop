import { app as r, BrowserWindow as f, ipcMain as S } from "electron";
import n from "node:path";
import { fileURLToPath as I } from "node:url";
import { fork as h } from "child_process";
import c from "node:fs";
const l = n.join(r.getPath("userData"), "app-log.txt");
function t(i) {
  c.existsSync(l) || c.writeFileSync(l, "");
  const a = (/* @__PURE__ */ new Date()).toISOString();
  c.appendFileSync(l, `${a} - ${i}
`);
}
try {
  c.existsSync(l) && c.unlinkSync(l);
} catch (i) {
  console.error("Falha ao limpar o log antigo:", i), t(`Falha ao limpar o log antigo: ${i}`);
}
const u = I(import.meta.url), d = n.dirname(u);
process.env.DIST = n.join(d, "../dist");
process.env.VITE_PUBLIC = r.isPackaged ? process.env.DIST : n.join(process.env.DIST, "../public");
let e, s = null;
const m = process.env.VITE_DEV_SERVER_URL;
function v() {
  var a, p;
  t("[MAIN] A tentar iniciar o servidor local...");
  const i = r.isPackaged ? n.join(process.resourcesPath, "electron", "chatbotZailo.cjs") : n.join(d, "..", "electron", "chatbotZailo.cjs");
  if (t(`[MAIN] O caminho do servidor foi resolvido para: ${i}`), !c.existsSync(i)) {
    t(`[MAIN] ERRO: O ficheiro do servidor não existe no caminho: ${i}`);
    return;
  }
  try {
    s = h(i, [], { stdio: ["pipe", "pipe", "pipe", "ipc"] }), t("[MAIN] Processo do servidor iniciado com sucesso."), (a = s.stdout) == null || a.on("data", (o) => {
      t(`[SERVER STDOUT] ${o.toString()}`);
    }), (p = s.stderr) == null || p.on("data", (o) => {
      t(`[SERVER STDERR] ERRO: ${o.toString()}`);
    }), s.on("message", (o) => {
      t(`[MAIN] Mensagem do servidor: ${JSON.stringify(o)}`), e && e.webContents.send("bot-status", o);
    }), s.on("exit", (o) => {
      t(`[MAIN] O processo do servidor terminou com o código ${o}`);
    }), s.on("error", (o) => {
      t(`[MAIN] Erro no processo do servidor: ${o.stack || o.message}`);
    });
  } catch (o) {
    t(`[MAIN] ERRO CRÍTICO ao iniciar o processo do servidor: ${o.stack || o.message}`);
  }
}
function g() {
  e = new f({
    width: 1200,
    height: 800,
    icon: n.join(process.env.VITE_PUBLIC, "icon.png"),
    webPreferences: {
      preload: n.join(d, "preload.js"),
      nodeIntegration: !1,
      contextIsolation: !0
    }
  }), e.setMenu(null), e.webContents.on("did-finish-load", () => {
    e == null || e.webContents.send("main-process-message", (/* @__PURE__ */ new Date()).toLocaleString());
  }), m ? e.loadURL(m) : e.loadFile(n.join(process.env.DIST, "index.html"));
}
r.on("ready", () => {
  v(), g();
});
r.on("window-all-closed", () => {
  s && s.kill(), process.platform !== "darwin" && (r.quit(), e = null);
});
r.on("activate", () => {
  f.getAllWindows().length === 0 && g();
});
S.on("bot-status", (i, a) => {
  e && e.webContents.send("bot-status", a);
});
