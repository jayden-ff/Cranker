import type { ModeId } from './modes';

/** Jemand aus der Freundesliste oder dem Clan */
export interface Pal { id: string; name: string; tag: string; on: boolean; /** Minuten seit dem letzten Mal, -1 = noch nie */ ago: number; /** Raum, in dem er online spielt */ room: string; /** '' = im Menü */ mode: ModeId | '' }
export interface Asker { id: string; name: string; tag: string }
export interface SocialState {
  friends: Pal[]; /** wollen mit mir befreundet sein */ asks: Asker[]; /** habe ich gefragt */ sent: Asker[];
  clan: { id: string; tag: string; owner: string; members: Pal[]; /** eingeladen, noch keine Antwort */ asked: string[] } | null; /** Einladungen in Clans */ invites: { id: string; tag: string }[];
}
export type SocialDo = 'add' | 'accept' | 'remove' | 'clan-new' | 'clan-invite' | 'clan-join' | 'clan-decline' | 'clan-leave' | 'clan-kick';
export const cleanTag = (v: unknown) => (typeof v === 'string' ? v.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '') : '');
/** Name mit Kürzel davor. Eckige Klammern kann sich niemand selbst in den Namen schreiben. */
export const tagged = (tag: string | null | undefined, name: string) => (tag ? `[${tag}] ${name}` : name);
export const untagged = (name: string) => name.replace(/^\[[^\]]*\] /, '');
