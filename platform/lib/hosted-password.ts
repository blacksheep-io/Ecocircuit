import {randomBytes, scrypt, timingSafeEqual} from "node:crypto";

const FORMAT = /^scrypt-v1\$([0-9a-f]{32})\$([0-9a-f]{64})$/;
const COST = {N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024};

function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, Buffer.from(salt, "hex"), 32, COST, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function validVerifier(value: string | undefined): value is string {
  return typeof value === "string" && FORMAT.test(value);
}

export async function makeVerifier(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  return ["scrypt-v1", salt, (await derive(password, salt)).toString("hex")].join("$");
}

export async function verifyPassword(password: string, verifier: string): Promise<boolean> {
  const match = FORMAT.exec(verifier);
  if (!match) return false;
  return timingSafeEqual(await derive(password, match[1]), Buffer.from(match[2], "hex"));
}
