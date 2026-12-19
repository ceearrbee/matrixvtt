// A YjsManager already in a campaign room. Every manager applies the same
// settings update, so peers start in sync and the transport may send.
import * as Y from 'yjs';
import { YjsManager } from '../../state/YjsManager.js';

const seedDoc = new Y.Doc();
seedDoc.getMap('settings').set('', { name: 'Test campaign' });
const CAMPAIGN_SEED = Y.encodeStateAsUpdate(seedDoc);

export function campaignYjsManager(roomId) {
  const manager = new YjsManager(roomId);
  Y.applyUpdate(manager.doc, CAMPAIGN_SEED, 'snapshot');
  return manager;
}
