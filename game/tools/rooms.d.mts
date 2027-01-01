import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

export const ROUTE: string;
export const ALPHABET: string;
export const SIZE: number;
export const LIMITS: Readonly<Record<'body' | 'text' | 'rooms' | 'mine' | 'life' | 'meet' | 'any' | 'open' | 'join', number>>;
export function rooms(env?: Readonly<Record<string, string | undefined>>): (req: IncomingMessage, res: ServerResponse, next?: () => void) => Promise<void>;
export function roomService(): Plugin;
