import distribution from '../../data/hn-score-distribution.json';

export const PAGE_SIZE = 50;
export type FeedOrder = 'hot' | 'new';
export type RankablePost = { id: string; postedAt: string };
export type FeedPost = RankablePost & {
  title: string;
  blurb: string;
  url: string;
  postedBy: string;
  commentCount: number;
};

export const feedPagePath = (page: number, order: FeedOrder = 'hot') => {
  const root = order === 'new' ? '/new/' : '/';
  return page === 1 ? root : `${root}page/${page}/`;
};

function randomFor(id: string, purpose: string) {
  let value = 2166136261;
  for (const character of `readership-v1:${purpose}:${id}`) {
    value = Math.imul(value ^ character.charCodeAt(0), 16777619);
  }
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

export function simulatedTarget(id: string) {
  let sample = Math.floor(randomFor(id, 'target') * distribution.sampleSize);
  for (const [points, frequency] of distribution.scoreFrequencies) {
    if (sample < frequency) return points;
    sample -= frequency;
  }
  throw new Error('The HN score distribution does not match its sample size.');
}

export function simulatedPoints(post: RankablePost, now = Date.now()) {
  const hours = (now - Date.parse(post.postedAt)) / 3_600_000;
  if (!Number.isFinite(hours) || hours <= 0) return 0;
  const target = simulatedTarget(post.id);
  if (hours >= 48) return target;

  // Only the eventual totals are sampled from HN. This arrival curve is a model.
  const pace = 1 + 5 * randomFor(post.id, 'pace');
  const progress = (1 - Math.exp(-hours / pace)) / (1 - Math.exp(-48 / pace));
  return Math.min(target, Math.floor(target * progress + randomFor(post.id, 'phase')));
}

export function hotScore(post: RankablePost, readerVotes = 0, now = Date.now()) {
  const hours = Math.max(0, (now - Date.parse(post.postedAt)) / 3_600_000);
  return (simulatedPoints(post, now) + Math.max(0, readerVotes) + 1) / (hours + 2) ** 1.8;
}

export function rankPosts<T extends RankablePost>(posts: T[], readerVotes: ReadonlyMap<string, number> = new Map(), now = Date.now(), order: FeedOrder = 'hot'): T[] {
  return posts.map(post => ({
    post,
    score: order === 'hot' ? hotScore(post, readerVotes.get(post.id) || 0, now) : 0,
    time: Date.parse(post.postedAt),
  })).sort((a, b) => b.score - a.score || b.time - a.time || (a.post.id < b.post.id ? -1 : a.post.id > b.post.id ? 1 : 0))
    .map(({ post }) => post);
}
