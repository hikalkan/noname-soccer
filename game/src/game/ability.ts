/*
 * What a man can do. It is the same for everybody: in every club, on both sides, at every place in the squad and in the formation, whether a person plays him or the computer.
 * Who he is (identity.ts) is something for the eye and never gets into the simulation. Where he stands is a matter of the formation, and that says nothing about how well he does it.
 * The keeper has a job of his own and legs for that one, the same at both ends. All that is left between two sides is the difficulty, and only a computer that plays against a person has one (`Sim.rival`). It is about how he decides and when, and never gets into any number in here.
 * tools/identity.ts holds this against every man on the pitch, tools/fairclubs.ts against every club.
 */
export interface Ability { /** as fast as he gets, 1 = 8.6 m/s flat out */ readonly speed: number; /** muscle: shoulders, bodies that meet, duels in the air */ readonly power: number }
/** The ten in front of the keeper: what the men of a side had on average when forwards were quicker and defenders stronger, so the match keeps its pace */
export const FIELD: Ability = { speed: 1.015, power: 1.015 };
export const KEEPER: Ability = { speed: 0.94, power: 0.98 };
/** how well anybody does what he does, 0..1: in every match, at every difficulty and in every round of the cup */
export const STANDARD = 0.8;

/** Everybody strikes better with his right foot (`Pl.left` is false for all of them). The strong one is worth a little, in how it strikes and in what he does without thinking. A ball up to SHOT or TRAP metres to the wrong side of him he still takes with it: that is no further than he steps anyway, so he is never late for it. Beyond that the other foot is nearer and does it, only a touch wilder and softer */
export const FOOT = { SHOT: 0.2, TRAP: 0.16, WILD: 1.12, PACE: 0.99 };
/** With the left one? `strong` = his strong foot is the left one, `side` = metres from the middle of him to the ball, + = towards his own left */
export const foot = (strong: boolean, side: number, room: number) => (strong ? side > -room : side > room);
