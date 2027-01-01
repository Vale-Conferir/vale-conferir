const TIME_ZONE = "America/Sao_Paulo";

/** Yesterday in Brasília, as YYYY-MM-DD. */
export function yesterday(now = new Date()): string {
  // Brazil has no daylight saving time since 2019, so 24 hours back is always the previous day.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now.getTime() - 86_400_000);
}

export function isValidDay(day: string): boolean {
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) && day.length === 10;
}
