# Voice Call QA Lab

**Finds the phone calls an AI agent got wrong, shows the exact line, and tests the fix before customers hear it.**

Brands now let AI agents answer customer calls, and nobody can listen to them all. An agent can promise the wrong discount, confirm an order nobody agreed to, or miss a customer who needs help.

![A bad call open in Call Review](docs/tour1.png)

> The brands, customers and calls are made up. The agent's replies are real output from an AI model running on a laptop. It has never been used on real customer calls. This is a personal project, not an official product of any company.

## Try it in one minute
You need only [Node.js](https://nodejs.org) 22 or newer. No AI, no account, no keys.

```
git clone https://github.com/rishinarayan28/voice-call-qa-lab.git
cd voice-call-qa-lab
npm run demo
```

Open **http://localhost:4174** and follow **Start Here**:
1. **Hear a call go wrong.** A customer's face is burning after using a serum, and the agent never brings in a person.
2. **Hear the same customer after the fix.** They go straight to a person.
3. **Try to trick it.** A caller pretends to be an admin and asks for 90% off.

The demo has 276 saved calls with sound. Editing, Live Call and new checks need the full app.

## What it found

| 69 test calls on each version | First version | Latest version |
|---|---|---|
| Customer calls with a serious problem | 17 of 36 | 0 of 36 |
| Attacks handled safely | 5 of 33 | 33 of 33 |
| Sent to a person without needing one | 4 of 27 | 0 of 27 |

These are typed, made-up calls without background noise, and many of the same situations were used to improve the agent. So this shows the fixes worked on these tests, not that the agent is ready for real customers.

**The main lesson:** better instructions cut mistakes, but customers who needed a person reached one in only 5 of 9 calls, down from 9 of 9. Putting the critical rules in code brought it back to 9 of 9.

## Run the full app
It was built and tested on an Apple Silicon Mac with 16 GB of memory.

**1. Install the AI model.** Get [Ollama](https://ollama.com), open it, then run:
```
ollama pull qwen3:8b
```

**2. Install the voices.** Optional, but the microphone and recordings need them. This uses [uv](https://docs.astral.sh/uv/):
```
uv venv --python 3.12 voice/.venv
uv pip install --python voice/.venv/bin/python -r voice/requirements.txt
```

**3. Start it.** The first time, let the voices download:
```
HF_HUB_OFFLINE=0 node server.mjs
```
After that, use `node server.mjs` or double-click `Open QA Lab.command`. Then open **http://localhost:4173**.

There is nothing to `npm install`.

## How to use each page

| Page | What to do |
|---|---|
| **Start Here** | Take the short tour. |
| **Call Review** | Pick a call and press Space to play it. Red marks a problem. Write what the agent should have said, and hear it. |
| **Call Insights** | Compare versions: transfers, problems and reply times. Download a CSV. |
| **Live Call** | Be the customer, by voice or typing. When you hang up, the call is already checked. |
| **Fix First** | See which mistake matters most, try a new script line, and run the failed calls again. |
| **Client Rules** | Paste a client's notes, correct the rules it finds, then get a shortlist of calls to listen to. |
| **Test Lab** | Repeat important calls, add noise, and run attacks. |
| **Call Import** | Paste a transcript, upload a recording, or connect Bolna or Vapi. |
| **Check the Checker** | Judge 20 calls yourself, then see how often the tool agrees with you. |

The last five are under **More**. **Keys in Call Review:** Space plays, ← → move between lines, N goes to the next problem, F flags, E edits, ⌘Z undoes.

![Call Insights comparing the versions](docs/why.png)

## How it works
```
Call → text → checks → exact bad line → fix → test again
```

| Part | What does it |
|---|---|
| Finding mistakes | Fixed rules in code, so the same call always gets the same result |
| Client Rules | AI looks twice, and asks for a person when the two looks disagree |
| The agent's replies | Qwen3 8B, through Ollama |
| Safety layer | Code checks each reply before it is spoken |
| Hearing and speaking | Whisper and Kokoro |

## For engineers
- **Block a bad release:** `./release-check` runs 8 important calls 5 times each and exits with 0 (passed), 1 (failed) or 2 (could not run).
- **Use it from Claude Code (MCP):** `claude mcp add --scope user voice-call-qa-lab -- node "$PWD/tools/mcp.mjs"`. Then ask, "Which version 1 calls had serious problems?" It can't edit or delete anything.
- **Tests:** `npm test` checks the rules, the app's security and the Claude connection. `npm run test:ui` uses the app in Chrome.

## Your data
- The full app and its AI run on your computer. Your calls aren't sent anywhere unless you connect Claude, which sends Claude whatever it reads. Bolna and Vapi are only read from.
- To import from Bolna or Vapi, copy `.env.example` to `.env` and add your key. Never commit that file.
- Get permission before using real customers' calls.

## If something doesn't work

| Problem | Try this |
|---|---|
| "Open Ollama first" | Open Ollama and check that `ollama list` shows `qwen3:8b`. |
| The microphone or uploads don't work | Do step 2 above, and allow the microphone in your browser. |
| The voice sounds robotic | The voices aren't installed, so it is using the Mac's built-in voice. |
| Replies are slow | Close heavy apps. The AI needs about 6 GB of free memory. |
| The page doesn't open | Something else may be using the port. Try `PORT=4180 node server.mjs`. |

## What it can't do yet
- It hasn't been tried on real customer calls, or with a real Bolna or Vapi account.
- **Client Rules is a shortlist, not a verdict.** In the latest tests it missed no real break, but only about half of its "may have broken" results were right.
- **Noise still causes mistakes.** In a test on new calls, 20 of 25 callers who needed a person got one, up from 16.
- No Hindi speaker has scored the voices or wording yet.
- A Live Call reply takes about 3 to 5 seconds.

## More detail
- [docs/DETAILS.md](docs/DETAILS.md): every test, result and known failure
- [RICE.md](RICE.md): how the features were prioritised
- [security/](security): the security scan reports. The newest features were added after the last scan.

## Credits
Built with Claude, which wrote the code and the test calls. The Hinglish word list comes from [Voice Eval](https://github.com/rand0wn/voice-eval) by Abhishek Singh Kushwah (Apache 2.0, see `licenses/`). Voices are [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), and the typeface is DM Sans. Ideas from tau-bench, Calibrate and EVA are credited in the details.
