import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function useSelection(ids: string[], enabled = true) {
  const [chosen, setChosen] = useState<string[]>([]);
  const anchor = useRef<string | undefined>(undefined);
  const available = new Set(ids);
  const selected = chosen.filter((id) => available.has(id));
  const checked = new Set(selected);
  function choose(id: string, event: MouseEvent, toggle = false) {
    const from = ids.indexOf(anchor.current ?? ''),
      to = ids.indexOf(id);
    const add = event.metaKey || event.ctrlKey;
    if (event.shiftKey && from >= 0) {
      const span = ids.slice(Math.min(from, to), Math.max(from, to) + 1);
      setChosen(add ? [...new Set([...selected, ...span])] : span);
    } else {
      anchor.current = id;
      setChosen(
        toggle || add
          ? checked.has(id)
            ? selected.filter((k) => k !== id)
            : [...selected, id]
          : [id],
      );
    }
  }
  useEffect(() => {
    if (!enabled) return;
    function shortcut(event: KeyboardEvent) {
      if (
        (event.target as Element)?.closest(
          'input:not([type=checkbox]),textarea,select,[contenteditable]',
        )
      )
        return;
      if (document.querySelector('dialog[open]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setChosen(ids);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [ids, enabled]);
  const all = ids.length > 0 && ids.length === selected.length;
  const selectAll = () => setChosen(all ? [] : ids);
  function box(id: string) {
    return (
      <input
        type="checkbox"
        aria-label={'Select ' + id}
        checked={checked.has(id)}
        readOnly
        onClick={(e) => {
          e.stopPropagation();
          choose(id, e, true);
        }}
      />
    );
  }
  function selectBox() {
    return (
      <input
        type="checkbox"
        aria-label="Select all visible"
        checked={all}
        ref={(el) => {
          if (el) el.indeterminate = !all && selected.length > 0;
        }}
        onChange={selectAll}
      />
    );
  }
  return {
    selected,
    checked,
    choose,
    box,
    selectBox,
    all,
    selectAll,
    clear: () => {
      setChosen([]);
      anchor.current = undefined;
    },
  };
}
export function Panel({
  title,
  close,
  children,
  side = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector('textarea')?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={side ? 'side' : ''}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="sheet">
        <div className="sheetTitle">
          <h3>{title}</h3>
          <button className="icon" title="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export type MenuState = { x: number; y: number; actions: [string, () => void][] };
export function ContextMenu({ menu, close }: { menu: MenuState; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.style.left =
      Math.max(4, Math.min(menu.x, window.innerWidth - el.offsetWidth - 8)) + 'px';
    el.style.top =
      Math.max(4, Math.min(menu.y, window.innerHeight - el.offsetHeight - 8)) + 'px';
    el.querySelector('button')?.focus();
  }, [menu]);
  return (
    <div
      className="menuCover"
      onClick={close}
      onContextMenu={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <div className="popup" ref={ref} role="menu">
        {menu.actions.map(([label, fn]) => (
          <button role="menuitem" key={label} onClick={fn}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
