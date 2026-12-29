// Live updates to each person's own browsers.

export const listeners = new Map(); // owner -> Set(res)
export const live = new Map(); // job id -> { progress, stage, step }
export const cancelled = new Set();
export const send = (owner, data) => listeners.get(owner)?.forEach((r) => r.write(`data: ${JSON.stringify(data)}\n\n`));
