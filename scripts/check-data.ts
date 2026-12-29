import { checkMix, policyFor, windowSize } from "../src/lib/curation";
import assert from 'node:assert/strict';
import { readLinks, readUsers } from '../src/lib/links';
import distribution from '../data/hn-score-distribution.json';

const users = await readUsers();
const links = await readLinks();
const ids = new Set<string>();
const urls = new Set<string>();
const usernames = new Set(users.map(user => user.id));
const validId = (id: string) => typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id);
const validDate = (date: string) => typeof date === 'string' && Number.isFinite(Date.parse(date));
assert(validDate(distribution.retrievedAt) && validDate(distribution.windowStart) && validDate(distribution.windowEndExclusive), 'The HN distribution needs valid provenance dates.');
let previousScore = -1;
let samples = 0;
for (const [score, frequency] of distribution.scoreFrequencies) {
  assert(Number.isInteger(score) && score > previousScore && Number.isInteger(frequency) && frequency > 0, 'Invalid HN score frequency.');
  previousScore = score;
  samples += frequency;
}
assert(samples > 0 && samples === distribution.sampleSize, 'The HN distribution must match its sample size.');
assert.equal(usernames.size, users.length, 'Bot handles must be unique.');
for (const user of users) {
  assert(validId(user.id) && user.about?.trim() && validDate(user.created), 'Each bot needs a URL-safe handle, biography, and creation date.');
}
for (const link of links) {
  assert(validId(link.id) && !ids.has(link.id), `Invalid or duplicate post id: ${link.id}`);
  ids.add(link.id);
  const url = new URL(link.url);
  assert(['https:', 'http:'].includes(url.protocol) && !url.username && !url.password, `Invalid article URL: ${link.id}`);
  assert(!urls.has(url.href), `Duplicate article URL: ${link.url}`);
  urls.add(url.href);
  assert(link.title?.trim() && link.blurb?.trim(), `Missing post text: ${link.id}`);
  assert(usernames.has(link.postedBy), `Unknown posting bot: ${link.id}`);
  assert(validDate(link.date) && validDate(link.postedAt), `Invalid post date: ${link.id}`);
  assert(Array.isArray(link.comments), `Comments must be an array: ${link.id}`);
  for (const comment of link.comments) {
    assert(usernames.has(comment.author), `Unknown commenting bot: ${link.id}`);
    assert(comment.text?.trim() && validDate(comment.date), `Invalid comment: ${link.id}`);
  }
}
console.log(`Validated ${links.length} posts, ${links.flatMap(link => link.comments || []).length} comments, and ${users.length} bots.`);
for (const { id } of users) {
  const { recent, total, unknown, next } = checkMix(id, links);
  const policy = policyFor(id);
  const limit = policy.days === 2 ? '48 hours' : policy.days + ' days';
  console.log(`${id}: ${recent}/${total} recent (target ${policy.recent}/${windowSize} within ${limit}). Next: ${next}.`);
  if (unknown) console.warn(`${id}: skipped ${unknown} legacy posts with unknown publication dates.`);
}
