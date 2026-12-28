// netlify/functions/gh-bridge.js · Node 20 · Netlify Functions v2
// Puente Netlify <-> GitHub. github.com no envia CORS para el Device Flow,
// asi que el intercambio de codigo vive aqui. Nada mas.
//
// Variables de entorno en Netlify:
//   GH_CLIENT_ID        OAuth App con "Enable Device Flow"  (opcional)
//   GH_ENTERPRISE_HOST  ej. https://github.mi-empresa.mx     (opcional)
//
// Sin GH_CLIENT_ID la app sigue funcionando con PAT manual.
// El token NUNCA se escribe en los logs de esta funcion.

export const config = { path: "/api/gh" };

const json = (o, s = 200) => new Response(JSON.stringify(o), {
  status: s, headers: { "content-type": "application/json", "cache-control": "no-store" }
});
const host = () => (process.env.GH_ENTERPRISE_HOST || "https://github.com").replace(/\/+$/, "");
const api  = () => host() === "https://github.com" ? "https://api.github.com" : host() + "/api/v3";

export default async (req) => {
  const q = new URL(req.url).searchParams;
  const id = process.env.GH_CLIENT_ID;
  const a = q.get("action") || "health";

  if (a === "health") return json({
    ok: true, host: host(), api: api(),
    device_flow: Boolean(id), client_id_present: Boolean(id), pat_fallback: true
  });

  if (!id) return json({ error: "GH_CLIENT_ID no configurado. Usa el acceso por PAT." }, 501);
  const H = { accept: "application/json", "content-type": "application/json" };

  if (a === "code") {
    const r = await fetch(host() + "/login/device/code", {
      method: "POST", headers: H,
      body: JSON.stringify({ client_id: id, scope: "repo workflow" })
    });
    return json(await r.json(), r.status);
  }

  if (a === "poll") {
    const dc = q.get("device_code");
    if (!dc) return json({ error: "device_code requerido" }, 400);
    const r = await fetch(host() + "/login/oauth/access_token", {
      method: "POST", headers: H,
      body: JSON.stringify({ client_id: id, device_code: dc,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code" })
    });
    const j = await r.json();
    if (j.access_token) return json({ access_token: j.access_token, api: api() });
    return json({ error: j.error || "pending" });
  }

  return json({ error: "accion desconocida", acciones: ["health", "code", "poll"] }, 400);
};