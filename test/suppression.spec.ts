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

      const all = await service.list();
      assert.equal(all.length, 1);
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

  describe('list / count', () => {
    beforeEach(async () => {
      await service.suppress('one@x.com', 'bounce', 'webhook');
      await service.suppress('two@x.com', 'bounce', 'manual');
      await service.suppress('three@x.com', 'complaint', 'webhook');
      await service.suppress('four@x.com', 'manual', 'manual');
    });

    it('filters by reason', async () => {
      const rows = await service.list({reason: 'bounce'});
      assert.equal(rows.length, 2);
      assert.equal(await service.count({reason: 'bounce'}), 2);
    });

    it('filters by source', async () => {
      const rows = await service.list({source: 'webhook'});
      assert.equal(rows.length, 2);
      assert.equal(await service.count({source: 'webhook'}), 2);
    });

    it('filters by search (LIKE on email)', async () => {
      const rows = await service.list({search: 'three'});
      assert.equal(rows.length, 1);
      assert.equal(rows[0].email, 'three@x.com');
    });

    it('paginates', async () => {
      const page1 = await service.list({limit: 2, offset: 0});
      const page2 = await service.list({limit: 2, offset: 2});
      assert.equal(page1.length, 2);
      assert.equal(page2.length, 2);
      assert.notEqual(page1[0].email, page2[0].email);
    });

    it('orders newest first', async () => {
      const all = await service.list();
      assert.equal(all[0].email, 'four@x.com');
      assert.equal(all[all.length - 1].email, 'one@x.com');
    });

    it('counts all when no filter', async () => {
      assert.equal(await service.count(), 4);
    });
  });
});
