export const recordTypes = {
  1: "A",
  2: "NS",
  5: "CNAME",
  6: "SOA",
  12: "PTR",
  15: "MX",
  16: "TXT",
  28: "AAAA",
  33: "SRV",
  43: "DS",
  46: "RRSIG",
  48: "DNSKEY",
  64: "SVCB",
  65: "HTTPS",
  257: "CAA",
};

const dnsErrors = {
  1: "Сервер не зрозумів запит.",
  2: "DNS-сервер домену не відповідає (SERVFAIL).",
  3: "Такого домену не існує (NXDOMAIN).",
  5: "DNS-сервер відмовив у запиті.",
};

export async function dnsQuery(name, type) {
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`;
  const response = await fetch(url, { headers: { accept: "application/dns-json" } });
  if (!response.ok) throw new Error(`DNS-сервер відповів кодом ${response.status}.`);
  const data = await response.json();
  if (data.Status in dnsErrors) throw new Error(dnsErrors[data.Status]);
  return (data.Answer || []).map((answer) => ({
    name: answer.name,
    type: recordTypes[answer.type] || String(answer.type),
    ttl: answer.TTL,
    data: answer.data,
  }));
}

export async function rdap(path) {
  const response = await fetch(`https://rdap.org/${path}`, { headers: { accept: "application/rdap+json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Сервер RDAP відповів кодом ${response.status}.`);
  return response.json();
}

export function isIPv4(text) {
  const parts = text.split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

export function expandIPv6(text) {
  let address = text.trim().toLowerCase();
  const v4 = address.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    if (!isIPv4(v4[1])) return null;
    const [a, b, c, d] = v4[1].split(".").map(Number);
    address = address.slice(0, -v4[1].length) + ((a << 8) | b).toString(16) + ":" + ((c << 8) | d).toString(16);
  }
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => group.padStart(4, "0"));
}

export function isIPv6(text) {
  return text.includes(":") && expandIPv6(text) !== null;
}

export function reverseName(ip) {
  if (isIPv4(ip)) return `${ip.split(".").reverse().join(".")}.in-addr.arpa`;
  return `${expandIPv6(ip).join("").split("").reverse().join(".")}.ip6.arpa`;
}
