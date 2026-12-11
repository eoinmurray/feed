import { PAGE_SIZE, rankPosts, simulatedPoints, type FeedOrder, type FeedPost } from './ranking';
import { timeAgo } from './time';

export type FeedState = { posts: FeedPost[]; page: number; order: FeedOrder };

export function readFeedState(): FeedState | undefined {
  const data = document.querySelector('[data-feed-state]')?.textContent;
  return data ? JSON.parse(data) : undefined;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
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
  const fragment = document.createDocumentFragment();
  for (const [index, post] of posts.entries()) {
    const row = element('li');
    row.dataset.postId = post.id;
    const rank = element('span', `${first + index + 1}.`, 'rank');
    rank.setAttribute('aria-hidden', 'true');
    const button = element('button', '', 'upvote');
    button.dataset.voteId = post.id;
    button.dataset.voteTitle = post.title;
    button.setAttribute('aria-label', `Upvote: ${post.title}`);
    button.setAttribute('aria-pressed', 'false');
    button.title = 'Loading votes…';
    button.disabled = true;
    const triangle = element('span', '', 'vote-triangle');
    triangle.setAttribute('aria-hidden', 'true');
    button.append(triangle);
    const entry = element('div', '', 'entry');
    const headline = element('div', '', 'headline');
    const title = element('a', post.title);
    title.href = post.url;
    title.target = '_blank';
    title.rel = 'noopener noreferrer';
    headline.append(title, element('span', `(${new URL(post.url).hostname.replace(/^www\./, '')})`, 'source'));
    const meta = element('div', '', 'entry-meta');
    const points = simulatedPoints(post, now) + (votes.get(post.id) || 0);
    const score = element('span', `${points} ${points === 1 ? 'point' : 'points'}`);
    score.dataset.voteScore = post.id;
    score.dataset.postedAt = post.postedAt;
    if (votes.has(post.id)) score.dataset.readerCount = String(votes.get(post.id));
    score.title = 'Includes simulated readership and reader upvotes';
    const author = element('a', post.postedBy, 'username');
    author.href = `/user/${encodeURIComponent(post.postedBy)}`;
    const time = element('time', timeAgo(post.postedAt, now));
    time.dateTime = post.postedAt;
    time.dataset.relative = '';
    time.title = new Date(post.postedAt).toLocaleString();
    const comments = element('a', `${post.commentCount} ${post.commentCount === 1 ? 'comment' : 'comments'}`);
    comments.href = `/item/${encodeURIComponent(post.id)}#comments`;
    meta.append(score, ' by ', author, ' ', time, ' | ', comments);
    entry.append(headline, meta);
    row.append(rank, button, entry);
    fragment.append(row);
  }
  feed.replaceChildren(fragment);
}
