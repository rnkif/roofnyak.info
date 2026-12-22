export function plural(n, one, few, many) {
  const whole = Math.abs(Math.trunc(n));
  if (whole % 10 === 1 && whole % 100 !== 11) return one;
  if (whole % 10 >= 2 && whole % 10 <= 4 && (whole % 100 < 12 || whole % 100 > 14)) return few;
  return many;
}

export function daysFrom(date, now = Date.now()) {
  return Math.floor((date.getTime() - now) / 86400000);
}
