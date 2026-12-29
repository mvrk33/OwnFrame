// Loads every feature from the flows folder.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { settings } from './config.js';

export const isMedia = (f) => f.type === 'image' || f.type === 'video';
export const flows = new Map();
for (const d of settings.flowFolders) {
  for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.js'))) {
    const flow = (await import(pathToFileURL(path.join(d, f)))).default;
    if (!flow?.id || !(flow.build || flow.engine === 'voice') || flows.has(flow.id)) throw new Error(`Flow file ${f} needs a unique id and a build function`);
    flows.set(flow.id, flow);
  }
}
export const flowList = [...flows.values()].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
