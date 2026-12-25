/**
 * lib/bugs/switch.ts — switching on the box that lost NASA's WIRE telescope, for /famous-bugs/wire-telescope. The crystal's times are measured
 * ones: a flight spare at 10 °C, from Richard Katz's note for NASA Goddard (1999). Which way the flip-flops wake up is our model, the same
 * simple one he uses: after a long time off, each is as likely to be 1 as 0.
 */
export const CRYSTAL: [rise: number, start: number][] = [[0, 5], [5, 7], [10, 12], [15, 16], [25, 28], [50, 58], [100, 112], [200, 215]];   // milliseconds
export const RISES = CRYSTAL.map(([rise]) => rise);
export const startOf = (rise: number) => CRYSTAL.find(([r]) => r === rise)![1];
export const KHZ = 200;                                              // the crystal's own speed once it runs

export interface Wake { arm: boolean; vent: boolean; eject: boolean }
export const SAFE: Wake = { arm: false, vent: false, eject: false };
/** After a day off, each flip-flop wakes up at random. Just switched off, it wakes the way it did last time. */
export const wake = (dayOff: boolean, random: () => number = Math.random): Wake => (dayOff ? { arm: random() < 0.5, vent: random() < 0.5, eject: random() < 0.5 } : SAFE);
/** The cover goes when the relay is armed and its own pyro is driven. */
export const lost = (w: Wake) => w.arm && w.eject;
