import type { MenuItemConfig } from 'electrobun/main';
import type { Job } from '../contract';
import { bytes } from '../format';

export function downloadTargets(jobs: Job[], action: 'pause' | 'resume') {
  return jobs
    .filter((j) =>
      action === 'pause'
        ? j.status === 'queued' || j.status === 'active'
        : j.status === 'paused',
    )
    .map((j) => j.id);
}

type Connection = { running: boolean; peers: number };

export function trayImage({ running, peers }: Connection) {
  const state = !running ? 'offline' : peers === 0 ? 'connecting' : 'online';
  return `views://main/tray-${state}.png`;
}

export function trayMenu({
  running,
  peers,
  jobs,
}: Connection & { jobs: Job[] }): MenuItemConfig[] {
  const connection = !running
    ? 'Offline'
    : peers === 0
      ? 'Finding peers'
      : peers + (peers === 1 ? ' peer' : ' peers');
  const active = jobs.filter((j) => j.status === 'active');
  const rate = active.reduce((sum, j) => sum + j.rate, 0);
  return [
    { type: 'normal', label: 'Show Gnutonium', action: 'show' },
    { type: 'divider' },
    { type: 'normal', label: connection, enabled: false },
    {
      type: 'normal',
      label: active.length + ' active · ' + bytes(rate) + '/s',
      enabled: false,
    },
    { type: 'divider' },
    {
      type: 'normal',
      label: running ? 'Disconnect' : 'Connect',
      action: running ? 'stop' : 'start',
    },
    {
      type: 'normal',
      label: 'Pause downloads',
      action: 'pause',
      enabled: downloadTargets(jobs, 'pause').length > 0,
    },
    {
      type: 'normal',
      label: 'Resume paused downloads',
      action: 'resume',
      enabled: downloadTargets(jobs, 'resume').length > 0,
    },
    { type: 'divider' },
    { type: 'normal', label: 'Quit Gnutonium', action: 'quit' },
  ];
}
