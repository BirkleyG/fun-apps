// Types for bookArt.js (also imported by the Fun Apps admin page in apps/launcher).
export type ArtShape = "banner" | "square";
export type ArtMode = "light" | "dark";
export function bookArt(name: string, opts?: { shape?: ArtShape; mode?: ArtMode }): string;
export function bookPalette(name: string): string[];
export function bookTheme(name: string): { motif: string; epithet: string };
export function botanicalArt(opts?: { w?: number; h?: number; mode?: ArtMode; seed?: string; palette?: string[]; motif?: string | null }): string;
export function mix(a: string, b: string, t: number): string;
