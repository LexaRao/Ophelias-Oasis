export const hotelTimeZone = "America/Los_Angeles";

const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: hotelTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function dateOffset(days = 0, from = new Date()) {
  const day = typeof from === "string" ? from : calendar.format(from);
  // Add calendar days without crossing a 23- or 25-hour daylight-saving day.
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
