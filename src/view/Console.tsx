import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  CornerDownLeft,
  Eraser,
  Maximize2,
  Minimize2,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import type { Bridge, Snapshot } from '../contract';
import { History, completions, confirmText } from './terminal';

type Line = { kind: 'command' | 'result' | 'error' | 'event'; text: string };
type Cycle = { items: ReturnType<typeof completions>; index: number };
type Props = {
  data: Snapshot;
  bridge: Bridge;
  open: boolean;
  close: () => void;
  refresh: () => void;
};

export function Console({ data, bridge, open, close, refresh }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const last = useRef(data.activitySequence);
  const [history] = useState(() => new History());
  const [cycle, setCycle] = useState<Cycle>();
  const [value, setValue] = useState('');
  const [log, setLog] = useState<Line[]>([]);
  const [running, setRunning] = useState(false);
  const cancel = useRef(false);
  const [warning, setWarning] = useState('');
  const [large, setLarge] = useState(false);
  const [intro, setIntro] = useState(true);

  function write(...lines: Line[]) {
    setLog((old) => [...old, ...lines].slice(-500));
  }
  function focus() {
    input.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (!open) return;
    const el = modal.current!;
    el.showModal();
    follow.current = true;
    focus();
    return () => el.close();
  }, [open]);
  useLayoutEffect(() => {
    const node = scroll.current;
    if (node && follow.current) node.scrollTop = node.scrollHeight;
  }, [open, log, warning, large, cycle, value, running]);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, [open, value, large]);
  useEffect(() => {
    const count = data.activitySequence - last.current;
    last.current = data.activitySequence;
    if (!open || count <= 0) return;
    write(
      ...data.activity
        .slice(0, count)
        .reverse()
        .map((entry) => ({
          kind: 'event' as const,
          text:
            new Date(entry.at).toLocaleTimeString() + '  ' + entry.event + '  ' + entry.detail,
        })),
    );
  }, [data, open]);

  function clear() {
    setLog([]);
    setIntro(false);
    follow.current = true;
    focus();
  }
  function replace(text: string, cursor = text.length) {
    setValue(text);
    setWarning('');
    setCycle(undefined);
    requestAnimationFrame(() => {
      focus();
      input.current?.setSelectionRange(cursor, cursor);
    });
  }
  function stop() {
    if (running) {
      if (cancel.current) return;
      cancel.current = true;
      bridge.cancel();
    }
    write({ kind: 'error', text: '^C' });
    history.reset();
    replace('');
  }
  function dismiss() {
    if (running) stop();
    setWarning('');
    setCycle(undefined);
    close();
  }
  function complete(back: boolean) {
    const el = input.current!;
    const items = cycle?.items ?? completions(value, el.selectionStart, data);
    if (!items.length) return false;
    const index =
      ((cycle?.index ?? (back ? 0 : -1)) + (back ? -1 : 1) + items.length) % items.length;
    const choice = items[index];
    replace(choice.text, choice.cursor);
    if (items.length > 1) setCycle({ items, index });
    return true;
  }
  async function run() {
    if (running || !value.trim()) return;
    const lines = value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const message = confirmText(lines);
    setCycle(undefined);
    focus();
    follow.current = true;
    if (!warning && message) {
      setWarning(message);
      return;
    }
    setWarning('');
    cancel.current = false;
    setRunning(true);
    setValue('');
    try {
      for (const line of lines) {
        if (cancel.current) break;
        history.record(line);
        write({ kind: 'command', text: line });
        try {
          const reply = await bridge.act({ type: 'command', line, terminal: true });
          if (reply.quit) break;
          const text =
            reply.output ||
            reply.message ||
            (reply.session ? 'Search opened · ' + reply.session : 'Done');
          write({ kind: reply.failed?.length ? 'error' : 'result', text });
        } catch (error) {
          if (!cancel.current)
            write({
              kind: 'error',
              text: error instanceof Error ? error.message : String(error),
            });
        }
        refresh();
      }
    } finally {
      setRunning(false);
      focus();
    }
  }
  function key(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return;
    const el = e.currentTarget;
    const selected = el.selectionStart !== el.selectionEnd;
    if (e.ctrlKey && e.key === 'c' && !selected && !window.getSelection()?.toString()) {
      e.preventDefault();
      stop();
      return;
    }
    if ((e.ctrlKey && e.key === 'l') || (e.metaKey && e.key === 'k')) {
      e.preventDefault();
      clear();
      return;
    }
    if (running) return;
    if (e.key === 'Tab') {
      if ((cycle || (!e.shiftKey && value.trim())) && complete(e.shiftKey)) e.preventDefault();
      return;
    }
    setCycle(undefined);
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void run();
      return;
    }
    if (e.ctrlKey && e.key === 'u') {
      e.preventDefault();
      replace(value.slice(el.selectionEnd), 0);
      return;
    }
    if (selected || e.altKey || e.metaKey || e.shiftKey || e.ctrlKey) return;
    if (
      (e.key === 'ArrowUp' && !value.slice(0, el.selectionStart).includes('\n')) ||
      (e.key === 'ArrowDown' && !value.slice(el.selectionEnd).includes('\n'))
    ) {
      e.preventDefault();
      replace(history.move(e.key === 'ArrowUp' ? -1 : 1, value));
    }
  }
  if (!open) return null;
  const Expand = large ? Minimize2 : Maximize2;
  const offset = cycle ? Math.floor(cycle.index / 6) * 6 : 0;
  return (
    <dialog
      ref={modal}
      className={'terminal' + (large ? ' expanded' : '')}
      aria-label="Commands"
      onCancel={(e) => {
        e.preventDefault();
        if (warning || cycle) {
          setWarning('');
          setCycle(undefined);
          focus();
        } else dismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="terminalWindow">
        <div className="terminalBar">
          <Terminal />
          <strong>Commands</strong>
          <span className="terminalState">
            <em className={data.running ? 'online' : ''} />
            {data.running ? data.peers.length + ' peers' : 'Offline'}
          </span>
          <button className="icon" title="Clear output (Ctrl+L)" onClick={clear}>
            <Eraser />
          </button>
          <button
            className="icon"
            title={large ? 'Restore' : 'Expand'}
            onClick={() => {
              setLarge(!large);
              focus();
            }}
          >
            <Expand />
          </button>
          <button className="icon" title="Close (Esc)" onClick={dismiss}>
            <X />
          </button>
        </div>
        <div
          className="transcript"
          ref={scroll}
          role="log"
          aria-label="Command output"
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget;
            follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
          }}
          onClick={() => {
            if (!window.getSelection()?.toString()) focus();
          }}
        >
          {intro && (
            <div className="terminalWelcome">
              <strong>Gnutonium</strong> · Type <b>help</b> for commands or <b>status</b> for a
              network summary.
            </div>
          )}
          {log.map((line, i) => (
            <div key={i} className={'line ' + line.kind}>
              {line.kind === 'command' && <b>gnu&gt; </b>}
              {line.text}
            </div>
          ))}
        </div>
        <div className="terminalInput">
          {warning && (
            <div role="alert">{warning} Press Enter again to confirm or Esc to cancel.</div>
          )}
          {cycle && (
            <div className="matches">
              {cycle.items.slice(offset, offset + 6).map((item, i) => (
                <span key={item.text} className={cycle.index === offset + i ? 'current' : ''}>
                  {item.label}
                </span>
              ))}
              {cycle.items.length > 6 && (
                <span>
                  {cycle.index + 1}/{cycle.items.length}
                </span>
              )}
            </div>
          )}
          <div className="prompt">
            <b>{running ? '···' : 'gnu>'}</b>
            <textarea
              aria-label="Command prompt"
              rows={1}
              ref={input}
              readOnly={running}
              value={value}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              placeholder={running ? 'Running…' : ''}
              onKeyDown={key}
              onClick={() => setCycle(undefined)}
              onChange={(e) => {
                history.reset();
                setValue(e.target.value);
                setWarning('');
                setCycle(undefined);
              }}
            />
            <button
              className="icon"
              disabled={!running && !value.trim()}
              onClick={running ? stop : run}
              title={
                running ? 'Stop queue (Ctrl+C)' : warning ? 'Confirm and run' : 'Run (Enter)'
              }
            >
              {running ? <Square /> : <CornerDownLeft />}
            </button>
          </div>
          <div className="shortcuts">
            <span>↑ ↓ History</span>
            <span>Tab Complete</span>
            <span>Shift+Enter New line</span>
            <span>Ctrl+C Interrupt</span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
