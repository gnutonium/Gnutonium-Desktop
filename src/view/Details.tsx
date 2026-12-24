import { useState } from 'react';
import { Download, FolderOpen, Link2 } from 'lucide-react';
import type { SearchHit, DownloadJob } from 'gnutonium';
import type { ScreenProps } from './App';
import { Panel } from './Selection';
import { bytes } from './shared';
function fields(items: Record<string, unknown>) {
  return (
    <dl>
      {Object.entries(items).map(([key, val]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>
            <bdi>
              {val == null || val === ''
                ? '—'
                : typeof val === 'boolean'
                  ? val
                    ? 'Yes'
                    : 'No'
                  : Array.isArray(val)
                    ? val.join('\n') || '—'
                    : String(val)}
            </bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}
function HitInfo({ hit }: { hit: Omit<SearchHit, 'resultNo'> }) {
  return (
    <>
      {fields({
        'File size': hit.fileSize.toLocaleString() + ' bytes',
        Source: hit.remoteHost + ':' + hit.remotePort,
        'Reported speed': hit.speedKBps + ' KB/s',
        'File index': hit.fileIndex,
        Vendor: hit.vendorCode,
        Busy: hit.busy,
        'Needs PUSH': hit.needsPush,
        SHA1: hit.sha1Urn,
        'Other URNs': hit.urns?.filter((u) => u !== hit.sha1Urn),
        Metadata: hit.metadata,
      })}
      <h3>Routing</h3>
      {fields({
        'Via peer': hit.viaPeerKey,
        Hops: hit.queryHops,
        'Query ID': hit.queryIdHex,
        'Servent ID': hit.serventIdHex,
      })}
    </>
  );
}
function JobInfo({ job }: { job: DownloadJob }) {
  return (
    <>
      {fields({
        Status: job.status.replaceAll('_', ' '),
        Progress: bytes(job.bytesCompleted) + ' of ' + bytes(job.fileSize),
        Destination: job.destPath,
        'Partial file': job.incompletePath,
        SHA1: job.sha1Urn,
        URNs: job.urns,
        Created: job.createdAt,
        Updated: job.updatedAt,
        Completed: job.completedAt,
        'Last error': job.error,
        'Active source': job.activeSourceId,
      })}
      <h3>Sources · {job.sources.length}</h3>
      {job.sources.map((s) => (
        <details key={s.id} open={s.id === job.activeSourceId || job.sources.length === 1}>
          <summary>
            {s.id} · {s.remoteHost}:{s.remotePort}
            {s.id === job.activeSourceId ? ' · Active' : ''}
          </summary>
          {fields({
            Result: '#' + s.resultNo,
            Attempts: s.attempts,
            'Without progress': s.failuresWithoutProgress,
            'Last attempt': s.lastAttemptAt,
            'Cooling down until': s.cooldownUntil
              ? new Date(s.cooldownUntil).toLocaleString()
              : undefined,
            'Last error': s.lastError,
          })}
          <details>
            <summary>Source metadata</summary>
            <HitInfo hit={s} />
          </details>
        </details>
      ))}
    </>
  );
}
export function Details({
  data,
  view,
  inspect,
  act,
  pick,
  busy,
  saveAs,
}: ScreenProps & { saveAs: boolean }) {
  const [path, setPath] = useState('');
  const [choosing, setChoosing] = useState(saveAs);
  const item = data.info;
  const close = () => inspect(undefined);
  const target = view.inspect!;
  const matches =
    item &&
    ('job' in target
      ? 'id' in item && target.job === item.id
      : 'resultNo' in item && target.result === item.resultNo);
  return (
    <Panel
      title={'job' in target ? 'Download · ' + target.job : 'Result #' + target.result}
      close={close}
      side
    >
      {!matches ? (
        <p>Waiting for details. This item may no longer be available.</p>
      ) : (
        <>
          <h3 className="filename">
            <bdi>{item.fileName}</bdi>
          </h3>
          {'id' in item ? (
            <JobInfo job={item} />
          ) : (
            <>
              <div className="tools">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    close();
                    void act({ type: 'download', number: item.resultNo });
                  }}
                >
                  <Download />
                  Download
                </button>
                <button onClick={() => setChoosing(!choosing)}>Download as…</button>
                <button
                  className="icon"
                  title="Copy magnet"
                  onClick={() => {
                    close();
                    void act({ type: 'magnet', number: item.resultNo });
                  }}
                >
                  <Link2 />
                </button>
              </div>
              {choosing && (
                <form
                  className="destination"
                  onSubmit={(e) => {
                    e.preventDefault();
                    close();
                    void act({ type: 'download', number: item.resultNo, destination: path });
                  }}
                >
                  <label>
                    New file path
                    <input
                      required
                      value={path}
                      onChange={(e) => setPath(e.target.value)}
                      placeholder="Absolute path including file name"
                    />
                  </label>
                  <div className="tools">
                    <button
                      type="button"
                      onClick={async () => {
                        const folder = await pick('directory');
                        if (folder)
                          setPath(
                            folder.replace(/[\\/]$/, '') +
                              (folder.includes('\\') ? '\\' : '/') +
                              item.fileName.replace(/[\\/:*?"<>|]/g, '_'),
                          );
                      }}
                    >
                      <FolderOpen />
                      Folder
                    </button>
                    <button className="primary" disabled={busy || !path.trim()}>
                      Save here
                    </button>
                  </div>
                  <small>
                    Choose an unused file name. Files outside the shared folder stay private to
                    this client.
                  </small>
                </form>
              )}
              <button
                disabled={!data.running || busy}
                onClick={() => {
                  close();
                  void act({ type: 'browse', value: item.remoteHost + ':' + item.remotePort });
                }}
              >
                Browse this source
              </button>
              <HitInfo hit={item} />
            </>
          )}
        </>
      )}
    </Panel>
  );
}
