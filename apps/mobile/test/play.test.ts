import * as node from 'node:crypto';
import { describe, expect, it } from 'vitest';
import * as play from '../src/play/crypto';
import { adminDb, FieldValue, Store } from '../src/play/store';

describe('the play version stand-ins', () => {
  it('hashes like the real thing, at every length around a block', () => {
    for (const n of [0, 1, 54, 55, 56, 63, 64, 65, 200]) {
      const text = 'é'.repeat(n);
      expect(play.createHash('sha256').update(text).digest('hex')).toBe(node.createHash('sha256').update(text).digest('hex'));
      expect(play.createHmac('sha256', text).update('a').digest('hex')).toBe(node.createHmac('sha256', text).update('a').digest('hex'));
    }
  });

  it('finds, sorts, changes and removes', async () => {
    const db = adminDb(new Store());
    for (const [id, at] of [['a', 1], ['b', 3], ['c', 2]] as const) await db.doc(`calls/${id}`).set({ at, members: ['me', id], deep: { x: 1 } });
    await db.doc('calls/a/private/me').set({ note: 'hi' });
    const found = await db.collection('calls').where('members', 'array-contains', 'me').where('at', '>=', 2).orderBy('at', 'desc').get();
    expect(found.docs.map((d) => d.id)).toEqual(['b', 'c']);
    await db.doc('calls/a').update({ 'deep.y': 2, at: FieldValue.delete() });
    expect((await db.doc('calls/a').get()).data()).toEqual({ members: ['me', 'a'], deep: { x: 1, y: 2 } });
    await db.recursiveDelete(db.doc('calls/a'));
    expect((await db.collectionGroup('private').get()).empty).toBe(true);
  });

  it('writes all or nothing, one transaction at a time', async () => {
    const db = adminDb(new Store());
    const n = db.doc('counts/n');
    await n.set({ n: 0 });
    const add = () => db.runTransaction(async (tx) => {
      const old = (await tx.get(n) as Awaited<ReturnType<typeof n.get>>).get('n') as number;
      await Promise.resolve();
      tx.set(n, { n: old + 1 });
    });
    await Promise.all([add(), add(), add()]);
    expect((await n.get()).get('n')).toBe(3);
    const bad = db.batch().set(n, { n: 99 }).create(n, { n: 100 });
    await expect(bad.commit()).rejects.toMatchObject({ code: 6 });
    expect((await n.get()).get('n')).toBe(3);
  });
});
