import { useState } from 'react';
import type { ScreenProps } from './App';

export function Discovery({ data, act, busy }: Pick<ScreenProps, 'data' | 'act' | 'busy'>) {
  const [url, setUrl] = useState('');
  const [draft, setDraft] = useState<string>();
  const saved = data.options.caches.join('\n');
  const locked = data.running || busy;

  async function add() {
    if (await act({ type: 'addCache', value: url.trim() })) setUrl('');
  }

  async function saveList() {
    if (draft === undefined || locked) return;
    const caches = draft
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (await act({ type: 'settings', options: { ...data.options, caches } }))
      setDraft(undefined);
  }

  return (
    <>
      <h3>GWebCaches</h3>
      <p>
        Add a cache for peer discovery. Gnutonium saves it immediately and can check it during
        discovery.
      </p>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          type="url"
          required
          aria-label="New GWebCache URL"
          placeholder="https://example.org/cache"
          value={url}
          disabled={busy || draft !== undefined}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button className="primary" disabled={busy || draft !== undefined || !url.trim()}>
          Add cache
        </button>
      </form>
      <label>
        Saved caches · {data.options.caches.length} of 200
        <textarea
          aria-label="GWebCaches"
          rows={10}
          spellCheck={false}
          value={draft ?? saved}
          readOnly={locked}
          onChange={(e) => setDraft(e.target.value === saved ? undefined : e.target.value)}
        />
      </label>
      <small>
        {data.running
          ? 'Disconnect to edit or remove existing URLs.'
          : 'Edit one URL per line. Saving an empty list restores the bundled defaults.'}
      </small>
      {draft !== undefined && (
        <div className="tools">
          <button disabled={busy} onClick={() => setDraft(undefined)}>
            Discard edits
          </button>
          <button className="primary" disabled={locked} onClick={saveList}>
            Save list
          </button>
        </div>
      )}
    </>
  );
}
