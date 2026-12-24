import { suggestions } from '../commands';
import type { Snapshot } from '../contract';

export class History {
  private lines: string[] = [];
  private index = 0;
  private draft = '';
  record(line: string) {
    if (line && line !== this.lines.at(-1)) this.lines.push(line);
    if (this.lines.length > 200) this.lines.shift();
    this.reset();
  }
  reset() {
    this.index = this.lines.length;
  }
  move(step: 1 | -1, current: string) {
    if (this.index === this.lines.length) this.draft = current;
    this.index = Math.max(0, Math.min(this.lines.length, this.index + step));
    return this.lines[this.index] ?? this.draft;
  }
}

export function completions(text: string, cursor: number, data: Snapshot) {
  const prefix = text.slice(0, cursor);
  const start = prefix.lastIndexOf('\n') + 1;
  const rest = text.slice(cursor).replace(/^[^\s,-]*/, '');
  return suggestions(prefix.slice(start), data).map((choice) => {
    const before = prefix.slice(0, start) + choice + (rest ? '' : ' ');
    return {
      text: before + rest,
      cursor: before.length,
      label: choice.split(/[\s,\-]/).at(-1),
    };
  });
}

export function confirmText(lines: string[]) {
  const effects = new Set<string>();
  for (const line of lines) {
    const [cmd, selector] = line.trim().toLowerCase().split(/\s+/);
    if (cmd === 'quit' || cmd === 'exit') effects.add('Quit ends the desktop session.');
    if (
      cmd === 'clear' &&
      (!selector || /^['"]?(?:searches\b|q\d|[0-9a-f]{32}\b)/.test(selector))
    )
      effects.add('Clearing searches discards their results.');
    else if (cmd === 'remove' || cmd === 'clear')
      effects.add('Removing downloads deletes unfinished files.');
  }
  return [...effects].join(' ');
}
