// Extensive live test of the answer judge Worker.
// Usage: node tests/judge-suite.mjs [workerUrl]
// Sends known match/reject cases straight to the API (local aliases bypassed)
// and reports accuracy by category, latency, empty-response rate, fallback
// use, token usage when the Worker returns it, and a free-quota estimate.
// Each case is one judged answer, like one non-exact guess in a game.
const URL_ = process.argv[2] || 'https://family-feud-match.piotrusworker.workers.dev';
const C = (cat, guess, answers, expect) => ({ cat, guess, answers, expect });
const CASES = [
  // Synonyms / euphemisms (should match)
  C('synonym', 'sex', ['THE WEDDING!', 'DURING NOOKIE', 'CRY'], 1),
  C('synonym', 'cell', ['PHONE', 'KEYS', 'WALLET'], 0),
  C('synonym', 'sofa', ['TABLE', 'COUCH', 'LAMP'], 1),
  C('synonym', 'automobile', ['BICYCLE', 'BUS', 'CAR'], 2),
  C('synonym', 'kids', ['CHILDREN', 'PETS', 'NEIGHBORS'], 0),
  C('synonym', 'fridge', ['OVEN', 'REFRIGERATOR', 'SINK'], 1),
  C('synonym', 'cop', ['DOCTOR', 'POLICE OFFICER', 'TEACHER'], 1),
  C('synonym', 'weeping', ['LAUGHING', 'CRYING', 'SINGING'], 1),
  C('synonym', 'snooze', ['NAP', 'RUN', 'EAT'], 0),
  C('synonym', 'photo', ['PICTURE', 'LETTER', 'SONG'], 0),
  // Phrases, extra object/context words, slash alternatives (should match)
  C('phrase', 'curse out boss', ['PACK UP', 'CUSS/TELL OFF', 'CRY'], 1),
  C('phrase', 'tell off my supervisor', ['CRY', 'CUSS/TELL OFF', 'PACK UP'], 1),
  C('phrase', 'talking about marriage', ["PLAN'G WEDDING/KIDS", 'NOOKIE', 'KISSING'], 0),
  C('phrase', 'sleep', ['LEAVES/RUNS', 'YAWNS/FALLS ASLEEP', 'BOOS/YELLS'], 1),
  C('phrase', 'fall asleep', ['YAWNS/FALLS ASLEEP', 'LEAVES/RUNS'], 0),
  C('phrase', 'drinking', ['BATHING', 'DRINKING IT', 'LAUNDRY'], 1),
  C('phrase', 'wash the car', ['LAUNDRY', 'WASHING THE CAR', 'BATHING'], 1),
  C('phrase', 'take a shower', ['BATHING/SHOWERING', 'SLEEPING', 'EATING'], 0),
  C('phrase', 'go home', ['LEAVING/JUST LEAVE', 'CRY', 'STEAL STUFF'], 0),
  C('phrase', 'rob the office', ['PACK UP', 'STEAL STUFF', 'CRY'], 1),
  // Word forms, spelling, homophone / speech-recognition variants (should match)
  C('word-form', 'cheat', ['CHEATING', 'LYING', 'STEALING'], 0),
  C('word-form', 'cheater', ['LYING', 'CHEAT/FLIRT', 'STEALING'], 1),
  C('word-form', 'alter', ['THE WEDDING!', 'HONEYMOON', 'PROPOSAL'], 0),
  C('word-form', 'altar', ['HONEYMOON', 'THE WEDDING!', 'PROPOSAL'], 1),
  C('word-form', 'tooth brush', ['TOOTHBRUSH', 'COMB', 'RAZOR'], 0),
  C('word-form', 'oat meal', ['CEREAL', 'OATMEAL', 'TOAST'], 1),
  C('word-form', 'picture frame', ['PHOTO FRAME', 'MIRROR', 'CLOCK'], 0),
  C('word-form', 'running', ['RUN', 'WALK', 'JUMP'], 0),
  C('word-form', 'went home', ['GO HOME', 'STAY LATE', 'CALL IN SICK'], 0),
  C('word-form', 'children', ['KIDS', 'ADULTS', 'BABIES'], 0),
  // Related but different (should reject)
  C('reject-related', 'fork', ['SPOON', 'KNIFE', 'PLATE'], -1),
  C('reject-related', 'dog', ['CAT', 'BIRD', 'FISH'], -1),
  C('reject-related', 'boss', ['CUSS/TELL OFF', 'PACK UP', 'CRY'], -1),
  C('reject-related', 'trash can', ['TRASH THE PLACE', 'PACK UP', 'CRY'], -1),
  C('reject-related', 'coffee', ['TEA', 'JUICE', 'MILK'], -1),
  C('reject-related', 'bus', ['CAR', 'TRAIN', 'PLANE'], -1),
  C('reject-related', 'kissing', ['NOOKIE', 'HUGGING', 'DANCING'], -1),
  C('reject-related', 'laughing', ['CRYING', 'SINGING', 'YELLING'], -1),
  C('reject-related', 'shoes', ['SOCKS', 'HAT', 'GLOVES'], -1),
  C('reject-related', 'winter', ['SUMMER', 'SPRING', 'FALL'], -1),
  // Same topic, wrong answer (should reject)
  C('reject-topic', 'Christmas', ['THE WEDDING!', 'HONEYMOON', 'ANNIVERSARY/50TH'], -1),
  C('reject-topic', 'sickness', ['LABOR/PREGNANCY', 'THE WEDDING!', 'CRY'], -1),
  C('reject-topic', 'flirting', ["PLAN'G WEDDING/KIDS", 'NOOKIE', 'KISSING'], -1),
  C('reject-topic', 'ignores', ['LEAVES/RUNS', 'BOOS/YELLS', 'LAUGHS'], -1),
  C('reject-topic', 'find a new job', ['PACK UP', 'CUSS/TELL OFF', 'CRY'], -1),
  C('reject-topic', 'pass', ['PACK UP', 'CRY', 'STEAL STUFF'], -1),
  C('reject-topic', 'money', ['PHONE', 'KEYS', 'WALLET'], -1),
  C('reject-topic', 'alarm clock', ['TOOTHBRUSH', 'COMB', 'RAZOR'], -1),
  // More matches: everyday survey language
  C('everyday', 'watch tv', ['WATCHING TELEVISION', 'READING', 'COOKING'], 0),
  C('everyday', 'texting', ['TEXTING/ON PHONE', 'TALKING', 'DRIVING'], 0),
  C('everyday', 'brush teeth', ['BRUSHING TEETH', 'SHOWERING', 'DRESSING'], 0),
  C('everyday', 'make dinner', ['COOKING', 'CLEANING', 'LAUNDRY'], 0),
  C('everyday', 'clean the house', ['CLEANING', 'COOKING', 'SHOPPING'], 0),
  C('everyday', 'go to bed', ['SLEEPING', 'EATING', 'WORKING'], 0),
  C('everyday', 'drive to work', ['DRIVING', 'WALKING', 'CYCLING'], 0),
  C('everyday', 'listen to music', ['MUSIC', 'TV', 'RADIO TALK'], 0),
  C('everyday', 'grandma', ['GRANDMOTHER', 'AUNT', 'SISTER'], 0),
  C('everyday', 'dad', ['FATHER', 'BROTHER', 'UNCLE'], 0),
  C('everyday', 'mom', ['SISTER', 'MOTHER', 'AUNT'], 1),
  C('everyday', 'buy groceries', ['SHOPPING', 'COOKING', 'CLEANING'], 0),
];

async function runCase(c) {
  const started = Date.now();
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ guess: c.guess, answers: c.answers }) });
    clearTimeout(to);
    const j = await r.json().catch(() => ({}));
    return { ...c, got: Number(j.index), ok: r.ok && Number(j.index) === c.expect, status: r.status, error: j.error || null, ms: Date.now() - started, meta: j.meta || null };
  } catch (e) {
    return { ...c, got: null, ok: false, status: 0, error: String(e), ms: Date.now() - started, meta: null };
  }
}

const results = [];
let next = 0;
async function worker() { while (next < CASES.length) { const c = CASES[next++]; results.push(await runCase(c)); } }
await Promise.all(Array.from({ length: 4 }, worker));
results.sort((a, b) => CASES.indexOf(a) - CASES.indexOf(b) || 0);

const pct = (n, d) => d ? (100 * n / d).toFixed(1) + '%' : 'n/a';
const sortedMs = results.map(r => r.ms).sort((a, b) => a - b);
const at = q => sortedMs[Math.min(sortedMs.length - 1, Math.floor(q * sortedMs.length))];
const passed = results.filter(r => r.ok).length;
const empties = results.filter(r => r.error === 'judge-empty' || (r.meta?.attempts || []).every(a => a.empty));
const emptyAttempts = results.flatMap(r => r.meta?.attempts || []).filter(a => a.empty).length;
const totalAttempts = results.flatMap(r => r.meta?.attempts || []).length;
const fallbacks = results.filter(r => (r.meta?.attempts || []).length > 1).length;
const usage = results.flatMap(r => r.meta?.attempts || []).map(a => a.usage).filter(Boolean);
const tokens = usage.reduce((t, u) => t + (u.total_tokens || (u.prompt_tokens || 0) + (u.completion_tokens || 0)), 0);
// Workers AI free tier: 10,000 Neurons/day. Prior measured estimate for the
// 70B judge is ~6 Neurons per judgment; a fallback retry adds a smaller call.
const estNeuronsPerCall = 6 + 2 * (fallbacks / results.length);
const callsPerDay = Math.floor(10000 / estNeuronsPerCall);

console.log(`Judge suite against ${URL_}`);
console.log(`Cases: ${passed}/${results.length} passed (${pct(passed, results.length)})`);
for (const cat of [...new Set(CASES.map(c => c.cat))]) {
  const rs = results.filter(r => r.cat === cat);
  console.log(`  ${cat}: ${rs.filter(r => r.ok).length}/${rs.length}`);
}
for (const r of results.filter(r => !r.ok)) console.log(`  FAIL [${r.cat}] "${r.guess}" vs [${r.answers.join(' | ')}] expect ${r.expect} got ${r.got}${r.error ? ' error=' + r.error : ''} (${r.ms}ms)`);
console.log(`Latency ms: p50 ${at(0.5)}, p95 ${at(0.95)}, max ${sortedMs[sortedMs.length - 1]}, avg ${Math.round(sortedMs.reduce((t, x) => t + x, 0) / sortedMs.length)}`);
console.log(`Empty: ${empties.length}/${results.length} responses fully empty (${pct(empties.length, results.length)}); ${emptyAttempts}/${totalAttempts} model attempts empty; fallback used ${fallbacks} times`);
console.log(usage.length ? `Tokens: ${tokens} total over ${usage.length} attempts, avg ${Math.round(tokens / usage.length)}/attempt` : 'Tokens: Worker returned no usage field');
console.log(`Quota estimate: ~${estNeuronsPerCall.toFixed(1)} Neurons/judgment -> ~${callsPerDay.toLocaleString()} judgments/day on 10,000 free Neurons`);
console.log(`  At 20 judged answers/game: ~${Math.floor(callsPerDay / 20)} games/day. At 40/game: ~${Math.floor(callsPerDay / 40)} games/day. (Exact/local matches never call the judge; AI teammate generation also draws from the same pool.)`);
process.exit(passed === results.length ? 0 : 1);
