import crypto from 'crypto';

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_SALT_BYTES = 16;
const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

let cachedRuntimeSecret: string | null = null;

function getSessionSecret(): string {
  const envSecret = (process.env['SESSION_SECRET'] || '').trim();
  if (envSecret.length >= 16) {
    return envSecret;
  }
  if (!cachedRuntimeSecret) {
    cachedRuntimeSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedRuntimeSecret;
}

export interface SessionTokenPayload {
  sub: number;
  uid: string;
  role: string;
  iat: number;
  exp: number;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SCRYPT_SALT_BYTES).toString('hex');
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash || !storedHash.includes(':')) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || !/^[0-9a-f]+$/i.test(keyHex)) {
    return false;
  }
  const expectedKey = Buffer.from(keyHex, 'hex');
  if (expectedKey.length !== SCRYPT_KEY_LENGTH) {
    return false;
  }
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (derivedKey.length !== expectedKey.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedKey, expectedKey);
}

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
}

function signSegment(encodedPayload: string, secret: string): string {
  const digest = crypto.createHmac('sha256', secret).update(encodedPayload).digest();
  return toBase64Url(digest);
}

export function createSessionToken(
  input: { sub: number; uid: string; role: string },
  options?: { ttlSeconds?: number; secret?: string; nowSeconds?: number },
): string {
  const now = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ttl = options?.ttlSeconds ?? DEFAULT_SESSION_TTL_SECONDS;
  const payload: SessionTokenPayload = {
    sub: input.sub,
    uid: input.uid,
    role: input.role,
    iat: now,
    exp: now + ttl,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = signSegment(encodedPayload, options?.secret ?? getSessionSecret());
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(
  token: string,
  options?: { secret?: string; nowSeconds?: number },
): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) {
    return null;
  }

  const expectedSig = signSegment(encodedPayload, options?.secret ?? getSessionSecret());
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encodedPayload)) as Partial<SessionTokenPayload>;
    if (
      typeof parsed.sub !== 'number' ||
      !Number.isInteger(parsed.sub) ||
      parsed.sub <= 0 ||
      typeof parsed.uid !== 'string' ||
      parsed.uid.length === 0 ||
      typeof parsed.role !== 'string' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    const now = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    if (now >= parsed.exp) {
      return null;
    }
    return parsed as SessionTokenPayload;
  } catch {
    return null;
  }
}
