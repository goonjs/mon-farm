/**
 * `FirestoreLayer` on the Firebase JS SDK (E01-S09). The only file of the sync
 * code that touches `firebase/firestore`; everything it carries out is decided
 * in `firestore-remote.ts`. Proven against the emulator (`firestore/sync.test.ts`).
 *
 * Reads go to the server (`getDocFromServer`, `getDocsFromServer`): the SDK's
 * own cache must never answer for the server, because our event store is the
 * one durable copy (architecture §Sync engine).
 */

import {
  collection,
  collectionGroup,
  doc,
  getCountFromServer,
  getDocFromServer,
  getDocsFromServer,
  limit as limitTo,
  orderBy,
  query,
  startAfter,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';

import { SERVER_TIMESTAMP, type DocWrite, type FirestoreLayer } from './firestore-remote';

/** The server's stamp as epoch milliseconds; anything else (not yet stamped) is null. */
function readable(data: DocumentData): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  if ('receivedAt' in out) out.receivedAt = out.receivedAt instanceof Timestamp ? out.receivedAt.toMillis() : null;
  return out;
}

export function sdkLayer(db: Firestore): FirestoreLayer {
  return {
    async commit(writes: readonly DocWrite[]) {
      const batch = writeBatch(db);
      for (const w of writes) {
        const data: Record<string, unknown> = { ...w.data };
        for (const [key, value] of Object.entries(data)) if (value === SERVER_TIMESTAMP) data[key] = serverTimestamp();
        batch.set(doc(db, w.path), data);
      }
      await batch.commit();
    },

    async get(path) {
      const snap = await getDocFromServer(doc(db, path));
      return snap.exists() ? readable(snap.data()) : null;
    },

    async groupsOf(userId) {
      // The rules allow this listing only when filtered to one's own uid; the `members.uid`
      // collection-group index is in firestore.indexes.json.
      const snap = await getDocsFromServer(query(collectionGroup(db, 'members'), where('uid', '==', userId)));
      return snap.docs.flatMap((d) => (d.ref.parent.parent ? [{ groupId: d.ref.parent.parent.id, role: d.data().role }] : []));
    },

    async countSales(groupId) {
      // A server-side count of the `sale_started` events (a sys event's own payload sits under `payload.payload`
      // in the envelope): one aggregate read, no event downloaded. Members may list their group's events.
      const snap = await getCountFromServer(query(collection(db, 'groups', groupId, 'events'), where('payload.payload.t', '==', 'sale_started')));
      return snap.data().count;
    },

    async eventsSince(groupId, sinceMs, after, limit) {
      // Ordered by receivedAt, then by document id (implicit): the documents of one batch share a
      // stamp, so a page may end inside it and the next starts right after the last document seen.
      const q = query(
        collection(db, 'groups', groupId, 'events'),
        where('receivedAt', '>=', Timestamp.fromMillis(sinceMs)),
        orderBy('receivedAt'),
        ...(after ? [startAfter(after as QueryDocumentSnapshot)] : []),
        ...(limit ? [limitTo(limit)] : []),
      );
      const snap = await getDocsFromServer(q);
      const last = snap.docs[snap.docs.length - 1];
      return { docs: snap.docs.map((d) => readable(d.data())), next: limit && snap.docs.length === limit ? last : null };
    },
  };
}
