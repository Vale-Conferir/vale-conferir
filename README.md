# Vale Conferir

A tracker for public purchases in Brazil, starting with electronic auctions, built on open data from [PNCP](https://pncp.gov.br), the national procurement portal. The name means "worth checking".

**Status:** in development. The daily collection, the search API and the search page work locally. Nothing is published yet.

![Search page with two purchases of school meals, shown as price tags](.github/search-page.png)

## Run it

You need Node.js 24 or newer and Docker.

```sh
npm install
cp .env.example .env
npm run generate
npm run db:up
npm run db:migrate
npm run collect -- 2026-12-31
```

Without a date, it collects yesterday in Brasília time. The day must be over, because today's list is still growing. Run it again and nothing is duplicated.

To search what was collected, run `npm run api` and open <http://localhost:3001/purchases?q=merenda&state=MT>.

To open the site, keep the API running and, in another terminal:

```sh
cd site
npm install
cp .env.example .env.local
npm run dev
```

Then open <http://localhost:3000>.

`npm run check` runs the type check and the tests. It needs the database running. The site has its own `npm run check`, which needs nothing running.

GitHub runs the same check on every pull request and on `main`. The tests never call PNCP.

## How the collection works

- PNCP has one list of purchases created or changed on a day, so a single daily run finds both.
- The PNCP control number identifies each purchase. A newer version replaces the saved one.
- Changes in status, total estimated price, total closed price and proposal dates are written to a history table, in the same transaction. If a purchase changes twice between two collections, only the last version is seen.
- PNCP blocks fast clients. Calls are made one at a time, with a pause and up to five retries.
- Pages are read from the last to the first, because a purchase that changes during the run leaves the list and would make a forward reading skip another one.

## How the search works

`GET /purchases` takes `q`, `city`, `state`, `from`, `to` and `page`, all optional, and returns 20 purchases per page, the newest first.

- It compares words without accents, by their beginning, and knows the usual plurals: "material" and "materiais" find the same purchases.
- Official texts rarely use everyday words. A short list adds the official ones: "remédio" also looks for "medicamento". The answer includes the words that were searched, where they are in each text, and when the most recent day was collected.
- `from` and `to` are days of publication, as `YYYY-MM-DD` in Brasília time. Both are included.
- "Mão de obra" (labour) does not count as "obra" (building work).
- A search takes up to 8 different words, not counting small ones such as "de" and "para".
- A topic outside the list is found only by the words typed.
