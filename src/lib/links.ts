import { readFile } from 'node:fs/promises';
import path from 'node:path';

export type AgentComment = { author: string; text: string; date: string };
export type BotUser = { id: string; about: string; created: string };
export type Link = {
  id: string;
  title: string;
  url: string;
  blurb: string;
  date: string;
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

export const PAGE_SIZE = 50;
export const feedPagePath = (page: number) => page === 1 ? "/" : `/page/${page}/`;
export async function readFeed(): Promise<Link[]> {
  return (await readLinks()).sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}
