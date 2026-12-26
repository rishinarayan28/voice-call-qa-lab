#!/usr/bin/env node
// npm run demo : opens the saved-calls website on this computer. It needs only Node, no AI and no voices.
import http from "node:http"; import { readFile } from "node:fs/promises"; import { join, normalize, sep } from "node:path"; import { fileURLToPath } from "node:url";
const site = fileURLToPath(new URL("../demo/site/", import.meta.url)), PORT = +process.env.PORT || 4174, types = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json; charset=utf-8", m4a: "audio/mp4", woff2: "font/woff2" };
export const server = http.createServer(async (q, r) => { try { if (q.method !== "GET") throw 0; const f = join(site, normalize("/" + decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"))); if (!f.startsWith(site.endsWith(sep) ? site : site + sep)) throw 0; const d = await readFile(f); r.writeHead(200, { "Content-Type": types[f.split(".").pop()] || "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" }); r.end(d); } catch { r.writeHead(404); r.end("Not found"); } });
server.listen(PORT, "127.0.0.1", () => console.log(`Demo: http://localhost:${PORT}`));
