import { expect, test } from 'bun:test';
import distribution from '../../data/hn-score-distribution.json';
import { PAGE_SIZE, hotScore, rankPosts, simulatedPoints, simulatedTarget } from './ranking';

const postedAt = '2026-12-01T00:00:00Z';
const start = Date.parse(postedAt);
const hour = 3_600_000;

test('stable sampling reproduces the observed long tail, including rare large scores', () => {
  expect(distribution.scoreFrequencies.reduce((sum, [, count]) => sum + count, 0)).toBe(distribution.sampleSize);
  const targets = Array.from({ length: 40_000 }, (_, i) => simulatedTarget(`sample-${i}`));
  const ranges = [[0, 4], [5, 29], [30, 99], [100, 299], [300, Infinity]];
  for (const [low, high] of ranges) {
    const observed = targets.filter(points => points >= low && points <= high).length / targets.length;
    const expected = distribution.scoreFrequencies.reduce((sum, [points, count]) => sum + (points >= low && points <= high ? count : 0), 0) / distribution.sampleSize;
    expect(Math.abs(observed - expected)).toBeLessThan(0.01);
  }
  expect(Math.max(...targets)).toBe(2782);
  expect(['post-a', 'post-b', 'post-c'].map(simulatedTarget)).toEqual([363, 1, 4]);
});

test('points arrive monotonically, start at zero, and reach a fixed target after 48 hours', () => {
  for (let i = 0; i < 100; i++) {
    const post = { id: `arrival-${i}`, postedAt };
    const target = simulatedTarget(post.id);
    expect(simulatedPoints(post, start - hour)).toBe(0);
    expect(simulatedPoints(post, start)).toBe(0);
    let previous = 0;
    for (let step = 1; step <= 192; step++) {
      const points = simulatedPoints(post, start + step * hour / 4);
      expect(Number.isInteger(points)).toBe(true);
      expect(points).toBeGreaterThanOrEqual(previous);
      expect(points).toBeLessThanOrEqual(target);
      previous = points;
    }
    expect(previous).toBe(target);
    expect(simulatedPoints(post, start + 365 * 24 * hour)).toBe(target);
  }
});

test('ranking includes real votes across the entire feed before pagination', () => {
  const posts = Array.from({ length: 130 }, (_, i) => ({ id: `post-${i}`, postedAt }));
  const before = posts.map(post => post.id);
  const votes = new Map([['post-129', 10_000]]);
  const ranked = rankPosts(posts, votes, start + 48 * hour);
  expect(ranked[0].id).toBe('post-129');
  const pages = Array.from({ length: 3 }, (_, i) => ranked.slice(i * PAGE_SIZE, (i + 1) * PAGE_SIZE));
  expect(pages.map(page => page.length)).toEqual([50, 50, 30]);
  expect(new Set(pages.flat().map(post => post.id)).size).toBe(130);
  expect(posts.map(post => post.id)).toEqual(before);
  expect(votes.get('post-129')).toBe(10_000);
});

test('old popular posts lose rank, while new is strictly chronological', () => {
  const post = { id: 'decay', postedAt };
  expect(hotScore(post, 200, start + 7 * 24 * hour)).toBeLessThan(hotScore(post, 200, start + 48 * hour));
  const posts = [post, { id: 'newer', postedAt: '2026-12-02T00:00:00Z' }];
  expect(rankPosts(posts, new Map([['decay', 10_000]]), start + 48 * hour, 'new').map(post => post.id)).toEqual(['newer', 'decay']);
});
