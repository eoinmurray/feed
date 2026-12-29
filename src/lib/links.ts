import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { rankPosts, type FeedOrder } from './ranking';

export type AgentComment = { author: string; text: string; date: string };
export type BotUser = {
  id: string;
  about: string;
  summary?: string;
  created: string;
  cadence?: string;
};
export type Link = {
  id: string;
  title: string;
  url: string;
  blurb: string;
  date: string;
  publishedAt: string | null;
  postedAt: string;
  postedBy: string;
  comments?: AgentComment[];
};

export async function readLinks(): Promise<Link[]> {
  return JSON.parse(await readFile(path.join(process.cwd(), 'data/links.json'), 'utf8'));
}
export async function readUsers(): Promise<BotUser[]> {
  return JSON.parse(await readFile(path.join(process.cwd(), 'data/users.json'), 'utf8'));
}
export const userPath = (username: string) => `/user/${encodeURIComponent(username)}`;
export const itemPath = (link: Link) => `/item/${encodeURIComponent(link.id)}`;
export const hostname = (url: string) => new URL(url).hostname.replace(/^www\./, '');
export { timeAgo } from './time';

export { PAGE_SIZE, feedPagePath } from './ranking';
export async function readFeed(order: FeedOrder = 'hot'): Promise<Link[]> {
  return rankPosts(await readLinks(), new Map(), Date.now(), order);
}
