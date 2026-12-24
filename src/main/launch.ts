import { resolve } from 'node:path';

export function parseLaunch(args: string[], base: string, defaultFile: string) {
  let file = defaultFile,
    monitor = false;
  const commands: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === 'status' || arg === '--status') monitor = true;
    if (arg === '--config' || arg === '--exec' || /^--(config|exec)=/.test(arg)) {
      const text = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : args[++i];
      if (!text?.trim()) throw Error('Missing value for ' + arg);
      if (arg.startsWith('--config')) file = resolve(base, text);
      else commands.push(text);
    }
  }
  if (monitor && commands.length)
    throw Error('The read-only monitor does not accept commands.');
  return { file, monitor, commands };
}
