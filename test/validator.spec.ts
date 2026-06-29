import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {EmailValidator} from '../src/Validator';

describe('EmailValidator', () => {
  const validator = new EmailValidator({
    extraDisposableDomains: ['custom-disposable.test'],
    extraSpamTrapDomains: ['custom-trap.test'],
  });

  describe('checkSyntax', () => {
    it('accepts well-formed addresses', () => {
      assert.equal(validator.checkSyntax('user@example.com'), true);
      assert.equal(validator.checkSyntax('first.last+tag@sub.example.co.uk'), true);
    });

    it('rejects malformed addresses', () => {
      assert.equal(validator.checkSyntax(''), false);
      assert.equal(validator.checkSyntax('no-at-sign'), false);
      assert.equal(validator.checkSyntax('user@'), false);
      assert.equal(validator.checkSyntax('@example.com'), false);
      assert.equal(validator.checkSyntax('user@@example.com'), false);
      assert.equal(validator.checkSyntax('user@example'), false);
    });

    it('rejects local-parts over 64 chars', () => {
      const long = 'a'.repeat(65) + '@example.com';
      assert.equal(validator.checkSyntax(long), false);
    });
  });

  describe('disposable / spam-trap detection', () => {
    it('flags built-in disposable domains', () => {
      assert.equal(validator.isDisposableDomain('mailinator.com'), true);
      assert.equal(validator.isDisposableDomain('yopmail.com'), true);
    });

    it('honors extraDisposableDomains', () => {
      assert.equal(validator.isDisposableDomain('custom-disposable.test'), true);
    });

    it('does not flag normal providers', () => {
      assert.equal(validator.isDisposableDomain('gmail.com'), false);
    });

    it('flags spam-trap by domain', () => {
      assert.equal(validator.isSpamTrap('anything@example.com'), true);
      assert.equal(validator.isSpamTrap('anything@custom-trap.test'), true);
    });

    it('flags spam-trap by local-part', () => {
      assert.equal(validator.isSpamTrap('abuse@somewhere.com'), true);
      assert.equal(validator.isSpamTrap('postmaster@somewhere.com'), true);
      assert.equal(validator.isSpamTrap('no-reply@somewhere.com'), true);
    });

    it('returns false for clean addresses', () => {
      assert.equal(validator.isSpamTrap('hi@somewhere.com'), false);
    });
  });

  describe('suggestDomain', () => {
    it('suggests fixes for close typos', () => {
      assert.equal(validator.suggestDomain('gmial.com'), 'gmail.com');
      assert.equal(validator.suggestDomain('hotnail.com'), 'hotmail.com');
    });

    it('returns undefined for popular domains', () => {
      assert.equal(validator.suggestDomain('gmail.com'), undefined);
    });

    it('returns undefined when no close match', () => {
      assert.equal(validator.suggestDomain('totally-unrelated-domain.io'), undefined);
    });
  });

  describe('validate', () => {
    it('rejects invalid syntax without DNS', async () => {
      const r = await validator.validate('not-an-email');
      assert.equal(r.valid, false);
      assert.equal(r.checks.syntax, false);
      assert.equal(r.reason, 'Invalid email syntax');
    });

    it('rejects disposable domains before doing MX lookup', async () => {
      const r = await validator.validate('user@mailinator.com');
      assert.equal(r.valid, false);
      assert.equal(r.checks.syntax, true);
      assert.equal(r.checks.disposable, true);
      assert.equal(r.checks.mx, false);
    });

    it('rejects spam-trap before doing MX lookup', async () => {
      const r = await validator.validate('abuse@somewhere.com');
      assert.equal(r.valid, false);
      assert.equal(r.checks.spamTrap, true);
      assert.equal(r.checks.mx, false);
    });

    it('attaches a typo suggestion when available', async () => {
      const r = await validator.validate('user@gmial.com');
      assert.equal(r.suggestion, 'user@gmail.com');
    });

    it('fails when domain has no MX records', async () => {
      // Use a domain that is guaranteed not to have MX records.
      const r = await validator.validate('user@this-domain-should-never-exist-abc123.invalid');
      assert.equal(r.valid, false);
      assert.equal(r.checks.mx, false);
      assert.equal(r.reason, 'No MX records found for domain');
    });
  });
});
