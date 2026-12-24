import { useEffect, useState } from 'react';
import { ArrowDownToLine, FolderOpen, Info, Monitor, Pause, Play, Trash2 } from 'lucide-react';
import { statuses, type Job, type Stats } from '../contract';
import type { ScreenProps } from './App';
import { bytes, Empty } from './shared';
import { useSelection, ContextMenu, type MenuState } from './Selection';

export function eta(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const minutes = Math.floor(seconds / 60);
  return minutes >= 60
    ? Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
    : minutes
      ? minutes + 'm ' + Math.floor(seconds % 60) + 's'
      : Math.ceil(seconds) + 's';
}
function Summary({ stats }: { stats: Stats }) {
  let rate = 0,
    total = 0,
    done = 0;
  for (const job of stats.jobs) {
    rate += job.rate;
    total += job.fileSize;
    done += job.bytesCompleted;
  }
  return (
    <div className="metrics">
      {[
        [bytes(rate) + '/s', 'Download speed'],
        [bytes(done), 'Transferred'],
        [bytes(Math.max(0, total - done)), 'Remaining'],
        [bytes(stats.libraryBytes), stats.shared + ' shared files'],
      ].map(([value, label]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
function Row({ job }: { job: Job }) {
  const percent =
    job.status === 'complete'
      ? 100
      : job.fileSize
        ? Math.floor((100 * job.bytesCompleted) / job.fileSize)
        : 0;
  return (
    <div className="grow transfer">
      <div>
        <strong>
          <bdi>{job.fileName}</bdi>
        </strong>
        <small>
          {job.id} · {percent}%
        </small>
      </div>
      <progress
        aria-label={job.fileName}
        max={job.fileSize || 1}
        value={job.status === 'complete' ? job.fileSize || 1 : job.bytesCompleted}
      />
      <div>
        <small>
          {job.status.replaceAll('_', ' ')} · {bytes(job.bytesCompleted)} of{' '}
          {bytes(job.fileSize)}
        </small>
        {job.status === 'active' && (
          <small>
            {bytes(job.rate)}/s · ETA {eta((job.fileSize - job.bytesCompleted) / job.rate)}
          </small>
        )}
      </div>
      {job.error && <small className="danger">{job.error}</small>}
    </div>
  );
}
function Jobs({ stats, controls }: { stats: Stats; controls?: ScreenProps }) {
  const [status, setStatus] = useState('all');
  const [filter, setFilter] = useState('');
  const [menu, setMenu] = useState<MenuState>();
  const jobs = stats.jobs.filter(
    (j) =>
      (status === 'all' || j.status === status) &&
      j.fileName.toLowerCase().includes(filter.toLowerCase()),
  );
  const selection = useSelection(
    jobs.map((j) => j.id),
    !!controls,
  );
  const ids = selection.selected;
  const run = (kind: 'pause' | 'resume' | 'remove', targets = ids) =>
    controls?.batch(kind, targets, selection.clear);
  const counts = statuses.map((s) => ({
    s,
    n: stats.jobs.filter((j) => j.status === s).length,
  }));
  const complete = jobs.filter((j) => j.status === 'complete').map((j) => j.id);
  return (
    <>
      <Summary stats={stats} />
      <div className="tools">
        <input
          type="search"
          aria-label="Filter downloads"
          placeholder="Filter downloads"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <select
          aria-label="Download status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">All states ({stats.jobs.length})</option>
          {counts.map(({ s, n }) => (
            <option key={s} value={s}>
              {s.replaceAll('_', ' ')} ({n})
            </option>
          ))}
        </select>
        {controls && (
          <>
            <button
              title="Open read-only transfer monitor"
              onClick={() => controls.act({ type: 'monitorWindow' })}
            >
              <Monitor />
              Monitor
            </button>
            <button title="Open shared folder" onClick={() => controls.act({ type: 'open' })}>
              <FolderOpen />
              Open folder
            </button>
          </>
        )}
      </div>
      {controls && !controls.data.running && (
        <p>Connect to Gnutella to run the download queue.</p>
      )}
      {controls && stats.jobs.length > 0 && (
        <div className="tools bulk">
          {selection.selectBox()}
          <small>{ids.length ? ids.length + ' selected' : jobs.length + ' downloads'}</small>
          {ids.length > 0 ? (
            <>
              <button onClick={() => run('pause')}>
                <Pause />
                Pause
              </button>
              <button onClick={() => run('resume')}>
                <Play />
                Resume
              </button>
              <button className="danger" onClick={() => run('remove')}>
                Remove
              </button>
            </>
          ) : complete.length > 0 ? (
            <button onClick={() => run('remove', complete)}>Clear completed</button>
          ) : null}
        </div>
      )}
      {!jobs.length ? (
        <Empty
          icon={ArrowDownToLine}
          title={stats.jobs.length ? 'No matching downloads' : 'No downloads yet'}
          text={
            stats.jobs.length
              ? 'Try a different filter.'
              : 'Queued transfers will appear here.'
          }
        />
      ) : (
        <div className="card list">
          {jobs.map((job) => {
            const pause = job.status === 'queued' || job.status === 'active';
            const details = () => controls?.inspect({ job: job.id });
            return (
              <div
                key={job.id}
                className={'row ' + (selection.checked.has(job.id) ? 'marked' : '')}
                onClick={(e) => {
                  if (controls && !(e.target as Element).closest('button'))
                    selection.choose(job.id, e);
                }}
                onDoubleClick={(e) => {
                  if (!(e.target as Element).closest('input,button')) details();
                }}
                onContextMenu={(e) => {
                  if (!controls) return;
                  e.preventDefault();
                  const chosen = selection.checked.has(job.id) ? ids : [job.id];
                  if (!selection.checked.has(job.id)) selection.choose(job.id, e);
                  setMenu({
                    x: e.clientX,
                    y: e.clientY,
                    actions: [
                      ['Details', details],
                      ['Pause', () => run('pause', chosen)],
                      ['Resume', () => run('resume', chosen)],
                      ['Remove…', () => run('remove', chosen)],
                    ],
                  });
                }}
              >
                {controls && selection.box(job.id)}
                <Row job={job} />
                {controls && (
                  <div className="actions">
                    <button className="icon" title="Download details" onClick={details}>
                      <Info />
                    </button>
                    {job.status !== 'verifying' && job.status !== 'complete' && (
                      <button
                        className="icon"
                        title={pause ? 'Pause' : 'Resume'}
                        onClick={() => run(pause ? 'pause' : 'resume', [job.id])}
                      >
                        {pause ? <Pause /> : <Play />}
                      </button>
                    )}
                    <button
                      className="icon"
                      title="Remove"
                      onClick={() => run('remove', [job.id])}
                    >
                      <Trash2 />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {menu && <ContextMenu menu={menu} close={() => setMenu(undefined)} />}
    </>
  );
}
export function Downloads(props: ScreenProps) {
  return <Jobs stats={props.data} controls={props} />;
}
export function MonitorWindow({
  read,
  close,
}: {
  read: () => Promise<Stats>;
  close: () => void;
}) {
  const [stats, setStats] = useState<Stats>();
  const [error, setError] = useState('');
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.target as Element).closest('input,select,textarea')) return;
      if (
        e.key === 'q' ||
        (e.ctrlKey && e.key.toLowerCase() === 'c' && !window.getSelection()?.toString())
      ) {
        close();
        return;
      }
      const list = document.querySelector('.content');
      if (!list) return;
      const steps: Record<string, number> = {
        ArrowUp: -65,
        k: -65,
        ArrowDown: 65,
        j: 65,
        PageUp: -list.clientHeight,
        PageDown: list.clientHeight,
        Home: -list.scrollHeight,
        End: list.scrollHeight,
      };
      if (Object.hasOwn(steps, e.key)) {
        e.preventDefault();
        list.scrollTop += steps[e.key];
      }
    };
    window.addEventListener('keydown', keys);
    let running = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        setStats(await read());
        setError('');
      } catch (e) {
        setError(String(e));
      }
      if (running) timer = setTimeout(poll, 1000);
    }
    void poll();
    return () => {
      running = false;
      clearTimeout(timer);
      window.removeEventListener('keydown', keys);
    };
  }, [read, close]);
  return (
    <div className="app monitor">
      <main>
        <header>
          <Monitor />
          <h1>Transfer monitor</h1>
          <small>Read only</small>
        </header>
        <div className="content">
          {error && <p role="alert">{error}</p>}
          {stats && (
            <>
              <Jobs stats={stats} />
              <code>{stats.profile}</code>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
