import {after, beforeEach, describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {SuppressionService} from '../src/Suppression';
import {makeFakeDatabase, makeKnex} from './helpers';

describe('SuppressionService', () => {
  const k = makeKnex();
  const db = makeFakeDatabase(k);
  const TABLE = 'email_suppressions';
  let service: SuppressionService;

  beforeEach(async () => {
    await k.schema.dropTableIfExists(TABLE);
    service = new SuppressionService(db, {tableName: TABLE});
    await service.ensureTable();
  });

  after(async () => {
    await k.destroy();
  });

  describe('ensureTable', () => {
    it('is idempotent', async () => {
      await service.ensureTable();
      await service.ensureTable();
      assert.equal(await k.schema.hasTable(TABLE), true);
    });
  });

  describe('suppress', () => {
    it('inserts a new row', async () => {
      const row = await service.suppress('a@x.com', 'bounce', 'webhook', {provider: 'postmark'});
      assert.equal(row.email, 'a@x.com');
      assert.equal(row.reason, 'bounce');
      assert.equal(row.source, 'webhook');
      assert.deepEqual(row.metadata, {provider: 'postmark'});
      assert.equal(typeof row.id, 'number');
    });

    it('normalizes email to lowercase + trim', async () => {
      const row = await service.suppress('  Foo@Example.COM  ');
      assert.equal(row.email, 'foo@example.com');
      assert.equal(await service.isSuppressed('FOO@example.com'), true);
    });

    it('upserts on conflicting email', async () => {
      await service.suppress('dup@x.com', 'bounce', 'webhook');
      const updated = await service.suppress('dup@x.com', 'complaint', 'manual', {note: 'updated'});
      assert.equal(updated.reason, 'complaint');
      assert.equal(updated.source, 'manual');
      assert.deepEqual(updated.metadata, {note: 'updated'});

      const rows = await k(TABLE).select('id');
      assert.equal(rows.length, 1);
    });

    it('handles null metadata', async () => {
      const row = await service.suppress('null-meta@x.com', 'manual', 'manual');
      assert.equal(row.metadata, null);
    });
  });

  describe('isSuppressed / find / unsuppress', () => {
    it('returns false for unknown emails', async () => {
      assert.equal(await service.isSuppressed('unknown@x.com'), false);
      assert.equal(await service.find('unknown@x.com'), null);
    });

    it('returns true for suppressed emails', async () => {
      await service.suppress('known@x.com', 'bounce');
      assert.equal(await service.isSuppressed('known@x.com'), true);
      const row = await service.find('known@x.com');
      assert.ok(row);
      assert.equal(row?.email, 'known@x.com');
    });

    it('deletes via unsuppress', async () => {
      await service.suppress('gone@x.com');
      assert.equal(await service.unsuppress('gone@x.com'), true);
      assert.equal(await service.unsuppress('gone@x.com'), false);
      assert.equal(await service.isSuppressed('gone@x.com'), false);
    });
  });
});
