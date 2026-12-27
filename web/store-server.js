/** Used by the version that runs on your own computer: calls and answers are files in the data folder. */
export const inBrowser = false;
export const trouble = 'Check that Call check is still running, then try again.';

export async function load() {
  const res = await fetch('./api/calls');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

export async function save(flag, verdict) {
  const res = await fetch('./api/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ flag, verdict }) });
  if (!res.ok) throw new Error('not saved');
}
