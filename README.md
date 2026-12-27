<img src="web/logo.svg" width="64" alt="">

# Misheard

Finds the words an AI phone agent misheard, and writes one file with the fixes.

[![A 32-second launch video: a customer says "Kandivali", the AI hears "Candy Valley", and Misheard finds the mistake and writes the fix.](video/misheard-launch.webp)](https://nischithn642.github.io/call-check/launch.mp4)

**[Watch it with sound](https://nischithn642.github.io/call-check/launch.mp4)** (32 seconds). The call in it is made up, with computer voices.

An AI phone agent writes down every call twice:

- **On the call:** what the agent heard while it was talking. It answered based on this.
- **In the notes:** what a separate AI step wrote afterwards, from the recording.

When the two disagree about a place, a budget or a home size, at least one of them is wrong. Misheard finds those calls, decides which one is wrong, and says why. When the text does not show it, it says "Not sure" instead of guessing. It comes with a [trust score](#the-trust-score), so you know how far to believe it.

It was made for calls about buying homes in Mumbai and Pune, in Hindi, Marathi, English or a mix. Names from other businesses, such as products or towns, it learns from the calls.

## What you get

One file, `misheard-fixes.md`. A person can read it, and an AI tool can follow it.

| Part of the file | Who uses it |
|---|---|
| Words to teach the AI agent, like "Candy Valley" for Kandivali | Whoever sets up the agent |
| Lines to add to the agent's instructions | Whoever sets up the agent |
| Lines to add to the step that writes the notes | Whoever sets up the agent |
| Customers to check with, because the AI missed what they said | The sales team |
| Notes to correct | The sales team |
| Calls to listen to, because the text does not show who was wrong | Whoever checks the calls |

Parts with nothing in them are left out. The file has details from the calls, so treat it as customer data.

## Three ways to use it

All three run the same checks.

| | In Claude, or another AI agent | In the browser | On your computer |
|---|---|---|---|
| Start | [Install it](#in-claude-or-another-ai-agent) once, then ask | [Open the page](https://nischithn642.github.io/call-check/) | `npm start` |
| Where calls are kept | In your own file. Nothing is copied | In that browser | In the `data/` folder, which git ignores |
| Good for | Least work: it finds the file, fits the columns and explains the result | Trying it, or a small batch | Many calls, or calls that must not leave one computer |

## In Claude, or another AI agent

Then you only say something like "Why does our phone agent misunderstand customers? The calls are in this folder." The AI agent finds the file, checks the calls, saves `misheard-fixes.md` next to them, and tells you the trust score. After that it asks 3 questions at most, such as "Is Gokarna the right name?". Each answer is used for every call with the same two words, and is not asked again.

The check itself runs on your computer and sends nothing anywhere. But the AI agent reads the result, and often a few of the calls too, so they go to the company behind it. Use it only if you may share the calls with that company. If not, use one of the other two ways.

It needs [Node](https://nodejs.org). It was tested with version 24.

**Claude Code.** This installs the skill and the MCP server together:

```
claude plugin marketplace add nischithn642/call-check
claude plugin install misheard@misheard
```

**Claude Desktop.** Download [misheard.mcpb](https://nischithn642.github.io/call-check/misheard.mcpb) and open it with Claude Desktop.

**Another AI agent that supports MCP.** Get a copy of this repository, and add this command as an MCP server, with the full path:

```
node /path/to/call-check/plugin/skills/misheard/scripts/misheard.mjs mcp
```

**An AI agent that supports skills, but not MCP.** Copy the folder `plugin/skills/misheard` into its skills folder.

**Without an AI agent:**

```
node plugin/skills/misheard/scripts/misheard.mjs check path/to/calls.csv
```

It was tried in Claude Code only: as a plugin, as an MCP server on its own, and as a skill on its own, each on 61 made-up calls. The file for Claude Desktop follows the published format but has not been opened there yet. Other AI agents have not been tried.

Your answers are kept in `.misheard/answers.json` in your home folder. Delete that file to start over.

## The trust score

The score says how many of 100 decisions like these should be right. 90 means: of 100 decisions, about 90 or more.

**Where it comes from.** Real calls do not come with the right answers, so the score comes from a test where they are known. A computer voice says a line such as "I am looking in Kandivali", over a noisy phone line. A real speech recogniser writes down what it hears, with real mistakes. From those lines, `trust/` builds made-up calls with notes, and puts mistakes into some of the notes too. The rules were adjusted on one half of the names, and measured on the other half:

| On 1,000 made-up calls | Result |
|---|---|
| Decisions that were right | 566 of 569 (99%) |
| Suggested words that were exactly right | 499 of 502 (99%) |
| Misheard words it found | 622 of 939 (66%) |
| Wrong details in the notes it found | 188 of 261 (72%) |
| Calls settled without a person | 742 of 1,000 (74%) |
| Calls with no mistake that it flagged anyway | 13 of 119 (11%) |
| Without any notes: misheard words it found | 195 of 939 (21%) |

So it is careful: what it decides is mostly right, but it misses about one misheard word in three.

**How your score is made.** Each decision rests on one kind of proof, such as "the two words sound the same" or "the agent said it back". For each kind, the score uses a low guess of how often it is right, because 5 right out of 5 proves less than 50 out of 50. Proof with a guess below 75 is not used to decide: the call is marked "Not sure" and the reason says what is most likely. Your score is the average over the decisions on your calls. When you answer a question, your answer counts too.

**What it does not tell you:**

- It is not the accuracy on your calls. Nobody has compared its decisions with your recordings.
- The voices were computer voices with American accents, saying Indian names in English. Hindi and Marathi were not tested. The result says so when your calls are mostly in those languages.
- The 1,000 calls reuse 321 recordings. With each recording counted once for each kind of proof, 175 of 178 decisions were right (98%).
- How the agent replies and which mistakes are in the notes was made up, not measured on real calls.

`npm run trust` runs the test again. It takes about a minute, and needs no recordings: what the recogniser heard is in `trust/heard.json`.

## In the browser

[Open the page](https://nischithn642.github.io/call-check/). Under **Try it** you can change a made-up call, or paste one of your own, and see the answer change. To get the file with the fixes for your own calls, open a CSV or JSON file there.

The page has no server. Your calls are not sent anywhere, and the browser is told to block the page from contacting other websites. What you type under **Try it** is not saved. Calls from a file stay in that browser until you press **Delete my calls from this browser**.

## On your computer

Needs Node 24 or newer.

```
npm install
npm start
```

Open http://127.0.0.1:5201. Until you import calls, it shows the ten made-up ones. Press **Download the file** to get the fixes.

## What each call is called

A call gets one result. If anything on it could not be settled, it is "Not sure".

| Result | What it means |
|---|---|
| AI missed it | The AI agent heard something wrong, or lost an answer |
| Notes wrong | The agent heard it right, and the notes are wrong |
| Not sure | The text does not show who was wrong. Only listening can |
| Heard wrong, still understood | It was written down wrong, but the agent's reply shows it understood |
| No mistake found | The places, budgets and home sizes are the same in both |

Open a call to see the reason. You do not have to check anything. If you know an answer is wrong, press **Change this answer**, and yours is used instead.

## How it decides

First it finds where the two texts disagree:

| Name in the code | What was found |
|---|---|
| `silent` | The notes have answers, but the customer said two real words or fewer |
| `different` | "Two crore" on the call, "two and a half crore" in the notes |
| `sounds-like` | Something close was heard, like "Candy Valley" for Kandivali |
| `missing` | It is in the notes, and nothing close was heard |
| `agent-only` | It is in the notes, but only the agent said it |
| `left-out` | It was heard, but the notes leave it out |

Then it looks for proof:

| What the call shows | Who was wrong |
|---|---|
| The heard words sound like the name, amount or size in the notes, and are not a real one themselves | The AI agent |
| The agent said back what it heard, and the customer did not say no | The notes |
| The agent heard something odd, but answered with the right word | The AI agent, but it understood |
| The call is too short for everything in the notes to have been said, at four words a second | The notes |
| None of these | Not sure |

Some proof sounds good but was wrong too often in the [trust test](#the-trust-score), or came up too rarely to know. An example: the agent asked for the area, and the answer it heard names none. Then the result is "Not sure", with what is most likely.

## The file it reads

A CSV or JSON file with one call per row. See `samples/example.csv`.

| Column | Needed | What it is |
|---|---|---|
| `transcript` | Yes | What the AI heard. Each line starts with "Agent:" or "Customer:" |
| `notes` | Yes | What was written after the call |
| `campaign` | | Splits the list and the results |
| `date`, `seconds` | | When the call was, and how long |
| `link` | | Where to listen. Must start with `https://` |
| `customer` | | The same ID for every call with one person |
| `name` | | Used to hide that name. It is not kept |

In Claude or another AI agent, your columns can have other names, and a transcript can also be a list of turns. The AI agent works that out.

```
npm run import -- path/to/calls.csv
```

## Before using real calls

1. Get written permission from whoever is responsible for the calls.
2. Use your own login to get them.
3. Delete the file you imported from when you are done, then run `npm run clear`.

Names, phone numbers and emails are taken out where they can be recognised. **Some will get through**, such as a relative's name or a number said in an unusual way. Treat the result as customer data.

## Sharing results without sharing calls

`npm run results` counts the results on your computer and writes only the counts to `docs/results.json`, which the public page shows. Campaigns become "Campaign 1", "Campaign 2" and so on, because a campaign name can name a client. Get permission before you publish even the counts.

`npm test` fails if a sentence, ID, link or campaign name from the calls in `data/` is in any file or commit that would be pushed. Run it before every push. It cannot spot a sentence that was reworded.

## Limits

- It has been tried on ten made-up calls and on real ones that are not in this repository. The rules were tuned on those same real calls, so they are not a fair test of it. Almost none of its decisions on real calls have been compared with the recording yet. The trust score comes from made-up calls, so nobody knows how often it is right on real ones.
- The real calls were picked because the customer spoke Hindi or Marathi. They do not show how often calls go wrong in general.
- The notes belong to the customer, not to one call. If someone was called more than once, a detail in the notes may come from another call. Check this before blaming the notes.
- Customers sometimes talk about their health or their family. Leave those calls out by hand: nothing here does it for you.
- The fixes have not been tried on a real AI agent yet, so nobody knows how much they help. Adding too many words to an agent's word list can also make it worse. Try them on a few calls first.
- It reads text. It does not listen. Its decisions are likely, not certain, and only the recording settles it.
- A call with no mistake found can still have one: if both texts made the same mistake, nothing shows.
- It knows 55 places around Mumbai and Pune. Other places, products and projects are checked only if it can learn them: the agent says them, the notes of more than one call have them, or the AI agent you use it in passes them on.
- It does not check names of people, dates, times or phone numbers.
- It does not play recordings. The file with the fixes links to each one, if your export has a link, and shows the call ID and time.
- When the agent asked about the budget, a plain "2.5" is read as money. It could be something else.
- Sentences in the notes that quote the agent are skipped. A customer who repeats the agent word for word can be skipped too.
- The "sounds close" match can be wrong. In the trust test, 3 of 569 decisions were.

## How it is built

TypeScript on Node, with no packages used when it runs. That keeps outside code away from customer calls. No AI is used: the same call always gives the same answer.

| File | Job |
|---|---|
| `src/bring.ts` | Reads a CSV or JSON file |
| `src/clean.ts` | Takes out names and numbers |
| `src/facts.ts` | Finds places, money and home sizes in Hindi, Marathi, English or a mix |
| `src/text.ts` | Compares how two phrases sound |
| `src/check.ts` | Finds where the two texts disagree |
| `src/names.ts` | Learns names of products, projects and towns from all calls together |
| `src/decide.ts` | Decides which one is wrong, and says why |
| `src/trust.ts`, `src/score.ts` | The trust score. `src/measured.ts` has the numbers from the test |
| `src/questions.ts` | Picks the few questions that settle the most calls, and uses the answers |
| `src/fixes.ts` | Writes the file with the fixes |
| `src/tally.ts` | Counts the results for each campaign |
| `web/` | The page. `store-browser.js` keeps calls in the browser, `store-server.js` uses the program below |
| `src/server.ts` | The version on your computer |
| `src/tool.ts`, `src/mcp.ts`, `src/misheard.ts` | The version for AI agents: the work, the MCP server, and the command line |
| `plugin/` | What gets installed: the skill, and `scripts/`, built by `npm run build`. Do not edit `scripts/` by hand |
| `trust/` | The trust test: the lines, what the recogniser heard, and the made-up calls built from them |
| `docs/` | The public page, built by `npm run build`. Do not edit it by hand |
| `web/fonts/` | Anek Latin, cut down to the characters the page uses. Its licence is in `OFL.txt` |
| `web/logo.svg`, `web/logo.png` | The logo: an M made of sound bars, with one bar out of place |
| `video/` | The launch video. It is a web page that HyperFrames turns into a video file. `sound.py` mixes the sound |

`npm test` runs the tests. `npm run check` checks the types. `npm run preview` shows the public page on your computer.

To publish: push to GitHub, then in the repository open Settings, Pages, and choose "Deploy from a branch", `main`, `/docs`.

Music in the video: "Rising Game" by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Shortened, and mixed with voices and sound effects.
