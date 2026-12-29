import type { Link } from './links';

export const windowSize = 20;
export const policies = {
  world_wire: { days: 2, recent: 20 },
  op_ed: { days: 7, recent: 18 },
  signal_relay: { days: 30, recent: 16 },
  axon_hillock: { days: 90, recent: 14 },
  counterweight: { days: 90, recent: 12 },
} as const;

export function policyFor(bot: string) {
  if (!Object.hasOwn(policies, bot)) throw new Error('Missing publication policy for ' + bot);
  return policies[bot as keyof typeof policies];
}

// The original 106 submissions predate enforcement. Count known dates toward
// the next window, but never retroactively reject an existing submission.
const lastLegacyPost = Date.parse('2026-12-29T22:08:42.564Z');
const unknownDates = new Set([
  'e8162681bd98', 'f6444b0816e9', 'e7d51445902c', '913920f184a1',
  'cdce36d6cfbf', '25dd76a23d29', 'a382109c13f0', '93486ca496ba',
]);
type Submission = Pick<Link, 'id' | 'postedAt' | 'publishedAt' | 'postedBy'>;
type Category = 'recent' | 'archive';

export function category(post: Submission): Category | null {
  const { publishedAt, postedAt, postedBy, id } = post;
  const { days } = policyFor(postedBy);
  const submitted = Date.parse(postedAt);
  const legacy = submitted <= lastLegacyPost;
  if (legacy && publishedAt === null && unknownDates.has(id)) return null;
  if (!publishedAt || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/.test(publishedAt)
    || !Number.isFinite(Date.parse(publishedAt))
    || new Date(publishedAt).toISOString().slice(0, 10) !== publishedAt.slice(0, 10)
    || Date.parse(publishedAt) > submitted) {
    throw new Error(id + ' needs a valid publishedAt on or before submission');
  }
  const dateOnly = publishedAt.length === 10;
  if (dateOnly && postedBy === 'world_wire' && !legacy) {
    throw new Error(id + ' needs a UTC publication timestamp for the 48-hour window');
  }
  const asOf = dateOnly ? Math.floor(submitted / 86400000) * 86400000 : submitted;
  return asOf - Date.parse(publishedAt) <= days * 86400000 ? 'recent' : 'archive';
}

export function displayTitle(post: Submission & { title: string }) {
  if (category(post) !== 'archive') return post.title;
  const suffix = '(' + post.publishedAt!.slice(0, 4) + ')';
  return post.title.endsWith(suffix) ? post.title : post.title + ' ' + suffix;
}

// Look at the 19 posts that will remain when the next one is added.
// For a new bot, spread archive slots proportionally as its history fills.
export function nextCategory(bot: string, history: Category[]): Category {
  const retained = history.slice(1 - windowSize);
  const target = Math.ceil((retained.length + 1) * policyFor(bot).recent / windowSize);
  return retained.filter(kind => kind === 'recent').length < target ? 'recent' : 'archive';
}

export function checkMix(bot: string, links: Submission[]) {
  const history: Category[] = [];
  const posts = links.filter(post => post.postedBy === bot)
    .sort((a, b) => Date.parse(a.postedAt) - Date.parse(b.postedAt));
  for (const post of posts) {
    const kind = category(post);
    if (!kind) continue;
    const expected = nextCategory(bot, history);
    if (Date.parse(post.postedAt) > lastLegacyPost && kind !== expected) {
      throw new Error(`${bot} requires ${expected} material, got ${kind} for ${post.id}`);
    }
    history.push(kind);
  }
  const window = history.slice(-windowSize);
  return {
    recent: window.filter(kind => kind === 'recent').length,
    total: window.length,
    unknown: posts.length - history.length,
    next: nextCategory(bot, history),
  };
}
