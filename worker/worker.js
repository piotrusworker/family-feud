// Cloudflare Worker: Workers AI binding + automatic game-log upload to GitHub.
// No API key or GitHub token in browser or repo. The GitHub token lives only
// as the Worker secret GITHUB_TOKEN (fine-grained PAT, this repo only,
// Contents: Read and write). Set it with: wrangler secret put GITHUB_TOKEN
// Deploy: wrangler deploy (see wrangler.toml). Free: 10,000 Neurons/day.
const REPO = 'piotrusworker/family-feud';
// Primary judge/generation model, plus a fallback retried whenever the
// primary returns empty, unparseable, or errors (the Gemma failure mode:
// reasoning burned the whole token cap and content came back empty).
const PRIMARY_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const FALLBACK_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';

async function runModel(env, prompt, { maxTokens = 16, temperature = 0 } = {}) {
  const attempts = [];
  for (const model of [PRIMARY_MODEL, FALLBACK_MODEL]) {
    const started = Date.now();
    try {
      const out = await env.AI.run(model, { messages: [{ role: 'user', content: prompt }], max_tokens: maxTokens, temperature });
      const text = String(out.response || out.choices?.[0]?.message?.content || out.result?.response || '');
      const usage = out.usage || out.result?.usage || null;
      attempts.push({ model, ms: Date.now() - started, empty: !text.trim(), usage });
      if (text.trim()) return { text, model, attempts, latencyMs: attempts.reduce((t, a) => t + a.ms, 0) };
      // Empty content: fall through and retry on the fallback model.
    } catch (e) {
      attempts.push({ model, ms: Date.now() - started, empty: true, error: String(e).slice(0, 200) });
    }
  }
  return { text: '', model: null, attempts, latencyMs: attempts.reduce((t, a) => t + a.ms, 0) };
}
const metaOf = r => ({ model: r.model, latencyMs: r.latencyMs, attempts: r.attempts });
const b64 = s => { const bytes = new TextEncoder().encode(s); let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b)); return btoa(bin); };

async function uploadLog(body, env, cors) {
  if (!env.GITHUB_TOKEN) return new Response(JSON.stringify({ ok: false, error: 'log-upload-not-configured' }), { status: 503, headers: cors });
  const session = String(body.session || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(session)) return new Response(JSON.stringify({ ok: false, error: 'bad-session' }), { status: 400, headers: cors });
  const started = new Date(body.startedAt || Date.now());
  if (isNaN(started) || Math.abs(Date.now() - started) > 7 * 864e5) return new Response(JSON.stringify({ ok: false, error: 'bad-started-at' }), { status: 400, headers: cors });
  const events = Array.isArray(body.events) ? body.events.slice(-2000) : null;
  if (!events || !events.length) return new Response(JSON.stringify({ ok: false, error: 'no-events' }), { status: 400, headers: cors });
  const payload = JSON.stringify({ session, startedAt: started.toISOString(), updatedAt: new Date().toISOString(), final: !!body.final, events }, null, 1);
  if (payload.length > 512 * 1024) return new Response(JSON.stringify({ ok: false, error: 'log-too-large' }), { status: 413, headers: cors });
  const d = started.toISOString().slice(0, 10).split('-');
  const path = `logs/${d[0]}/${d[1]}/${d[2]}/${session}.json`;
  const api = `https://api.github.com/repos/${REPO}/contents/${path}`;
  const headers = { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'family-feud-log-uploader', 'content-type': 'application/json' };
  for (let attempt = 0; attempt < 2; attempt++) {
    let sha;
    const cur = await fetch(api + '?ref=main', { headers });
    if (cur.ok) sha = (await cur.json()).sha;
    else if (cur.status !== 404) return new Response(JSON.stringify({ ok: false, error: 'github-read-' + cur.status }), { status: 502, headers: cors });
    const put = await fetch(api, { method: 'PUT', headers, body: JSON.stringify({ message: `Game log ${session}${body.final ? ' (final)' : ''}`, content: b64(payload), branch: 'main', ...(sha ? { sha } : {}) }) });
    if (put.ok) { const j = await put.json(); return new Response(JSON.stringify({ ok: true, path, commit: j.commit?.sha }), { headers: cors }); }
    if (put.status !== 409 && put.status !== 422) return new Response(JSON.stringify({ ok: false, error: 'github-write-' + put.status }), { status: 502, headers: cors });
    // 409/422: sha raced another upload of this session; re-read and retry once.
  }
  return new Response(JSON.stringify({ ok: false, error: 'github-conflict' }), { status: 502, headers: cors });
}

export default {
  async fetch(req, env) {
    const cors = {'access-control-allow-origin':'https://piotrusworker.github.io','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'content-type','content-type':'application/json'};
    if (req.method === 'OPTIONS') return new Response(null,{headers:cors});
    if (req.method !== 'POST') return new Response(JSON.stringify({index:-1}),{status:405,headers:cors});
    let body; try { body = await req.json(); } catch { return new Response(JSON.stringify({index:-1}),{status:400,headers:cors}); }
    if (body.mode === 'log') return uploadLog(body, env, cors);
    if (body.mode === 'generate') {
      const question = String(body.question||'').slice(0,200);
      const style = String(body.style||'Safe').slice(0,30);
      const revealed = (Array.isArray(body.revealed)?body.revealed:[]).slice(0,8).map(a=>String(a).slice(0,60));
      const tried = (Array.isArray(body.tried)?body.tried:[]).slice(-12).map(a=>String(a).slice(0,60));
      if (!question) return new Response(JSON.stringify({guess:''}),{headers:cors});
      const personas={Obvious:'Give the single most obvious, most common answer a survey of 100 people would say.',Safe:'Give a common, safe, ordinary answer most people might say.',Wildcard:'Give a less obvious but still plausible answer, thinking from a different angle.',Grandparent:'Answer as an older grandparent might, with older-generation common sense.',Teen:'Answer as a teenager might, with younger-generation common sense.',Chaotic:'Give an impulsive, quirky but still plausible answer.'};
      const prompt = `You are a Family Feud contestant. You do NOT know the board answers. Survey question: "${question}". Already revealed on the board: ${revealed.join(', ')||'none'}. Already guessed and wrong or used: ${tried.join(', ')||'none'}. ${personas[style]||personas.Safe} Reply with ONLY your answer, one to four plain words, no explanation, no quotes. Do not repeat a revealed or tried answer.`;
      const r = await runModel(env, prompt, { maxTokens: 64, temperature: 0.7 });
      const guess = r.text.split('\n')[0].replace(/[".]/g,'').trim().slice(0,60);
      if (!guess) return new Response(JSON.stringify({guess:'',error:'ai-unavailable',meta:metaOf(r)}),{status:502,headers:cors});
      return new Response(JSON.stringify({guess,meta:metaOf(r)}),{headers:cors});
    }
    const guess = String(body.guess||'').slice(0,60);
    const answers = (Array.isArray(body.answers)?body.answers:[]).slice(0,8).map(a=>a==null?null:String(a).slice(0,60));
    if (!guess || !answers.some(Boolean)) return new Response(JSON.stringify({index:-1}),{headers:cors});
    const prompt = `Family Feud answer judging. Guess: "${guess}". Board answers: ${answers.map((a,i)=>a?i+': '+a:null).filter(Boolean).join('; ')}. Most guesses match nothing; when in doubt reply -1. Reply with ONLY the index number if the guess clearly means the same thing as that board answer (synonym, euphemism, homophone or speech-recognition variant, spelling or word-form variant, or same topic/action described in more words; slash answers are alternatives, and extra object/context words do not change the action: curse out boss matches CUSS/TELL OFF, sex matches DURING NOOKIE, altar or alter matches THE WEDDING, talking about marriage matches PLAN'G WEDDING/KIDS, sleep matches YAWNS/FALLS ASLEEP). Related but different things do NOT count: fork is not spoon, dog is not cat. The guess must name the same action or thing, not something merely associated with it: not its contents or container (money is not WALLET), not a step before or after it (flirting is not KISSING, find a new job is not CUSS/TELL OFF), and not a part or place of a different answer (altar belongs to THE WEDDING, not PROPOSAL). If none match, reply -1.`;
    const r = await runModel(env, prompt, { maxTokens: 16, temperature: 0 });
    const m = r.text.match(/-?\d+/);
    if (!m) return new Response(JSON.stringify({index:-1,error:'judge-empty',meta:metaOf(r)}),{status:502,headers:cors});
    let index = parseInt(m[0],10);
    if (!(index>=0 && index<answers.length && answers[index])) index = -1;
    return new Response(JSON.stringify({index,meta:metaOf(r)}),{headers:cors});
  }
};
