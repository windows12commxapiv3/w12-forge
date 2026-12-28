// scripts/check.mjs · Node 18+
// node scripts/check.mjs https://w12-forge.netlify.app tu-usuario/w12-forge
// Con GITHUB_TOKEN comprueba ademas el repo y el workflow.
import { writeFile } from "node:fs/promises";
const site = (process.argv[2] || "").replace(/\/+$/, "");
const repo = process.argv[3];
if (!site) { console.error("Uso: node scripts/check.mjs <url> [usuario/repo]"); process.exit(2); }
const out = [];
const add = (name, ok, detail = "") => { out.push({ name, ok, detail }); console.log((ok ? "BIEN  " : "MAL   ") + name + (detail ? " · " + detail : "")); };
let html = "", head = null;
try { const r = await fetch(site, { redirect: "follow" }); head = r.headers; html = await r.text();
  add("La web responde", r.status === 200, "HTTP " + r.status); } catch (e) { add("La web responde", false, e.message); }
if (head) for (const h of ["content-security-policy","x-frame-options","x-content-type-options","referrer-policy"])
  add("Cabecera " + h, Boolean(head.get(h)), head.get(h) ? "presente" : "falta");
if (html) {
  for (const id of ["nav","wrap","editor","deck","gateCols","term","files","hist","qaList","audit","sp"])
    add("Elemento #" + id, html.includes('id="' + id + '"'));
  add("Nucleo W12 presente", html.includes("W12 CORE"));
  add("Asistente IA presente", html.includes("advise("));
  add("Portador de 7 archivos", html.includes("KIT_FILES") || html.includes("kitFiles"));
  add("Python con sangria", /def banner\(\)[^\n]*\n {4}/.test(html));
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
  add("IDs unicos", dup.length === 0, dup.join(",") || "sin duplicados");
}
try { const r = await fetch(site + "/api/gh?action=health", { headers: { accept: "application/json" } });
  const j = await r.json();
  add("Puente /api/gh activo", r.ok && j.ok === true, "HTTP " + r.status);
  add("Device Flow", Boolean(j.device_flow), j.device_flow ? "si" : "no (usa PAT)");
} catch (e) { add("Puente /api/gh activo", false, e.message); }
for (const p of ["/netlify.toml","/forge.yml","/LEEME-PRIMERO.txt","/scripts/check.mjs"]) {
  try { const r = await fetch(site + p, { cache: "no-store" }); add("Publicado " + p, r.ok, "HTTP " + r.status); }
  catch (e) { add("Publicado " + p, false, e.message); }
}
if (repo && process.env.GITHUB_TOKEN) {
  const H = { authorization: "Bearer " + process.env.GITHUB_TOKEN, accept: "application/vnd.github+json" };
  try {
    const r = await fetch("https://api.github.com/repos/" + repo, { headers: H }); const j = await r.json();
    add("Repositorio accesible", r.ok, j.full_name || "HTTP " + r.status);
    add("Permiso de escritura", Boolean(j.permissions && j.permissions.push));
    const w = await fetch("https://api.github.com/repos/" + repo + "/actions/workflows", { headers: H }); const wj = await w.json();
    add("Workflow forge.yml activo", (wj.workflows || []).some(x => /forge\.yml$/.test(x.path || "")));
  } catch (e) { add("API de GitHub", false, e.message); }
}
const bad = out.filter(x => !x.ok);
await writeFile("informe.json", JSON.stringify({ site, repo, cuando: new Date().toISOString(), total: out.length, fallos: bad.length, detalle: out }, null, 2));
console.log("\n" + (out.length - bad.length) + "/" + out.length + " correctas · informe.json");
process.exit(bad.length ? 1 : 0);