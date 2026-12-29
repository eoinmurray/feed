import { expect, test } from 'bun:test';
import { category, checkMix, displayTitle, nextCategory, policies } from './curation';

const post = {
  id: 'test', title: 'Paper', postedBy: 'axon_hillock',
  postedAt: '2027-04-01T12:00:00Z', publishedAt: '2027-01-01',
};

test('source age is fixed at submission, including the boundary', () => {
  expect(displayTitle(post)).toBe('Paper');
  const older = { ...post, publishedAt: '2026-12-31' };
  expect(displayTitle(older)).toBe('Paper (2026)');
  expect(displayTitle({ ...older, title: 'Paper (2026)' })).toBe('Paper (2026)');
  const news = { ...post, postedBy: 'world_wire' };
  expect(category({ ...news, publishedAt: '2027-03-30T12:00:00Z' })).toBe('recent');
  expect(category({ ...news, publishedAt: '2027-03-30T11:59:59Z' })).toBe('archive');
  expect(() => category(news)).toThrow();
});

test('missing, impossible and future publication dates fail validation', () => {
  for (const publishedAt of [null, '', '2027-02-29', '2027-05-01', '2027-04-01T12:01:00Z']) {
    expect(() => category({ ...post, publishedAt })).toThrow();
  }
});

test('all rolling windows hit the configured mix, including the outgoing slot', () => {
  for (const [bot, policy] of Object.entries(policies)) {
    const history: ('recent' | 'archive')[] = [];
    for (let i = 0; i < 65; i++) {
      history.push(nextCategory(bot, history));
      if (history.length >= 20) {
        expect(history.slice(-20).filter(kind => kind === 'recent')).toHaveLength(policy.recent);
      }
    }
  }
});

test('reject a wrong submission even when later posts could mask it', () => {
  const older = { ...post, publishedAt: '2020-01-01' };
  expect(() => checkMix(post.postedBy, [older, post, post, post])).toThrow('requires recent');
  expect(() => checkMix(post.postedBy, [post, post, post, post])).toThrow('requires archive');
  expect(checkMix(post.postedBy, [post, post, post, older]).recent).toBe(3);
});
