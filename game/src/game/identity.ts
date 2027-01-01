/*
 * Who they are, for the eye. A man goes by his club and his place in the squad (`Pl.idx`: shirt, name and face go by it too), never by the seed, the side he plays on or where today's formation puts him:
 * he looks the same in every match. How tall and broad he is and how he carries himself on the run is all there is to it. Nobody is quicker, stronger or cleverer for it: what a man can do is written down
 * once for all of them in ability.ts, and the simulation never loads this file. tools/identity.ts holds both against the table.
 */
/** How he carries himself on the run, degrees on top of what everybody does. Trunk and arms only: his boots know nothing about it (`Rig.carriage`) */
export interface Carriage {
  /** bent forwards, below 0 = upright with his chest out */ lean: number; /** share of the swing of his arms */ arms: number; /** elbows further bent */ elbow: number; /** and further away from his ribs */ wide: number;
  /** shoulders pulled up */ up: number; /** and rounded forwards, below 0 = pulled back */ round: number;
}
/** the ten ways there are to carry oneself, and the keeper's. Only the name of a look, not of a gift */
export type Character = 'keeper' | 'stopper' | 'sweeper' | 'back' | 'winger' | 'star' | 'playmaker' | 'engine' | 'runner' | 'target';
/** height and bulk are shares of the body as it is drawn. Bodies meet, reach and block the same way whatever they look like */
export interface Person { readonly as: Character; readonly height: number; readonly bulk: number; readonly carriage: Carriage }
/** eleven men by `Pl.idx` */
export type Squad = readonly Person[];

const CARRIAGE: Record<Character, Carriage> = {
  keeper: { lean: 0, arms: 1, elbow: 0, wide: 0, up: 0, round: 0 },
  stopper: { lean: -3, arms: 0.88, elbow: -5, wide: 9, up: 3, round: -3 }, sweeper: { lean: -4, arms: 0.92, elbow: -6, wide: 3, up: 0, round: -2 }, back: { lean: 3, arms: 1.12, elbow: 7, wide: 0, up: 0, round: 2 },
  winger: { lean: 1, arms: 1.05, elbow: 17, wide: 0, up: 3, round: 3 }, star: { lean: -3, arms: 0.95, elbow: -4, wide: 11, up: -2, round: 0 }, playmaker: { lean: -6, arms: 0.78, elbow: -13, wide: 4, up: -2, round: -3 }, engine: { lean: 6, arms: 1.12, elbow: 9, wide: 6, up: 4, round: 5 },
  runner: { lean: 5, arms: 1.24, elbow: 3, wide: 0, up: 0, round: 0 }, target: { lean: -4, arms: 0.95, elbow: -3, wide: 12, up: 4, round: -4 },
};

const man = (as: Character, height: number, bulk: number): Person => ({ as, height, bulk, carriage: CARRIAGE[as] });
/** The number the face of shirt `i` is thrown with: his club's cast `k` and the length of its name turn it, unless the club has written down another one for him (`Team.faces`). The picture asks here, and so do the tools that measure it */
export const faceDice = (t: { name: string; cast?: number; faces?: Readonly<Record<number, number>> }, i: number, k = t.cast ?? 0): number => t.faces?.[i] ?? i + k * 11 + t.name.length * 31;
/** the squads, same order as TEAMS and the same men as `Team.players` (kept apart so the headless tools can use them) */
export const SQUADS: readonly Squad[] = [
  [ // ŞİMŞEK
    /* KAYA */ man('keeper', 1.04, 1.02), /* ÇINAR */ man('back', 0.99, 1), /* DEMİR */ man('stopper', 1.045, 1.04), /* POYRAZ */ man('sweeper', 1.02, 1), /* TUNA */ man('back', 0.985, 1.01),
    /* YAMAN */ man('winger', 0.97, 0.985), /* ATEŞ */ man('engine', 1.005, 1.03), /* BORA */ man('playmaker', 1, 0.99), /* ALAZ */ man('star', 0.98, 0.985), /* DORUK */ man('target', 1.05, 1.035), /* RÜZGAR */ man('runner', 1.01, 0.995),
  ],
  [ // TORMENTA
    /* ONDA */ man('keeper', 1.05, 1), /* FAÍSCA */ man('back', 0.975, 0.99), /* MARÉ */ man('sweeper', 1.01, 1.01), /* TROVÃO */ man('stopper', 1.05, 1.035), /* BRISA */ man('back', 0.98, 0.985),
    /* JUNCO */ man('star', 0.985, 0.98), /* CORISCO */ man('engine', 1, 1.025), /* PIXEL */ man('playmaker', 0.985, 0.985), /* VENTO */ man('winger', 0.965, 0.98), /* FUMAÇA */ man('target', 1.045, 1.04), /* RAIO */ man('runner', 1.005, 0.99),
  ],
  [ // RONIN
    /* TETSU */ man('keeper', 1.05, 1.03), /* KUMO */ man('back', 0.975, 0.995), /* ARASHI */ man('stopper', 1.03, 1.03), /* HAYATE */ man('sweeper', 1.005, 0.995), /* IWA */ man('back', 0.99, 1.02),
    /* SORA */ man('winger', 0.965, 0.98), /* KAGE */ man('engine', 0.995, 1.015), /* RAIKO */ man('playmaker', 0.985, 0.985), /* TAKA */ man('star', 0.975, 0.985), /* SHUN */ man('runner', 0.995, 0.985), /* ENJI */ man('target', 1.035, 1.035),
  ],
  [ // FALKEN
    /* STAHL */ man('keeper', 1.05, 1.04), /* BLITZ */ man('back', 1, 1), /* HAMMER */ man('stopper', 1.05, 1.04), /* NEBEL */ man('sweeper', 1.03, 1.005), /* FROST */ man('back', 0.995, 1.005),
    /* KRALLE */ man('star', 0.985, 0.99), /* TURM */ man('engine', 1.025, 1.035), /* PFEIL */ man('playmaker', 1.005, 0.99), /* STURM */ man('winger', 0.975, 0.99), /* WOLKE */ man('target', 1.05, 1.03), /* FUNKE */ man('runner', 1.01, 1),
  ],
  [ // SIMBA CITY
    /* JIWE */ man('keeper', 1.05, 1.03), /* MWAMBA */ man('back', 0.995, 1.015), /* RADI */ man('sweeper', 1.025, 1.01), /* DHORUBA */ man('stopper', 1.05, 1.04), /* NGURUMO */ man('back', 0.99, 1.01),
    /* MOTO */ man('winger', 0.975, 0.985), /* UPEPO */ man('playmaker', 1.01, 0.985), /* KASI */ man('engine', 1.015, 1.03), /* CHUI */ man('star', 0.985, 0.98), /* NYOTA */ man('runner', 1.015, 1), /* TAI */ man('target', 1.05, 1.04),
  ],
  [ // MOLEN
    /* SLUIS */ man('keeper', 1.05, 1.02), /* ANKER */ man('back', 0.985, 1.005), /* MAST */ man('stopper', 1.05, 1.035), /* POLDER */ man('sweeper', 1.025, 1.005), /* KADE */ man('back', 0.99, 0.995),
    /* ZEIL */ man('winger', 0.975, 0.98), /* WIEK */ man('engine', 1.01, 1.02), /* KOMPAS */ man('playmaker', 1, 0.985), /* TULP */ man('star', 0.98, 0.985), /* BOEI */ man('target', 1.05, 1.04), /* VLIEGER */ man('runner', 1.015, 0.99),
  ],
  [ // MILLBEE
    /* COBBLE */ man('keeper', 1.04, 1.04), /* BOBBIN */ man('back', 0.98, 1.01), /* GIRDER */ man('stopper', 1.045, 1.04), /* SLATE */ man('sweeper', 1.015, 1.01), /* THISTLE */ man('back', 0.995, 1),
    /* DRIZZLE */ man('star', 0.985, 0.98), /* PISTON */ man('engine', 1.005, 1.035), /* LOOM */ man('playmaker', 0.99, 0.985), /* HUMBLE */ man('winger', 0.97, 0.99), /* AMBER */ man('runner', 1.005, 0.985), /* COMET */ man('target', 1.045, 1.035),
  ],
  [ // ARNO
    /* PONTE */ man('keeper', 1.045, 1.01), /* LAURO */ man('back', 0.98, 0.99), /* MARMO */ man('sweeper', 1.01, 1.005), /* TORRE */ man('stopper', 1.05, 1.03), /* SALVIA */ man('back', 0.985, 1),
    /* GRILLO */ man('winger', 0.965, 0.98), /* BRONZO */ man('engine', 1, 1.03), /* LUME */ man('playmaker', 1.005, 0.985), /* RONDINE */ man('star', 0.975, 0.985), /* PINETO */ man('target', 1.04, 1.035), /* FAVILLA */ man('runner', 1.01, 0.995),
  ],
];
