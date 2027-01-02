/** The public address of the site. On a server it is required, or links would point to localhost. */
export function siteUrl(): string {
  const url = process.env.SITE_URL;
  if (!url && process.env.NODE_ENV === "production") throw new Error("Set SITE_URL, the public address of the site.");
  return url ?? "http://localhost:3000";
}
