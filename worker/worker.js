// Cloudflare Worker: Workers AI binding, no API key in browser or repo.
// Deploy: wrangler deploy (see wrangler.toml). Free: 10,000 Neurons/day.
export default {
  async fetch(req, env) {
    const cors = {'access-control-allow-origin':'https://piotrusworker.github.io','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'content-type','content-type':'application/json'};
    if (req.method === 'OPTIONS') return new Response(null,{headers:cors});
    if (req.method !== 'POST') return new Response(JSON.stringify({index:-1}),{status:405,headers:cors});
    let body; try { body = await req.json(); } catch { return new Response(JSON.stringify({index:-1}),{status:400,headers:cors}); }
    if (body.mode === 'generate') {
      const question = String(body.question||'').slice(0,200);
      const style = String(body.style||'Safe').slice(0,30);
      const revealed = (Array.isArray(body.revealed)?body.revealed:[]).slice(0,8).map(a=>String(a).slice(0,60));
      const tried = (Array.isArray(body.tried)?body.tried:[]).slice(-12).map(a=>String(a).slice(0,60));
      if (!question) return new Response(JSON.stringify({guess:''}),{headers:cors});
      const personas={Obvious:'Give the single most obvious, most common answer a survey of 100 people would say.',Safe:'Give a common, safe, ordinary answer most people might say.',Wildcard:'Give a less obvious but still plausible answer, thinking from a different angle.',Grandparent:'Answer as an older grandparent might, with older-generation common sense.',Teen:'Answer as a teenager might, with younger-generation common sense.',Chaotic:'Give an impulsive, quirky but still plausible answer.'};
      const prompt = `You are a Family Feud contestant. You do NOT know the board answers. Survey question: "${question}". Already revealed on the board: ${revealed.join(', ')||'none'}. Already guessed and wrong or used: ${tried.join(', ')||'none'}. ${personas[style]||personas.Safe} Reply with ONLY your answer, one to four plain words, no explanation, no quotes. Do not repeat a revealed or tried answer.`;
      try {
        const out = await env.AI.run('@cf/google/gemma-4-26b-a4b-it', {messages:[{role:'user',content:prompt}], max_tokens:1024, temperature:0.7});
        const text = out.response || out.choices?.[0]?.message?.content || '';
        const guess = String(text).split('\n')[0].replace(/[".]/g,'').trim().slice(0,60);
        return new Response(JSON.stringify({guess}),{headers:cors});
      } catch(e) { return new Response(JSON.stringify({guess:'',error:'ai-unavailable'}),{status:502,headers:cors}); }
    }
    const guess = String(body.guess||'').slice(0,60);
    const answers = (Array.isArray(body.answers)?body.answers:[]).slice(0,8).map(a=>a==null?null:String(a).slice(0,60));
    if (!guess || !answers.some(Boolean)) return new Response(JSON.stringify({index:-1}),{headers:cors});
    const prompt = `Family Feud answer judging. Guess: "${guess}". Board answers: ${answers.map((a,i)=>a?i+': '+a:null).filter(Boolean).join('; ')}. Reply with ONLY the index number if the guess means the same thing as that board answer (synonym, spelling or word-form variant). Related but different things do NOT count: fork is not spoon, dog is not cat. If none match, reply -1.`;
    try {
      const out = await env.AI.run('@cf/google/gemma-4-26b-a4b-it', {messages:[{role:'user',content:prompt}], max_tokens:1024, temperature:0});
      const text = out.response || out.choices?.[0]?.message?.content || out.result?.response || ''; const m = String(text).match(/-?\d+/);
      let index = m ? parseInt(m[0],10) : -1;
      if (!(index>=0 && index<answers.length && answers[index])) index = -1;
      return new Response(JSON.stringify({index}),{headers:cors});
    } catch(e) { return new Response(JSON.stringify({index:-1,error:'ai-unavailable'}),{status:502,headers:cors}); }
  }
};
