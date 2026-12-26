// The website copy of the app. There is no server and no AI here: it reads saved results, and your changes stay in this tab.
window.QA_DEMO = true;
{
  const real = window.fetch.bind(window), seen = new Map(), base = new URL("./", location.href.split("#")[0]);
  const file = async p => { if (!seen.has(p)) { const r = await real(new URL("saved/" + p, base)); if (!r.ok) throw new Error("not saved"); seen.set(p, await r.json()); } return structuredClone(seen.get(p)); };
  const answer = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } }), no = m => answer({ error: m }, 400);
  window.fetch = async (u, o = {}) => {
    const p = String(u); if (!p.startsWith("/api/")) return real(u, o); const method = o.method || "GET", id = /^\/api\/calls\/([\w.-]+)/.exec(p)?.[1];
    try {
      if (method === "GET" && p.endsWith("/audio")) return real(new URL(id ? `saved/sound/${id}.m4a` : `saved/noise/${p.split("/").slice(3, 5).join("-")}.m4a`, base));
      if (method === "GET") return answer(await file(p.slice(5) + ".json"));
      if (method === "PUT" && p.endsWith("/review")) {
        const next = JSON.parse(o.body), c = await file(`calls/${id}.json`), list = await file("calls.json"), row = list.calls.find(x => x.id === id);
        if (Object.keys(next.edits).length) return no("Rewriting a line needs the full app, which speaks it again. Flags and verdicts work here.");
        c.review = next; if (c.tags) c.tags = { ...c.tags, ...Object.fromEntries(Object.entries(next.tags || {}).filter(([, v]) => v)) }; Object.assign(row, { flags: next.flags.length, verdict: next.verdict }); seen.set(`calls/${id}.json`, c); seen.set("calls.json", list); return answer(structuredClone(c));
      }
    } catch { return no("That isn't in the demo."); }
    return no("This needs the full app and its AI. The demo shows saved results.");
  };
}
