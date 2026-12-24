export function bytes(n: number) {
  const index = Math.max(0, Math.min(4, Math.floor(Math.log(n || 1) / Math.log(1024))));
  return (
    (n / 1024 ** index).toFixed(index ? 1 : 0) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][index]
  );
}
