import {after, beforeEach, describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {EmailGuard} from '../src/EmailGuard';
import {makeFakeDatabase, makeKnex} from './helpers';

describe('EmailGuard facade', () => {
  const k = makeKnex();
  const db = makeFakeDatabase(k);
  let guard: EmailGuard;

  beforeEach(async () => {
    await k.schema.dropTableIfExists('email_suppressions');
    guard = new EmailGuard({tableName: 'email_suppressions'}, db);
    await guard.ensureTable();
  });

  after(async () => {
    await k.destroy();
  });

  describe('check()', () => {
    it('reports suppressed=true when email is in the suppression list', async () => {
      await guard.suppress('blocked@mailinator.com', 'manual');
      const r = await guard.check('blocked@mailinator.com');
      assert.equal(r.suppressed, true);
    });

    it('skips suppression lookup when skipSuppressionCheck is true', async () => {
      await guard.suppress('blocked@mailinator.com', 'manual');
      const r = await guard.check('blocked@mailinator.com', {skipSuppressionCheck: true});
      assert.equal(r.suppressed, false);
    });

    it('records validation failures when recordFailures=true', async () => {
      const r = await guard.check('user@mailinator.com', {recordFailures: true});
      assert.equal(r.valid, false);
      assert.equal(r.checks.disposable, true);
      assert.equal(r.suppressed, true);

      const row = await guard.find('user@mailinator.com');
      assert.ok(row);
      assert.equal(row?.reason, 'disposable');
      assert.equal(row?.source, 'validator');
    });

    it('does not record when recordFailures is omitted', async () => {
      const r = await guard.check('user@mailinator.com');
      assert.equal(r.valid, false);
      assert.equal(r.suppressed, false);
      assert.equal(await guard.find('user@mailinator.com'), null);
    });

    it('records bad syntax with reason=invalid-syntax', async () => {
      const r = await guard.check('not-an-email', {recordFailures: true});
      assert.equal(r.valid, false);
      assert.equal(r.suppressed, true);
      const row = await guard.find('not-an-email');
      assert.equal(row?.reason, 'invalid-syntax');
    });

    it('records spam-trap addresses', async () => {
      const r = await guard.check('abuse@anywhere.com', {recordFailures: true});
      assert.equal(r.suppressed, true);
      const row = await guard.find('abuse@anywhere.com');
      assert.equal(row?.reason, 'spam-trap');
    });
  });

  describe('extra block lists merge into validator', () => {
    it('accepts custom disposable domains via config', async () => {
      const g = new EmailGuard(
        {tableName: 'email_suppressions', extraDisposableDomains: ['my-tmp.test']},
        db
      );
      const r = await g.validate('foo@my-tmp.test');
      assert.equal(r.valid, false);
      assert.equal(r.checks.disposable, true);
    });
  });
});
