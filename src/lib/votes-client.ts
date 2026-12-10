import { VOTES_API } from './vote-api';

type Vote = { id: string; count: number; upvoted: boolean };
const states = new Map<string, Vote>();
const pending = new Set<string>();
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-vote-id]')];
const ids = [...new Set(buttons.map(button => button.dataset.voteId!))];
let voter = '';
let errorTimer: ReturnType<typeof setTimeout>;

function showError(message: string) {
  let notice = document.querySelector<HTMLElement>('.vote-error');
  if (!notice) { notice = document.createElement('div'); notice.className = 'vote-error'; notice.setAttribute('role', 'alert'); document.body.append(notice); }
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(errorTimer);
  errorTimer = setTimeout(() => { notice!.hidden = true; }, 7000);
}
function render(vote: Vote, pending = false) {
  for (const button of buttons.filter(button => button.dataset.voteId === vote.id)) {
    button.disabled = pending;
    button.setAttribute('aria-pressed', String(vote.upvoted));
    button.setAttribute('aria-busy', String(pending));
    button.setAttribute('aria-label', `${vote.upvoted ? 'Remove upvote' : 'Upvote'}: ${button.dataset.voteTitle}`);
    button.title = vote.upvoted ? 'Remove your upvote' : 'Upvote';
  }
  document.querySelectorAll<HTMLElement>('[data-vote-score]').forEach(element => {
    if (element.dataset.voteScore === vote.id) element.textContent = `${vote.count} ${vote.count === 1 ? 'point' : 'points'}`;
  });
}
async function request(path: string, method = 'GET') {
  const response = await fetch(VOTES_API + path, { method, headers: { 'X-Voter-ID': voter }, signal: AbortSignal.timeout(12_000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not save your vote.');
  return result;
}
async function refresh() {
  for (let offset = 0; offset < ids.length; offset += 50) {
    const result = await request('/votes?ids=' + ids.slice(offset, offset + 50).join(','));
    for (const vote of result.votes as Vote[]) { if (!pending.has(vote.id)) { states.set(vote.id, vote); render(vote); } }
  }
}
function browserId() {
  let id = localStorage.getItem('feed-voter-id');
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
    id = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
    localStorage.setItem('feed-voter-id', id);
  }
  return id;
}
for (const button of buttons) {
  button.addEventListener('click', async () => {
    const id = button.dataset.voteId!;
    const previous = states.get(id);
    if (!previous || pending.has(id)) return;
    pending.add(id);
    const desired = !previous.upvoted;
    render({ ...previous, upvoted: desired, count: previous.count + (desired ? 1 : -1) }, true);
    try {
      const vote = await request('/votes/' + encodeURIComponent(id), desired ? 'PUT' : 'DELETE');
      states.set(id, vote); render(vote);
      try { localStorage.setItem('feed-votes-updated', String(Date.now())); } catch {}
    } catch (error) {
      render(previous);
      showError(error instanceof Error ? error.message : 'Could not save your vote.');
    } finally { pending.delete(id); }
  });
}
async function initialize() {
  try { voter = browserId(); await refresh(); }
  catch {
    document.querySelectorAll<HTMLElement>('[data-vote-score]').forEach(element => { element.textContent = 'votes unavailable'; });
    showError('Could not load upvotes. Check your connection and browser storage, then reload.');
  }
}
void initialize();
window.addEventListener('storage', event => { if (event.key === 'feed-votes-updated') refresh().catch(() => {}); });
window.addEventListener('pageshow', event => { if (event.persisted) refresh().catch(() => {}); });
