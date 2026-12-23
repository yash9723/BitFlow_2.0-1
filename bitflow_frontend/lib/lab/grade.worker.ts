/// <reference lib="webworker" />
/** lib/lab/grade.worker.ts — checks a lesson away from the page's own thread: playing Pong against a design takes a few seconds. */
import type { BoardNetlist } from "../gate-sim";
import { lessonBySlug } from "./lessons";
import { grade } from "./run";

self.onmessage = (e: MessageEvent<{ slug: string; net: BoardNetlist }>) => self.postMessage(grade(lessonBySlug(e.data.slug)!, e.data.net));
