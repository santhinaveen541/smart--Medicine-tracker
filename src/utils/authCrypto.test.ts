import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from './authCrypto.ts';

describe('authCrypto', () => {
  it('hashes identical passwords with unique salts', async () => {
    const h1 = await hashPassword('StrongPass!123');
    const h2 = await hashPassword('StrongPass!123');
    assert.notEqual(h1, h2);
    assert.equal(h1.split(':').length, 2);
  });

  it('verifies matching password and rejects wrong password', async () => {
    const stored = await hashPassword('MediTrack#2027');
    assert.equal(await verifyPassword('MediTrack#2027', stored), true);
    assert.equal(await verifyPassword('WrongPassword', stored), false);
    assert.equal(await verifyPassword('', stored), false);
  });

  it('safely rejects malformed stored hashes', async () => {
    assert.equal(await verifyPassword('secret', ''), false);
    assert.equal(await verifyPassword('secret', 'not-a-valid-hash'), false);
    assert.equal(await verifyPassword('secret', 'salt:zzzz'), false);
    assert.equal(await verifyPassword('secret', 'salt:abcd'), false);
  });

  it('creates and verifies valid HMAC session tokens', () => {
    const secret = 'test-signing-secret-with-enough-length';
    const token = createSessionToken(
      { sub: 7, uid: 'local_abc', role: 'pharmacist' },
      { secret, nowSeconds: 1_700_000_000, ttlSeconds: 3600 },
    );
    const verified = verifySessionToken(token, { secret, nowSeconds: 1_700_000_500 });
    assert.deepEqual(verified, {
      sub: 7,
      uid: 'local_abc',
      role: 'pharmacist',
      iat: 1_700_000_000,
      exp: 1_700_003_600,
    });
  });

  it('rejects tampered, wrong-secret, and expired session tokens', () => {
    const secret = 'test-signing-secret-with-enough-length';
    const token = createSessionToken(
      { sub: 7, uid: 'local_abc', role: 'admin' },
      { secret, nowSeconds: 1_700_000_000, ttlSeconds: 60 },
    );
    const [payload, sig] = token.split('.');
    const tampered = `${payload}.${sig.slice(0, -1)}${sig.endsWith('a') ? 'b' : 'a'}`;

    assert.equal(verifySessionToken(tampered, { secret, nowSeconds: 1_700_000_010 }), null);
    assert.equal(
      verifySessionToken(token, { secret: 'different-secret-value-12345', nowSeconds: 1_700_000_010 }),
      null,
    );
    assert.equal(verifySessionToken(token, { secret, nowSeconds: 1_700_000_060 }), null);
    assert.equal(verifySessionToken('invalid.token.shape', { secret }), null);
  });
});
