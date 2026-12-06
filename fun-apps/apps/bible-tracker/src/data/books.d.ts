export type BibleBook = { name: string; chapters: number; testament: "OT" | "NT"; category: string };
export const BIBLE_BOOKS: BibleBook[];
export const BOOK_CATS: Record<string, { label: string }>;
export function catFilter(b: BibleBook, cat: string): boolean;
export const TOTAL_CHAPTERS: number;
export const BOOK_BY_NAME: Record<string, BibleBook & { index: number }>;
export function getBook(ch: string): string;
export function getChapterNum(ch: string): number;
