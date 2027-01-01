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
