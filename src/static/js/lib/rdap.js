const regions = new Intl.DisplayNames("uk", { type: "region" });
const dateFormat = new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", year: "numeric" });

export function findEntity(data, role, kind) {
  for (const entity of data.entities || []) {
    if (entity.roles?.includes(role) && (!kind || vcard(entity, "kind") === kind)) return entity;
    const nested = findEntity(entity, role, kind);
    if (nested) return nested;
  }
  return null;
}

export function vcard(entity, field) {
  const value = entity?.vcardArray?.[1]?.find(([name]) => name === field)?.[3];
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

export function eventDate(data, action) {
  const event = data.events?.find((item) => item.eventAction === action);
  return event ? new Date(event.eventDate) : null;
}

export function fmtDate(date) {
  return dateFormat.format(date);
}

export function countryName(code) {
  try {
    return `${regions.of(code.toUpperCase())} (${code.toUpperCase()})`;
  } catch {
    return code;
  }
}
