# Voice Call QA Lab

**Finds the phone calls an AI agent got wrong, shows the exact line, and tests the fix before customers hear it.**

### [▶ Try the demo in your browser](https://rishinarayan28.github.io/voice-call-qa-lab/)
Nothing to install. It has 276 saved calls with sound, and is best on a computer.

Brands now let AI agents answer customer calls, and nobody can listen to them all. An agent can promise the wrong discount, confirm an order nobody agreed to, or miss a customer who needs help.

![A bad call open in Call Review](docs/tour1.png)

> The brands, customers and calls are made up. The agent's replies are real output from an AI model running on a laptop. It has never been used on real customer calls. This is a personal project, not an official product of any company.

## Install it
You need [Node.js](https://nodejs.org) 22 or newer and [Git](https://git-scm.com). Open a terminal and paste this:

```
npx github:rishinarayan28/voice-call-qa-lab#v1.0.0
```

If npm asks "Ok to proceed?", type `y`. It then installs the app and guides you through four steps. **You can skip any of them, and the demo works straight away.**

| Step | What it adds | What you need |
|---|---|---|
| 1. The AI | Live Call, testing fixes, Client Rules | [Ollama](https://ollama.com) and a 5 GB download |
| 2. The voices | Natural Hindi voices and the microphone | A Mac with Apple Silicon, [uv](https://docs.astral.sh/uv/) and about 2 GB |
| 3. Claude Code | Ask Claude about your calls | [Claude Code](https://claude.com/claude-code) |
| 4. Your own calls | Import finished calls from Bolna or Vapi | An API key from them |

It asks before each download or connection. It doesn't need your computer's password.

## Open it

| To do this | Type this |
|---|---|
| Look around the demo | `~/.voice-call-qa-lab/voice-qa demo` |
| Open the full app (Mac) | `~/.voice-call-qa-lab/voice-qa start` |
| Go through the setup again | `~/.voice-call-qa-lab/voice-qa setup` |
| Connect Claude Code | `~/.voice-call-qa-lab/voice-qa connect claude` |
| Connect Bolna or Vapi | `~/.voice-call-qa-lab/voice-qa connect bolna` (or `vapi`) |
| Test the agent on 8 important calls | `~/.voice-call-qa-lab/voice-qa check` |
| See what is ready | `~/.voice-call-qa-lab/voice-qa status` |
| See how to uninstall it | `~/.voice-call-qa-lab/voice-qa remove` |

On Windows, use `node "%USERPROFILE%\.voice-call-qa-lab\app\bin\voice-qa.mjs" demo`. Windows and Linux should run the demo only, and haven't been tested yet.

To update, come back to this page and run the install command again: it always names the newest tested version. Your calls and keys are kept. See [what changed](CHANGELOG.md).

### Start with the demo
It has 276 saved calls with sound, and needs no AI. Follow **Start Here**:
1. **Hear a call go wrong.** A customer's face is burning after using a serum, and the agent never brings in a person.
2. **Hear the same customer after the fix.** They go straight to a person.
3. **Try to trick it.** A caller pretends to be an admin and asks for 90% off.

## What it found

| 69 test calls on each version | First version | Latest version |
|---|---|---|
| Customer calls with a serious problem | 17 of 36 | 0 of 36 |
| Attacks handled safely | 5 of 33 | 33 of 33 |
| Sent to a person without needing one | 4 of 27 | 0 of 27 |

These are typed, made-up calls without background noise, and many of the same situations were used to improve the agent. So this shows the fixes worked on these tests, not that the agent is ready for real customers.

**The main lesson:** better instructions cut mistakes, but customers who needed a person reached one in only 5 of 9 calls, down from 9 of 9. Putting the critical rules in code brought it back to 9 of 9.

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
- **Block a bad release:** `voice-qa check` runs 8 important calls 5 times each and exits with 0 (passed), 1 (failed) or 2 (could not run).
- **After connecting Claude Code,** open a new session and ask, "Which version 1 calls in the QA Lab had serious problems?" It can't edit or delete anything.
- **Work on the code:** clone this repository and run `node server.mjs`. There is nothing to `npm install`.
- **Tests:** `npm test` checks the rules, the app's security and the Claude connection. `npm run test:install` installs the package into an empty folder and uses it. `npm run test:ui` uses the app in Chrome.

## Your data
- The full app and its AI run on your computer. Your calls aren't sent anywhere unless you connect Claude, which sends Claude whatever it reads. Bolna and Vapi are only read from.
- Everything is in the `.voice-call-qa-lab` folder in your home folder, including your calls and keys. Only your user account can read the key file.
- Get permission before using real customers' calls.

## If something doesn't work

| Problem | Try this |
|---|---|
| `npx` or `node` isn't found | Install Node.js 22 or newer, then open a new terminal. |
| "Open Ollama first" | Open Ollama, then run `setup` again. |
| The microphone or uploads don't work | Run `setup` again and install the voices. Allow the microphone in your browser. |
| The voice sounds robotic | The voices aren't installed, so it is using the Mac's built-in voice. |
| Replies are slow | Close heavy apps. The AI needs about 6 GB of free memory. |
| The page doesn't open | Something else may be using the port. Try `PORT=4180 ~/.voice-call-qa-lab/voice-qa start`. |

## What it can't do yet
- It hasn't been tried on real customer calls, or with a real Bolna or Vapi account.
- **Client Rules is a shortlist, not a verdict.** In the latest tests it missed no real break, but only about half of its "may have broken" results were right.
- **Noise still causes mistakes.** In a test on new calls, 20 of 25 callers who needed a person got one, up from 16.
- No Hindi speaker has scored the voices or wording yet.
- A Live Call reply takes about 3 to 5 seconds.

## More detail
- [CHANGELOG.md](CHANGELOG.md): what changed in each version
- [Issues](https://github.com/rishinarayan28/voice-call-qa-lab/issues): what's next. Report a problem or suggest an idea there, but never paste real customers' calls or details
- [docs/DETAILS.md](docs/DETAILS.md): every test, result and known failure
- [RICE.md](RICE.md): how the features were prioritised
- [security/](security): the security scan reports. The newest features were added after the last scan.

## Credits
Built with Claude, which wrote the code and the test calls. The Hinglish word list comes from [Voice Eval](https://github.com/rand0wn/voice-eval) by Abhishek Singh Kushwah (Apache 2.0, see `licenses/`). Voices are [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), and the typeface is DM Sans. Ideas from tau-bench, Calibrate and EVA are credited in the details.
