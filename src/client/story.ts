import type { GameEvent } from '../shared/protocol';
import { fusesLeft, lampsLeft, Tale, type StoryState } from '../shared/story';
import type { Sound } from './audio';
import type { Hud } from './hud';

/** Ansagen der Zombie-Story */
export function storyNews(e: Extract<GameEvent, { e: 'mode' }>, me: number, name: (id: number) => string, s: StoryState | undefined, hud: Hud, sound: Sound) {
  const mine = e.id === me, who = mine ? 'Du hast' : `${name(e.id)} hat`, say = (t: string, d = 3) => hud.note(t, d);
  switch (e.n) {
    case Tale.DOOR: say(`${who} ein Tor geöffnet`, 2.2); sound.gate(); break;
    case Tale.FUSE: { const n = s ? fusesLeft(s) - 1 : 0; say(n > 0 ? `Sicherung gefunden, noch ${n}` : 'Alle Sicherungen gefunden: ab zum Kasten im Hof'); sound.pickup(); break; }
    case Tale.POWER: say('Der Strom ist an! Jetzt gehen auch die Hebel', 3.6); sound.power(); break;
    case Tale.LEVER: say('Richtiger Hebel', 1.6); sound.stage(); break;
    case Tale.WRONG: say('Falscher Hebel! Fangt von vorn an', 2.6); sound.zap(1, 0); sound.horn(false); break;
    case Tale.PUMPS: say('Alle Hebel richtig: Das Pumpenhaus ist offen', 3.6); sound.finish(true); sound.gate(); break;
    case Tale.DYNAMITE: say(`${who} das Dynamit: ab zum Geröll im Stollen`, 3.4); sound.pickup(); break;
    case Tale.LIT: say('Die Lunte brennt. Haltet 25 Sekunden durch!', 3.4); sound.horn(true); break;
    case Tale.OPEN: say('Der Weg zur Grube ist frei', 3.4); sound.boom(1, 0); sound.finish(true); break;
    case Tale.BOSS: say('Der Vorarbeiter kommt!', 3.6); sound.horn(true); sound.growl(1, 0, 3); break;
    case Tale.SHIELD: say('Schild an! Schaltet die drei Stromkästen in der Grube ab', 4.2); sound.power(); break;
    case Tale.SWITCH: say('Stromkasten aus', 1.6); sound.zap(1, 0); sound.stage(); break;
    case Tale.BROKEN: say('Schild weg! Jetzt macht jeder Treffer mehr Schaden', 3.4); sound.finish(true); break;
    case Tale.STUN: say('Er ist gegen die Wand gerannt: drauf!', 2.4); sound.boom(0.7, 0); break;
    case Tale.LAMP: { const n = s ? lampsLeft(s) - 1 : 0; say(n > 0 ? `Eine blaue Lampe brennt. Noch ${n}` : 'Eine blaue Lampe brennt', 3); sound.bell(); break; }
    case Tale.SECRET: say('Alle vier Lampen brennen: Im Stollen geht eine Wand auf!', 4.4); sound.gate(); sound.level(); break;
    case Tale.TREASURE: say('Schatz gefunden: 1500 Punkte und zwei Upgrades für alle', 4); sound.level(); break;
    case Tale.WON: say('Der Vorarbeiter ist erledigt!', 3.6); sound.boom(1, 0); sound.finish(true); break;
  }
}
