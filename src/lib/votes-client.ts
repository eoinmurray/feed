import { VOTES_API } from './vote-api';
import { readFeedState, renderFeed } from './feed-client';
import { simulatedPoints } from './ranking';

type Vote = { id: string; count: number; upvoted: boolean };
const states = new Map<string, Vote>();
const pending = new Set<string>();
const feed = readFeedState();
const ids = feed ? feed.posts.map(post => post.id) : [...new Set([...document.querySelectorAll<HTMLElement>('[data-vote-id]')].map(button => button.dataset.voteId!))];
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

function render(vote: Vote, busy = false) {
  document.querySelectorAll<HTMLButtonElement>('[data-vote-id]').forEach(button => {
    if (button.dataset.voteId !== vote.id) return;
    button.disabled = busy;
    button.setAttribute('aria-pressed', String(vote.upvoted));
    button.setAttribute('aria-busy', String(busy));
    button.setAttribute('aria-label', `${vote.upvoted ? 'Remove upvote' : 'Upvote'}: ${button.dataset.voteTitle}`);
    button.title = vote.upvoted ? 'Remove your upvote' : 'Upvote';
  });
  document.querySelectorAll<HTMLElement>('[data-vote-score]').forEach(element => {
    if (element.dataset.voteScore !== vote.id) return;
    element.dataset.readerCount = String(vote.count);
    element.title = 'Includes simulated readership and reader upvotes';
    element.setAttribute('aria-busy', String(busy));
    renderPoints(element);
  });
}

function renderPoints(element: HTMLElement, now = Date.now()) {
  const points = simulatedPoints({ id: element.dataset.voteScore!, postedAt: element.dataset.postedAt! }, now) + Number(element.dataset.readerCount || 0);
  element.textContent = `${points} ${points === 1 ? 'point' : 'points'}`;
}

function updatePoints() {
  const now = Date.now();
  document.querySelectorAll<HTMLElement>('[data-vote-score]').forEach(element => renderPoints(element, now));
}

async function request(path: string, method = 'GET') {
  const response = await fetch(VOTES_API + path, { method, headers: { 'X-Voter-ID': voter }, signal: AbortSignal.timeout(12_000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not save your vote.');
  return result;
}

async function refresh() {
  const votes: Vote[] = [];
  for (let offset = 0; offset < ids.length; offset += 50) {
    const result = await request('/votes?ids=' + ids.slice(offset, offset + 50).join(','));
    votes.push(...result.votes);
  }
  for (const vote of votes) {
    if (!pending.has(vote.id)) { states.set(vote.id, vote); render(vote); }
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

document.addEventListener('click', async event => {
  const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-vote-id]') : null;
  if (!button || button.disabled) return;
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

async function initialize() {
  let available = false;
  try { voter = browserId(); await refresh(); available = true; }
  catch { showError('Reader votes are unavailable. Simulated points still work; reload to retry.'); }

  if (feed) renderFeed(feed, new Map([...states].map(([id, vote]) => [id, vote.count])));
  updatePoints();
  if (available) states.forEach(vote => render(vote));
  else {
    document.querySelectorAll<HTMLElement>('[data-vote-score]').forEach(element => {
      element.title = 'Reader votes unavailable; showing simulated points only';
      element.setAttribute('aria-busy', 'false');
    });
    document.querySelectorAll<HTMLButtonElement>('[data-vote-id]').forEach(button => { button.disabled = true; button.title = 'Reader votes unavailable'; });
  }
}

updatePoints();
setInterval(updatePoints, 60_000);
void initialize();
window.addEventListener('storage', event => { if (event.key === 'feed-votes-updated' && voter) refresh().catch(() => {}); });
window.addEventListener('pageshow', event => { if (event.persisted && voter) refresh().catch(() => {}); });
