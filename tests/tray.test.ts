import { expect, test } from 'bun:test';
import { downloadTargets, trayImage, trayMenu } from '../src/main/tray-menu';
import { statuses, type Job } from '../src/contract';

const jobs: Job[] = statuses.map((status) => ({
  status,
  id: status,
  fileName: 'sample',
  fileSize: 10000,
  bytesCompleted: 0,
  rate: status === 'active' ? 2048 : 0,
}));

test('tray pause and resume leave failed, completed and verifying jobs alone', () => {
  expect(downloadTargets(jobs, 'pause')).toEqual(['active', 'queued']);
  expect(downloadTargets(jobs, 'resume')).toEqual(['paused']);
});
test('tray image reflects live peer connectivity', () => {
  expect(trayImage({ running: false, peers: 0 })).toBe('views://main/tray-offline.png');
  const connecting = { running: true, peers: 0 };
  expect(trayImage(connecting)).toBe('views://main/tray-connecting.png');
  expect(trayMenu({ ...connecting, jobs: [] })).toContainEqual(
    expect.objectContaining({ label: 'Finding peers' }),
  );
  expect(trayImage({ running: true, peers: 1 })).toBe('views://main/tray-online.png');
});

test('tray reflects network and download state', () => {
  const offline = trayMenu({ running: false, peers: 0, jobs: [] });
  expect(offline).toContainEqual({ type: 'normal', label: 'Offline', enabled: false });
  expect(offline).toContainEqual(expect.objectContaining({ action: 'start' }));
  expect(offline).toContainEqual(expect.objectContaining({ action: 'pause', enabled: false }));
  expect(offline).toContainEqual(
    expect.objectContaining({ action: 'resume', enabled: false }),
  );
  const online = trayMenu({ running: true, peers: 2, jobs });
  expect(online).toContainEqual(expect.objectContaining({ label: '2 peers' }));
  expect(online).toContainEqual(expect.objectContaining({ label: '1 active · 2.0 KB/s' }));
  for (const action of ['stop', 'show', 'quit', 'pause', 'resume'])
    expect(online).toContainEqual(expect.objectContaining({ action }));
});
