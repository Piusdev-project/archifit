import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const PUBLISHED =
  'https://raw.githubusercontent.com/Piusdev-project/archifit/main/.claude-plugin/plugin.json';
const DAY = 86_400_000;

export interface Update {
  installed: string;
  latest: string;
}

/** Looks for a newer version at most once a day. Never fails, so a drawing never depends on it. */
export async function findUpdate(
  installed: string,
  stamp = join(homedir(), '.cache/archifit/update-check')
): Promise<Update | undefined> {
  if (process.env.ARCHIFIT_NO_UPDATE_CHECK) return undefined;
  try {
    const checked = statSync(stamp, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (Date.now() - checked < DAY) return undefined;
    // Written before the request, so that an offline machine does not wait on every drawing.
    mkdirSync(dirname(stamp), { recursive: true });
    writeFileSync(stamp, '');
    const response = await fetch(PUBLISHED, { signal: AbortSignal.timeout(1000) });
    const latest: string = (await response.json()).version;
    const newer = latest.localeCompare(installed, 'en', { numeric: true }) > 0;
    return newer ? { installed, latest } : undefined;
  } catch {
    return undefined;
  }
}
