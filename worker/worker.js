// Cloudflare Worker: Workers AI binding, no API key in browser or repo.
// Deploy: wrangler deploy (see wrangler.toml). Free: 10,000 Neurons/day.
export default {
  async fetch(req, env) {
    const cors = {'access-control-allow-origin':'https://piotrusworker.github.io','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'content-type','content-type':'application/json'};
    if (req.method === 'OPTIONS') return new Response(null,{headers:cors});
    if (req.method !== 'POST') return new Response(JSON.stringify({index:-1}),{status:405,headers:cors});
    let body; try { body = await req.json(); } catch { return new Response(JSON.stringify({index:-1}),{status:400,headers:cors}); }
    const guess = String(body.guess||'').slice(0,60);
    const answers = (Array.isArray(body.answers)?body.answers:[]).slice(0,8).map(a=>a==null?null:String(a).slice(0,60));
    if (!guess || !answers.some(Boolean)) return new Response(JSON.stringify({index:-1}),{headers:cors});
    const prompt = `Family Feud answer judging. Guess: "${guess}". Board answers: ${answers.map((a,i)=>a?i+': '+a:null).filter(Boolean).join('; ')}. Reply with ONLY the index number if the guess means the same thing as that board answer (synonym, spelling or word-form variant). Related but different things do NOT count: fork is not spoon, dog is not cat. If none match, reply -1.`;
    try {
      const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {messages:[{role:'user',content:prompt}], max_tokens:8, temperature:0});
      const m = String(out.response||'').match(/-?\d+/);
      let index = m ? parseInt(m[0],10) : -1;
      if (!(index>=0 && index<answers.length && answers[index])) index = -1;
      return new Response(JSON.stringify({index}),{headers:cors});
    } catch(e) { return new Response(JSON.stringify({index:-1,error:'ai-unavailable'}),{status:502,headers:cors}); }
  }
};
