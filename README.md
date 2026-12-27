# Call check

Finds phone calls where an AI agent may have misheard the customer.

An AI phone agent writes down every call twice:

- **On the call:** what the agent heard while it was talking. It answered based on this.
- **In the notes:** what a separate AI step wrote afterwards, from the recording.

When the two disagree about a place, a budget or a home size, at least one of them is wrong. Call check finds those calls. You listen to the recording and pick what the customer really said. It is made for calls about buying homes in Mumbai and Pune, in Hindi, Marathi, English or a mix.

There are two ways to use it. Both run the same checks.

| | In the browser | On your computer |
|---|---|---|
| Start | [Open the page](https://nischithn642.github.io/call-check/) | `npm start` |
| Where calls are kept | In that browser | In the `data/` folder, which git ignores |
| Good for | Trying it, or a small batch | Many calls, or calls that must not leave one computer |

## In the browser

[Open the page](https://nischithn642.github.io/call-check/). It starts with ten made-up calls. Press **Check your own calls** to paste one call or open a file.

The page has no server. Your calls are not sent anywhere, and the browser is told to block the page from contacting other websites. They stay in that browser until you press **Delete my calls from this browser**.

## On your computer

Needs Node 24 or newer.

```
npm install
npm start
```

Open http://127.0.0.1:5201. Until you import calls, it shows the ten made-up ones.

## Using the page

1. Press **Listen to the recording**.
2. Answer the question, for example "Which place did the customer say?" The two choices are what was heard on the call and what is in the notes.
3. Press **Next call**.

You can change an answer at any time. The list on the left shows what is left to check, what is done, and calls with no problem found. If your calls come from more than one campaign, pick one above the list. **Results** shows the counts for each campaign.

## What it asks about

The most serious come first.

| Name in the code | When it asks |
|---|---|
| `silent` | The notes have answers, but the customer said two real words or fewer |
| `different` | "Two crore" on the call, "two and a half crore" in the notes |
| `sounds-like` | Something close was heard, like "कंडी वाली" for Kandivali |
| `missing` | It is in the notes, and nothing close was heard |
| `agent-only` | It is in the notes, but only the agent said it |
| `left-out` | It was heard, but the notes leave it out |

It also tells you when the agent asked the customer to repeat, and when the notes are too long to have been said in the time the call lasted. That second one is an estimate, at four words a second.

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

`npm run results` counts the answers on your computer and writes only the counts to `docs/results.json`, which the public page shows. Campaigns become "Campaign 1", "Campaign 2" and so on, because a campaign name can name a client. Get permission before you publish even the counts.

`npm test` fails if a sentence, ID, link or campaign name from the calls in `data/` is in any file or commit that would be pushed. Run it before every push. It cannot spot a sentence that was reworded.

## Limits

- It has been tried on ten made-up calls and on real ones that are not in this repository. The checks were corrected using those same real calls, so they are not a fair test of it.
- The real calls were picked because the customer spoke Hindi or Marathi. They do not show how often calls go wrong in general.
- The notes belong to the customer, not to one call. If someone was called more than once, a detail in the notes may come from another call. Check this before blaming the notes.
- Customers sometimes talk about their health or their family. Leave those calls out by hand: nothing here does it for you.
- A question means "listen to this", not "this is wrong". A call with no questions can still be wrong: if both texts made the same mistake, nothing shows.
- Both texts come from AI. Only listening settles it.
- It knows 54 places around Mumbai and Pune. Add more in `src/facts.ts`. Other places are not checked.
- It does not check names, dates, times or phone numbers.
- It does not play recordings. It links to the page that does, or shows the call ID and time.
- When the agent asked about the budget, a plain "2.5" is read as money. It could be something else.
- Sentences in the notes that quote the agent are skipped. A customer who repeats the agent word for word can be skipped too.
- The "sounds close" match can be wrong. On 25 ordinary made-up sentences it matched a place that was not there in 20 of 1,350 tries (each sentence against each of the 54 places).

## How it is built

TypeScript on Node, with no packages used when it runs. That keeps outside code away from customer calls. No AI is used: the same call always gives the same questions.

| File | Job |
|---|---|
| `src/bring.ts` | Reads a CSV or JSON file |
| `src/clean.ts` | Takes out names and numbers |
| `src/facts.ts` | Finds places, money and home sizes in Hindi, Marathi, English or a mix |
| `src/text.ts` | Compares how two phrases sound |
| `src/check.ts` | Decides what to ask about |
| `src/tally.ts` | Counts the answers for each campaign |
| `web/` | The page. `store-browser.js` keeps calls in the browser, `store-server.js` uses the program below |
| `src/server.ts` | The version on your computer |
| `docs/` | The public page, built by `npm run build`. Do not edit it by hand |

`npm test` runs the tests. `npm run check` checks the types. `npm run preview` shows the public page on your computer.

To publish: push to GitHub, then in the repository open Settings, Pages, and choose "Deploy from a branch", `main`, `/docs`.
