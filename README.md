<img src="web/logo.svg" width="64" alt="">

# Misheard

Finds the words an AI phone agent misheard, and writes one file with the fixes.

[![A 32-second launch video: a customer says "Kandivali", the AI hears "Candy Valley", and Misheard finds the mistake and writes the fix.](video/misheard-launch.webp)](https://nischithn642.github.io/call-check/launch.mp4)

**[Watch it with sound](https://nischithn642.github.io/call-check/launch.mp4)** (32 seconds). The call in it is made up, with computer voices.

An AI phone agent writes down every call twice:

- **On the call:** what the agent heard while it was talking. It answered based on this.
- **In the notes:** what a separate AI step wrote afterwards, from the recording.

When the two disagree about a place, a budget or a home size, at least one of them is wrong. Misheard finds those calls, decides which one is wrong, and says why. When the text does not show it, it says "Not sure" instead of guessing. It is made for calls about buying homes in Mumbai and Pune, in Hindi, Marathi, English or a mix.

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

## Two ways to use it

Both run the same checks.

| | In the browser | On your computer |
|---|---|---|
| Start | [Open the page](https://nischithn642.github.io/call-check/) | `npm start` |
| Where calls are kept | In that browser | In the `data/` folder, which git ignores |
| Good for | Trying it, or a small batch | Many calls, or calls that must not leave one computer |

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
| The heard words sound like the place, amount or size in the notes, and are not a real one themselves | The AI agent |
| The agent asked for it, and the short answer it heard has no place, amount or size in it | The AI agent |
| The agent said one of the two back, and the customer did not say no | Whichever text has the other one |
| The customer said it more than once, and the notes leave it out | The notes |
| The call is too short for everything in the notes to have been said, at four words a second | The notes |
| None of these | Not sure |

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

- It has been tried on ten made-up calls and on real ones that are not in this repository. The rules were tuned on those same real calls, so they are not a fair test of it. Almost none of its decisions have been compared with the recording yet, so nobody knows how often it is right.
- The real calls were picked because the customer spoke Hindi or Marathi. They do not show how often calls go wrong in general.
- The notes belong to the customer, not to one call. If someone was called more than once, a detail in the notes may come from another call. Check this before blaming the notes.
- Customers sometimes talk about their health or their family. Leave those calls out by hand: nothing here does it for you.
- The fixes have not been tried on a real AI agent yet, so nobody knows how much they help. Adding too many words to an agent's word list can also make it worse. Try them on a few calls first.
- It reads text. It does not listen. Its decisions are likely, not certain, and only the recording settles it.
- A call with no mistake found can still have one: if both texts made the same mistake, nothing shows.
- It knows 55 places around Mumbai and Pune. Add more in `src/facts.ts`. Other places are not checked.
- It does not check names, dates, times or phone numbers.
- It does not play recordings. The file with the fixes links to each one, if your export has a link, and shows the call ID and time.
- When the agent asked about the budget, a plain "2.5" is read as money. It could be something else.
- Sentences in the notes that quote the agent are skipped. A customer who repeats the agent word for word can be skipped too.
- The "sounds close" match can be wrong. On 25 ordinary made-up sentences it matched a place that was not there in 20 of 1,350 tries (each sentence against each of the first 54 places).

## How it is built

TypeScript on Node, with no packages used when it runs. That keeps outside code away from customer calls. No AI is used: the same call always gives the same answer.

| File | Job |
|---|---|
| `src/bring.ts` | Reads a CSV or JSON file |
| `src/clean.ts` | Takes out names and numbers |
| `src/facts.ts` | Finds places, money and home sizes in Hindi, Marathi, English or a mix |
| `src/text.ts` | Compares how two phrases sound |
| `src/check.ts` | Finds where the two texts disagree |
| `src/decide.ts` | Decides which one is wrong, and says why |
| `src/fixes.ts` | Writes the file with the fixes |
| `src/tally.ts` | Counts the results for each campaign |
| `web/` | The page. `store-browser.js` keeps calls in the browser, `store-server.js` uses the program below |
| `src/server.ts` | The version on your computer |
| `docs/` | The public page, built by `npm run build`. Do not edit it by hand |
| `web/fonts/` | Anek Latin, cut down to the characters the page uses. Its licence is in `OFL.txt` |
| `web/logo.svg`, `web/logo.png` | The logo: an M made of sound bars, with one bar out of place |
| `video/` | The launch video. It is a web page that HyperFrames turns into a video file. `sound.py` mixes the sound |

`npm test` runs the tests. `npm run check` checks the types. `npm run preview` shows the public page on your computer.

To publish: push to GitHub, then in the repository open Settings, Pages, and choose "Deploy from a branch", `main`, `/docs`.

Music in the video: "Rising Game" by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Shortened, and mixed with voices and sound effects.
