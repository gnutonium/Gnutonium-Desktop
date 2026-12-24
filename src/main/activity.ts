import type { GnutellaEvent } from 'gnutonium';
import type { Mode, Entry } from '../contract';
const verbose = new Set([
  'PEER_MESSAGE_RECEIVED',
  'PEER_MESSAGE_SENT',
  'HANDSHAKE_DEBUG',
  'PONG',
  'PING_SENT',
  'QUERY_RECEIVED',
  'QUERY_RESULT',
]);
export class Activity {
  mode: Mode = 'summary';
  entries: Entry[] = [];
  sequence = 0;
  ignore = new Set<string>();
  add(entry: Entry) {
    if (
      this.mode === 'off' ||
      (this.mode === 'downloads' &&
        !entry.event.startsWith('DOWNLOAD_') &&
        entry.event !== 'MAINTENANCE_ERROR') ||
      this.ignore.has(entry.event)
    )
      return;
    this.sequence++;
    this.entries.unshift(entry);
    if (this.entries.length > 500) this.entries.pop();
  }
  record(e: GnutellaEvent) {
    if (this.mode === 'off' || (this.mode === 'summary' && verbose.has(e.type))) return false;
    const download =
      e.type.startsWith('DOWNLOAD_') ||
      (e.type === 'MAINTENANCE_ERROR' && e.operation === 'DOWNLOAD_MANAGER');
    if (this.mode === 'downloads' && !download) return false;
    const tags: string[] = [e.type];
    if ('payloadTypeName' in e)
      tags.push(
        e.payloadTypeName,
        (e.type === 'PEER_MESSAGE_SENT' ? 'TX:' : 'RX:') + e.payloadTypeName,
      );
    if (e.type === 'QUERY_RECEIVED') tags.push('QUERY', 'RX:QUERY', 'EVENT:QUERY_RECEIVED');
    if (e.type === 'QUERY_RESULT') tags.push('QUERY_HIT', 'EVENT:QUERY_RESULT');
    if (e.type === 'QUERY_SENT') tags.push('QUERY', 'TX:QUERY', 'EVENT:QUERY_SENT');
    if (e.type === 'PING_SENT') tags.push('PING', 'TX:PING', 'EVENT:PING_SENT');
    if (e.type === 'PONG') tags.push('EVENT:PONG');
    if (tags.some((tag) => this.ignore.has(tag))) return false;
    const { at, type, ...fields } = e;
    const parts = Object.entries(fields).map(([key, value]) => {
      if (key === 'peer' && 'peer' in e && typeof e.peer !== 'string')
        return e.peer.remoteLabel + ' ' + (e.peer.userAgent || '');
      if (key === 'hit' && e.type === 'QUERY_RESULT')
        return (
          '#' +
          e.hit.resultNo +
          ' ' +
          e.hit.fileName +
          ' · ' +
          e.hit.fileSize +
          ' bytes · ' +
          e.hit.queryIdHex +
          ' · ' +
          e.hit.remoteHost +
          ':' +
          e.hit.remotePort +
          ' via ' +
          e.hit.viaPeerKey
        );
      if (key === 'message' || key === 'fileName' || key === 'search') return String(value);
      return key + '=' + String(value);
    });
    this.add({ at, event: type, detail: parts.join(' · ').slice(0, 1600) });
    return true;
  }
}
