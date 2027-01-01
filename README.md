# Vale Conferir

A tracker for public purchases in Brazil, starting with electronic auctions, built on open data from [PNCP](https://pncp.gov.br), the national procurement portal. The name means "worth checking".

**Status:** in development. The daily collection works locally. There is no website yet.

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

`npm run check` runs the type check and the tests. It needs the database running.

GitHub runs the same check on every pull request and on `main`. The tests never call PNCP.

## How the collection works

- PNCP has one list of purchases created or changed on a day, so a single daily run finds both.
- The PNCP control number identifies each purchase. A newer version replaces the saved one.
- Changes in status, total estimated price, total closed price and proposal dates are written to a history table, in the same transaction. If a purchase changes twice between two collections, only the last version is seen.
- PNCP blocks fast clients. Calls are made one at a time, with a pause and up to five retries.
- Pages are read from the last to the first, because a purchase that changes during the run leaves the list and would make a forward reading skip another one.
