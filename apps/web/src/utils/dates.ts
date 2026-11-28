// The team is in Chester: dates are as they were in the UK.
export const UK_TIME_ZONE = "Europe/London";

const ukDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: UK_TIME_ZONE,
});

/** An ISO time or day as its UK date, such as "24 October 2026". */
export const dayOf = (iso: string) => ukDay.format(new Date(iso));

// The one locale whose dates are written year-month-day, as ISO days are.
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: UK_TIME_ZONE });

/** Today's date in the UK, as an ISO day ("2026-11-28"), as a date field holds it. */
export const todayInUk = (now = new Date()) => isoDay.format(now);
