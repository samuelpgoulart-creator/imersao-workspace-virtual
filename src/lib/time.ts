export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

/** Formats a UTC ISO timestamp in the chosen IANA time zone (pt-BR). No fixed offsets. */
export function formatInTimeZone(
  utcIso: string,
  timeZone: string = DEFAULT_TIME_ZONE,
  options: Intl.DateTimeFormatOptions = { dateStyle: "short", timeStyle: "short" },
): string {
  return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone }).format(new Date(utcIso));
}
