import { serve } from "@hono/node-server";
import { createApp } from "./api/app.ts";
import { createDb } from "./db.ts";

// Local development only, so it does not accept connections from other machines.
serve({ fetch: createApp(createDb()).fetch, hostname: "127.0.0.1", port: 3001 }, ({ port }) =>
  console.log(`API on http://localhost:${port}/purchases`),
);
