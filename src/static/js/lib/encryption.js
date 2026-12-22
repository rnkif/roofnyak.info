const magic = new TextEncoder().encode("RNK1");
const iterations = 600000;

async function deriveKey(password, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export function isEncrypted(bytes) {
  return bytes.length > 32 && magic.every((byte, i) => bytes[i] === byte);
}

export async function encrypt(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data));
  const out = new Uint8Array(32 + cipher.length);
  out.set(magic);
  out.set(salt, 4);
  out.set(iv, 20);
  out.set(cipher, 32);
  return out;
}

export async function decrypt(bytes, password) {
  if (!isEncrypted(bytes)) throw new Error("Це зашифровано не тут або дані обрізані.");
  const key = await deriveKey(password, bytes.subarray(4, 20));
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(20, 32) }, key, bytes.subarray(32)));
  } catch {
    throw new Error("Не вдалося розшифрувати. Пароль неправильний або дані пошкоджені.");
  }
}
