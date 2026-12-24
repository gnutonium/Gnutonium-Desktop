import { Database } from 'bun:sqlite';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

export async function lockProfile(directory: string) {
  await mkdir(directory, { recursive: true });
  const lock = new Database(join(directory, 'profile.lock'));
  try {
    lock.run('BEGIN IMMEDIATE');
    return () => lock.close();
  } catch (error) {
    lock.close();
    if (error instanceof Error && 'code' in error && error.code === 'SQLITE_BUSY')
      throw new Error(
        'Gnutonium is already using this profile. Close the other window first.',
      );
    throw error;
  }
}
