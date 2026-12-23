/**
 * lib/sumo/house.ts — BitFlow's own robots: someone to fight from the first day, in every class and without an account. They
 * hold no places. house.json has their gates, never their Verilog, and is made by a script that isn't in this repository;
 * raise RULES in ring.ts when a robot here changes, because everyone's results against it are kept.
 */
import type { ClassId } from "@/lib/sumo/robot";
import robots from "./house.json";

export interface House { id: string; name: string; kind: ClassId; colour: string; about: string; gates: number; ffs: number; weight: number; net: string }
export const HOUSE = robots as House[];
