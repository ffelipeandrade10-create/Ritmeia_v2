import assert from "node:assert/strict";
import handler from "../.netlify/functions-internal/server/server.mjs";
for (const path of [
  "/",
  "/login?next=%2F",
  "/api/health",
  "/api/nfse/status",
  "/ordem/exemplo",
  "/financeiro",
]) {
  const res = await handler(new Request("https://example.invalid" + path));
  assert.equal(res.status, 200, path);
  if (path === "/api/health") assert.equal((await res.json()).ok, true);
  else if (path === "/api/nfse/status") assert.equal((await res.json()).enabled, false);
  else assert.match(await res.text(), /Ritmeia/);
}
console.log("Netlify · rotas e emissão desativada OK");
