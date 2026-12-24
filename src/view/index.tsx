import { MonitorWindow } from './Transfers';
import { Electroview } from 'electrobun/view';
import { createRoot } from 'react-dom/client';
import type { Bridge, DesktopRPC } from '../contract';
import { App } from './App';

let refresh: (() => void) | undefined;
const rpc = Electroview.defineRPC<DesktopRPC>({
  maxRequestTime: 60000,
  handlers: { messages: { changed: () => refresh?.() } },
});
new Electroview({ rpc });
const bridge: Bridge = {
  pick: (type) => rpc.request.pick(type, { maxRequestTime: Infinity }),
  cancel: () => {
    void rpc.request.cancel(null);
  },
  snapshot: (params) => rpc.request.snapshot(params),
  act: (params) => rpc.request.act(params, { maxRequestTime: Infinity }),
  subscribe(callback) {
    refresh = callback;
    return () => {
      refresh = undefined;
    };
  },
};
const root = createRoot(document.getElementById('root')!);
rpc.request
  .role(null)
  .then((role) =>
    root.render(
      role === 'monitor' ? (
        <MonitorWindow
          close={() => void rpc.request.closeMonitor(null)}
          read={() => rpc.request.status(null)}
        />
      ) : (
        <App bridge={bridge} />
      ),
    ),
  )
  .catch((error) => root.render(<p role="alert">{String(error)}</p>));
