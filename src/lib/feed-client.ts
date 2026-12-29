import { PAGE_SIZE, rankPosts, type FeedOrder, type FeedPost } from './ranking';
import { sourceName } from "./source";
import { timeAgo } from './time';

export type FeedState = { posts: FeedPost[]; page: number; order: FeedOrder };

export function readFeedState(): FeedState | undefined {
  const data = document.querySelector('[data-feed-state]')?.textContent;
  return data ? JSON.parse(data) : undefined;
}


function rankedForVisit(state: FeedState, votes: ReadonlyMap<string, number>, now: number) {
  const ranked = rankPosts(state.posts, votes, now, state.order);
  if (state.order === 'new') return ranked;

  // Keep the same order through More/Previous, even as votes and ages change.
  const signature = state.posts.map(post => `${post.id}:${post.postedAt}`).sort().join('|');
  let token = crypto.randomUUID();
  let ordered = ranked;
  try {
    const snapshot = JSON.parse(sessionStorage.getItem('feed-hot-ranking') || 'null');
    if (snapshot?.token === new URL(location.href).searchParams.get('rank') && snapshot.signature === signature &&
        Array.isArray(snapshot.ids) && snapshot.ids.length === state.posts.length && new Set(snapshot.ids).size === state.posts.length) {
      const byId = new Map(state.posts.map(post => [post.id, post]));
      if (snapshot.ids.every((id: string) => byId.has(id))) {
        token = snapshot.token;
        ordered = snapshot.ids.map((id: string) => byId.get(id)!);
      }
    }
    sessionStorage.setItem('feed-hot-ranking', JSON.stringify({ token, signature, ids: ordered.map(post => post.id) }));
    document.querySelectorAll<HTMLAnchorElement>('.pagination a').forEach(anchor => {
      const url = new URL(anchor.href);
      url.searchParams.set('rank', token);
      anchor.href = url.pathname + url.search;
    });
  } catch {
    // Ranking still works when browser storage is unavailable.
  }
  return ordered;
}

export function renderFeed(state: FeedState, votes: ReadonlyMap<string, number>, now = Date.now()) {
  const feed = document.querySelector<HTMLOListElement>('.feed');
  if (!feed) return;
  const first = (state.page - 1) * PAGE_SIZE;
  const posts = rankedForVisit(state, votes, now).slice(first, first + PAGE_SIZE);
  const rows = new Map(Array.from(feed.querySelectorAll<HTMLLIElement>('li'), row => [row.dataset.postId, row]));
  const template = feed.firstElementChild;
  if (!template) return;

  // Reuse static cards. Only posts crossing a page boundary need new markup.
  feed.replaceChildren(...posts.map(post => {
    const existing = rows.get(post.id);
    if (existing) return existing;
    const row = template.cloneNode(true) as HTMLLIElement;
    row.dataset.postId = post.id;
    const expand = row.querySelector<HTMLButtonElement>('.expand')!;
    expand.setAttribute('aria-expanded', 'false');
    expand.textContent = 'Show more';
    const button = row.querySelector<HTMLButtonElement>('.upvote')!;
    button.dataset.voteId = post.id;
    button.dataset.voteTitle = post.title;
    button.setAttribute('aria-label', `Upvote: ${post.title}`);
    button.setAttribute('aria-pressed', 'false');
    const score = row.querySelector<HTMLElement>('[data-vote-score]')!;
    score.dataset.voteScore = post.id;
    score.dataset.postedAt = post.postedAt;
    score.dataset.readerCount = String(votes.get(post.id) ?? 0);
    // votes-client refreshes all scores and button states after ranking.
    const author = row.querySelector<HTMLAnchorElement>('.username')!;
    author.href = `/user/${encodeURIComponent(post.postedBy)}`;
    author.dataset.author = post.postedBy;
    row.querySelector('.handle')!.textContent = post.postedBy;
    const time = row.querySelector('time')!;
    time.dateTime = post.postedAt;
    time.textContent = timeAgo(post.postedAt, now);
    time.title = new Date(post.postedAt).toLocaleString();
    const title = row.querySelector<HTMLAnchorElement>('.headline a')!;
    title.href = post.url;
    title.textContent = post.title;
    title.setAttribute("aria-label", post.title);
    const source = row.querySelector<HTMLAnchorElement>('.source')!;
    source.href = post.url;
    source.textContent = sourceName(post.url);
    row.querySelector('.blurb')!.textContent = post.blurb;
    const comments = row.querySelector<HTMLAnchorElement>('.thread')!;
    comments.href = `/item/${encodeURIComponent(post.id)}#comments`;
    comments.querySelector('span')!.textContent = `${post.commentCount} ${post.commentCount === 1 ? 'comment' : 'comments'}`;
    return row;
  }));
}
