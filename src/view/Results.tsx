import { useState } from 'react';
import { ArrowDown, ArrowUp, Download, Info, Link2, Search, X } from 'lucide-react';
import type { FileHit, Snapshot } from '../contract';
import type { ScreenProps } from './App';
import { ContextMenu, Panel, useSelection, type MenuState } from './Selection';
import { Empty, bytes } from './shared';

export function Sessions({ data, go, batch, close }: ScreenProps & { close: () => void }) {
  const [status, setStatus] = useState('all');
  const sessions = data.sessions.filter((s) => status === 'all' || s.status === status);
  const select = useSelection(
    sessions.map((s) => s.id),
    false,
  );
  const ids = select.selected.length ? select.selected : sessions.map((s) => s.id);
  return (
    <Panel title="Open searches" close={close}>
      <div className="tools">
        {select.selectBox()}
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Search status"
        >
          {['all', 'active', 'complete', 'failed'].map((key) => (
            <option key={key} value={key}>
              {key === 'all' ? 'All states' : key}
            </option>
          ))}
        </select>
        <small>{select.selected.length} selected</small>
      </div>
      {sessions.map((s) => (
        <div
          className="row selectable"
          key={s.id}
          onClick={(e) => select.choose(s.id, e, true)}
        >
          {select.box(s.id)}
          <div className="grow">
            <strong>
              q{s.number} · {s.search}
            </strong>
            <small>
              {s.status} · {s.resultCount} results
            </small>
          </div>
        </div>
      ))}
      {!sessions.length && <p>No searches in this state.</p>}
      <div className="tools">
        <button
          disabled={!ids.length}
          className="primary"
          onClick={() => {
            go(
              'Search',
              ids.length === data.sessions.length && ids.length > 1 ? 'all' : ids.join(','),
            );
            close();
          }}
        >
          View {select.selected.length ? 'selected' : 'all shown'}
        </button>
        <button
          disabled={!ids.length}
          onClick={() => {
            close();
            batch('close', ids);
          }}
        >
          Clear {select.selected.length ? 'selected' : 'all shown'}
        </button>
      </div>
    </Panel>
  );
}

export function Results({
  hits,
  sessions,
  view,
  batch,
  act,
  inspect,
  busy,
  go,
}: ScreenProps & { hits: FileHit[]; sessions: Snapshot['sessions'] }) {
  const [sort, setSort] = useState<'fileName' | 'fileSize' | 'remoteHost'>('fileName');
  const [direction, setDirection] = useState(1);
  const [menu, setMenu] = useState<MenuState>();
  const list = [...hits].sort(
    (a, b) =>
      direction *
      (sort === 'fileSize' ? a.fileSize - b.fileSize : a[sort].localeCompare(b[sort])),
  );
  const selected = useSelection(list.map((h) => String(h.resultNo)));
  const numbers = new Map(sessions.map((s) => [s.id, s.number]));
  const count = sessions.reduce((n, s) => n + s.resultCount, 0);
  const session = sessions.length === 1 ? sessions[0] : undefined;
  const title = session
    ? 'q' + session.number + ' · ' + session.search
    : view.id === 'all'
      ? 'All results'
      : 'Combined results';
  const ids = selected.selected;
  return (
    <>
      <div className="sectionTitle">
        <h3 title={title}>{title}</h3>
        <small>
          {hits.length} of {count} results
        </small>
        <button
          className="icon"
          title={session ? 'Close search' : 'Leave combined results'}
          onClick={() => (session ? act({ type: 'close', id: session.id }) : go('Search'))}
        >
          <X />
        </button>
      </div>
      {ids.length > 0 && (
        <div className="tools bulk">
          <small>{ids.length} selected</small>
          <button
            className="primary"
            disabled={busy}
            onClick={() => batch('download', ids, selected.clear)}
          >
            <Download />
            Download
          </button>
          <button onClick={() => batch('magnet', ids)}>
            <Link2 />
            Copy magnets
          </button>
          <button onClick={selected.clear}>Deselect</button>
        </div>
      )}
      {list.length ? (
        <div className="scroll">
          <table className="results">
            <thead>
              <tr>
                <th>{selected.selectBox()}</th>
                {(
                  [
                    ['fileName', 'File name'],
                    ['fileSize', 'Size'],
                    ['remoteHost', 'Source'],
                  ] as const
                ).map(([key, label]) => (
                  <th key={key}>
                    <button
                      onClick={() => {
                        setSort(key);
                        setDirection(sort === key ? -direction : 1);
                      }}
                    >
                      {label}
                      {sort === key && (direction === 1 ? <ArrowUp /> : <ArrowDown />)}
                    </button>
                  </th>
                ))}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.map((hit) => {
                const number = hit.resultNo,
                  id = String(number);
                const details = () => inspect({ result: number });
                const source = hit.remoteHost + ':' + hit.remotePort;
                return (
                  <tr
                    key={id}
                    className={selected.checked.has(id) ? 'marked' : ''}
                    onClick={(e) => {
                      if (!(e.target as Element).closest('button')) selected.choose(id, e);
                    }}
                    onDoubleClick={(e) => {
                      if (!(e.target as Element).closest('input,button')) details();
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      const targets = selected.checked.has(id) ? ids : [id];
                      if (!selected.checked.has(id)) selected.choose(id, e);
                      setMenu({
                        x: e.clientX,
                        y: e.clientY,
                        actions: [
                          ['Details', details],
                          [
                            'Download (' + targets.length + ')',
                            () => batch('download', targets, selected.clear),
                          ],
                          ['Download as…', () => inspect({ result: number }, true)],
                          ['Copy magnet links', () => batch('magnet', targets)],
                          ['Browse source', () => act({ type: 'browse', value: source })],
                        ],
                      });
                    }}
                  >
                    <td>{selected.box(id)}</td>
                    <td>
                      <bdi>{hit.fileName}</bdi>
                      <small>
                        #{number}
                        {!session ? ' · q' + numbers.get(hit.queryIdHex) : ''}
                        {hit.busy ? ' · Busy' : ''}
                      </small>
                    </td>
                    <td>{bytes(hit.fileSize)}</td>
                    <td>{source}</td>
                    <td>
                      <div className="actions">
                        <button className="icon" title="Result details" onClick={details}>
                          <Info />
                        </button>
                        <button
                          className="icon"
                          title="Copy magnet link"
                          onClick={() => act({ type: 'magnet', number })}
                        >
                          <Link2 />
                        </button>
                        <button
                          className="icon accent"
                          title="Download"
                          disabled={busy}
                          onClick={() => act({ type: 'download', number })}
                        >
                          <Download />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          icon={Search}
          title={
            session?.error || (count ? 'No matches for this file type' : 'No results yet')
          }
          text={
            count
              ? 'Choose All files to see every result.'
              : 'Try different keywords or search again when more peers connect.'
          }
        />
      )}
      {menu && <ContextMenu menu={menu} close={() => setMenu(undefined)} />}
    </>
  );
}
