# Family practice board
Unofficial Family Feud practice site. Not affiliated with the show.

## Deploy on GitHub Pages (instructions for the agent)
1. Create a repository and push every file in this folder to the root of `main`.
2. Settings > Pages > Deploy from a branch > `main` / root.
3. Report the Pages URL.

Local test: `python3 -m http.server`, then open http://localhost:8000

## Learning methods
Retrieval practice and spacing (rated high utility by Dunlosky et al., 2013, doi:10.1177/1529100612453266), mixed-topic questions (interleaving, rated moderate), and timed rehearsal that mimics the show.

## Data
Priority boards: Season 27 8-answer surveys transcribed at https://mstiescott.neocities.org/feud27_8 (153 boards, tagged `s27-8` in data.json and drawn about 92% of the time). Fallback boards: ProtoQA (Boratko et al., 2020), https://github.com/iesl/protoqa-data, CC BY 4.0 (see DATA-LICENSE.txt), filtered to 3-8 answers with 60-105 total responses in data.json, but the picker only draws fallback boards with 6 or more answers. The host board labels each question Season 27 survey or Practice survey, so a short practice board is never mistaken for a show board. Sourced from fan transcriptions, so expect some errors and older references.

## Playing with phones and a TV
Open the GitHub Pages URL on a laptop connected to the TV. Phones scan the QR code on the Full game screen. Needs internet. Phone links use PeerJS (free public server, peerjs.com), answer matching runs all-MiniLM-L6-v2 in the host browser (first load downloads the model), and speech uses the phone browser's recognition (Chrome or Safari), with one retry and a typed or keyboard-microphone fallback.

One lobby control sets players per team (1 to 8) for both teams together, with an optional one-extra-player choice for either team, so matchups like 2v3 or 8v7 are possible but teams never differ by more than one. Empty spots fill with AI teammates, and shrinking trims AI. Each AI teammate has a selectable answer style: Obvious, Safe, Wildcard, Grandparent, Teen, or Chaotic. AI answering is small local logic in the host browser, no extra model download. Humans and AI teammates can be kicked from the lobby before the game starts.

The lobby is just the QR code, rosters, Start game, and a Game settings button. Settings hold players per team, the optional extra player, AI answer styles, and an answer timer toggle with length (5 to 30 seconds, default on at 15). The timer runs while a player must answer, including face-off answers, board turns, and the steal guess, and time up counts as a miss.

Phone screens only show what that player can do right now: a buzz button only for the two face-off players, answer inputs only after that player buzzed or their turn came up, Play/Pass only for the face-off winner, and a pushed, desaturated buzz button with a waiting message for everyone else. Phones ask for microphone permission proactively when joining, so the prompt happens in the lobby instead of mid-answer.

## Smart match API (optional, recommended)
Local MiniLM accepts clear matches above 0.62 similarity and rejects clear misses below 0.42. Near misses in between go to an optional API adjudicator, so quota is only spent on hard calls. Fork for spoon is a related-but-different answer and must stay rejected; the adjudicator prompt says so explicitly.

Best free option: Cloudflare Workers AI through the small Worker in `worker/`. Free allocation is 10,000 Neurons/day, the AI binding needs no API key in the browser or repo, and exact and known-variant matches are accepted locally, and every other guess goes to the AI judge with no embedding rejection gate. Deploy with `cd worker && wrangler deploy` or `PYTHONDONTWRITEBYTECODE=1 python3 worker/deploy.py` (Cloudflare API connector, no wrangler auth). Deployed at https://family-feud-match.piotrusworker.workers.dev and set as the default Smart match API URL in Game settings.

Alternatives: Gemini Flash-Lite free tier is about 500 requests/day but needs a key, which must live in a server or Worker secret, never in this public page. Groq free tier dropped to about 100 requests/day in Dec 2026, too small as the only judge. Larger local embedding models (mpnet, bge) are 3 to 5 times the download and still cannot judge related-but-different answers like a language model can.

Before a game, the host proves the judge end to end: 6 known match/reject cases (sex/nookie, curse out boss, sleep, cell, fork, dog) go straight to the API on page load, on API URL change, on Recheck in Game settings, and again at Start game if the last check is over 10 minutes old. The banner shows ready or FAILED with case count and average latency, and Start asks for confirmation if the check failed. The Worker retries a fallback model whenever the primary returns empty, unparseable, or errors, and every judgment logs model, latency, attempts, and token usage. Extensive live proof: `node tests/judge-suite.mjs` runs 60 known cases and reports accuracy, latency, empty rate, and quota estimate.

AI teammates answer blind: they receive only the question, revealed answers, and prior guesses, never hidden board answers. The Worker generates their guess by style, then the host judges it separately against the board.

## Game logs
Each Full game session gets a session id at Start game. With "Automatically upload each game session log to GitHub" on (default, in Game settings), the host uploads the session log through the Worker at each round end, at game end, and about once a minute during play. The Worker commits it to `logs/YYYY/MM/DD/<session>.json` in this repo, updating the same file as the session grows. Events include player and AI actions, AI delays and fast-forwards, guesses, match method and similarities, scores, bank, strikes, and flags for near-miss rejections, out-of-turn buzzes, and too-fast AI.

The GitHub token never goes in the page or repo. It is a Worker secret: create a fine-grained personal access token limited to this repository with Contents read/write, then run `cd worker && wrangler secret put GITHUB_TOKEN` and paste it there (or add the secret in the Cloudflare dashboard under the Worker's Settings). Until that secret exists, uploads return `log-upload-not-configured` and logs stay in the host browser, where Download log still works.

Privacy: this repo is public, so uploaded logs are public, including player names and guesses. Turn the setting off to keep logs local only.

When the team in control is all AI and no human input is needed (board turns, play/pass, steal, or an all-AI face-off), AI delays are skipped and the game fast-forwards. Human-like delays still apply whenever a human is involved in that moment.
