import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptBpoConfig,
  decryptPassword,
  encryptBpoConfig,
  encryptPassword,
} from '../server/security';
import { issueSession, sessionUser } from '../server/installments';

describe('Security — Criptografia AES-256 e Tokens de Sessão', () => {
  it('criptografa e descriptografa senhas de forma reversível e idempotente', () => {
    const plain = 'SenhaSuperSecreta@2026!';
    const enc = encryptPassword(plain);
    assert.ok(enc && enc.startsWith('enc:'));
    assert.notEqual(enc, plain);
    assert.equal(encryptPassword(enc), enc);
    assert.equal(decryptPassword(enc), plain);
  });

  it('criptografa e descriptografa senhas dentro de bpoConfig (sistema e bancos)', () => {
    const cfg = {
      system: { name: 'Omie', user: 'admin@empresa.com', pass: 'omie123' },
      banks: [
        { id: '1', bank: 'Itaú', agency: '0001', account: '12345', user: 'itau', pass: 'bank999' },
      ],
    };

    const encrypted = encryptBpoConfig(cfg);
    assert.ok(encrypted.system.pass.startsWith('enc:'));
    assert.ok(encrypted.banks[0].pass.startsWith('enc:'));

    const decrypted = decryptBpoConfig(encrypted);
    assert.equal(decrypted.system.pass, 'omie123');
    assert.equal(decrypted.banks[0].pass, 'bank999');
  });

  it('emite, valida e rejeita tokens de sessão adulterados ou expirados', () => {
    const secret = 'test-secret-key';
    const now = 1_700_000_000_000;
    const token = issueSession('user-123', secret, now);

    assert.equal(sessionUser(token, secret, now + 1000), 'user-123');
    assert.equal(sessionUser(token + 'x', secret, now + 1000), null);
    assert.equal(sessionUser(token, 'wrong-secret', now + 1000), null);
    // Expirado (mais de 30 dias)
    assert.equal(sessionUser(token, secret, now + 31 * 24 * 60 * 60 * 1000), null);
  });
});
