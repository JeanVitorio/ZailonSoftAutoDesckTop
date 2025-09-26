import { app as n, BrowserWindow as s } from "electron";
import o from "node:path";
import { fileURLToPath as a } from "node:url";
const l = a(import.meta.url), t = o.dirname(l);
process.env.DIST = o.join(t, "../dist");
process.env.VITE_PUBLIC = n.isPackaged ? process.env.DIST : o.join(process.env.DIST, "../public");
let e;
const i = process.env.VITE_DEV_SERVER_URL;
function r() {
  e = new s({
    width: 1200,
    height: 800,
    // CORREÇÃO: Apontar para o novo ícone .png na pasta public
    icon: o.join(process.env.VITE_PUBLIC, "icon.png"),
    webPreferences: {
      preload: o.join(t, "preload.js"),
      nodeIntegration: !1,
      contextIsolation: !0
    }
  }), e.setMenu(null), e.webContents.on("did-finish-load", () => {
    e == null || e.webContents.send("main-process-message", (/* @__PURE__ */ new Date()).toLocaleString());
  }), i ? e.loadURL(i) : e.loadFile(o.join(process.env.DIST, "index.html"));
}
n.on("ready", r);
n.on("window-all-closed", () => {
  process.platform !== "darwin" && (n.quit(), e = null);
});
n.on("activate", () => {
  s.getAllWindows().length === 0 && r();
});
