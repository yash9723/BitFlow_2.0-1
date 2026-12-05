/**
 * figures/page.mts — write an Academy figure as a standalone page at a fixed pose, for the Anatomy skill's tools
 * (capture.mjs screenshots, lines.mjs line-end check). Dev only:
 *   npx tsx figures/page.mts inverter 1.2      → figures/out/inverter-1.2.html (vin = 1.2 V)
 *   npx tsx figures/page.mts nand 1.8,0        → figures/out/nand-1.8,0.html (A = 1.8 V, B = 0 V)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import * as k from "../components/iso/iso-kit";
import * as inv from "../lib/figures/inverter-rig";
import * as nand from "../lib/figures/nand-rig";
import * as dram from "../lib/figures/dram-rig";
import * as shift from "../lib/figures/shift-rig";
import * as lock from "../lib/figures/lock-rig";
import * as odo from "../lib/figures/odometer-rig";
import * as sluice from "../lib/figures/sluice-rig";
import * as cam from "../lib/figures/cam-rig";
import * as gantry from "../lib/figures/gantry-rig";
import * as shutter from "../lib/figures/shutter-rig";
import { settleInverter, settleNand } from "../lib/figures/cmos";

const [name = "inverter", arg = "0.9", theme = "dark"] = process.argv.slice(2);
mkdirSync("figures/out", { recursive: true });

if (name === "inverter") {
  const vin = Number(arg), s = settleInverter(vin);
  const body = inv.layers({ vin, vout: s.vout, idd: s.idd }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: inv.WIDTH, height: inv.HEIGHT, label: inv.LABEL, body });
  const html = k.pageHtml({
    title: "CMOS inverter", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 5.1", title: "CMOS inverter", hint: "Drag the lever", readout: `in ${vin.toFixed(2)} V · out ${s.vout.toFixed(2)} V · ${(s.idd * 1e3).toFixed(2)} mA`, body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/inverter-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}

if (name === "nand") {
  const [a, b] = arg.split(",").map(Number), s = settleNand(a, b);
  const body = nand.layers({ a, b, vout: s.vout, idd: s.idd }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: nand.WIDTH, height: nand.HEIGHT, label: nand.LABEL, body });
  const html = k.pageHtml({
    title: "CMOS NAND", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 6.2", title: "CMOS NAND", hint: "Click a lever", readout: `A ${a.toFixed(2)} V · B ${b.toFixed(2)} V · out ${s.vout.toFixed(2)} V`, body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/nand-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}

if (name === "dram") {
  // cell,line,open,drive  e.g. 0.9,0.5,0,0
  const [cell, line, open, drive] = arg.split(",").map(Number);
  const body = dram.layers({ cell, line, open, drive, drip: 0.4 }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: dram.WIDTH, height: dram.HEIGHT, label: dram.LABEL, body });
  const html = k.pageHtml({
    title: "DRAM cell", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 18.1", title: "A DRAM cell", hint: "Write, read or refresh", readout: `cell ${cell} · bit line ${line}`, body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/dram-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}

if (name === "shift") {
  // bits,input,turn  e.g. 1011,1,0.5
  const [b, inp, turn] = arg.split(","), bits = [...b].map(Number);
  const body = shift.layers({ bits, input: Number(inp), turn: Number(turn), out: [1, 0, 1] }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: shift.WIDTH, height: shift.HEIGHT, label: shift.LABEL, body });
  const html = k.pageHtml({
    title: "Shift register", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 14.1", title: "A shift register", hint: "Turn the crank", readout: `holds ${b} · in ${inp}`, body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/shift-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}

if (name === "lock") {
  // river,master,slave,swing,lever  e.g. 0.94,0.94,0.06,-1,1
  const [river, master, slave, swing, lever] = arg.split(",").map(Number);
  const body = lock.layers({ river, master, slave, swing, lever }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: lock.WIDTH, height: lock.HEIGHT, label: lock.LABEL, body });
  const html = k.pageHtml({
    title: "Master-slave flip-flop", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 13.1", title: "A master-slave flip-flop", hint: "Rock the beam", readout: `clock ${swing > 0 ? 1 : 0} · D ${lever > 0.5 ? 1 : 0}`, body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/lock-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}

if (name === "odo") {
  // value,turning,t  e.g. 7,1,0.5 (bit 1's wheel half way round on its way from 7 to 8)
  const [v, turning, t] = arg.split(",").map(Number);
  const o = { bits: odo.bitsOf(v), turning, t, passed: [] };
  const body = odo.layers({ odo: o }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: odo.WIDTH, height: odo.HEIGHT, label: odo.LABEL, body });
  const html = k.pageHtml({
    title: "Ripple counter", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 15.1", title: "A ripple counter", hint: "Press the plunger", readout: `reads ${v.toString(2).padStart(4, "0")}`, body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/odo-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}

if (name === "sluice") {
  // vgs,vds,phase  e.g. 1.2,0.9,0.3 (saturated: the water thins to nothing at the sill's edge)
  const [vgs, vds, phase = 0] = arg.split(",").map(Number), r = sluice.idOf(vgs, vds);
  const body = sluice.layers({ vgs, vds, phase }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: sluice.WIDTH, height: sluice.HEIGHT, label: sluice.LABEL, body });
  const html = k.pageHtml({
    title: "MOSFET", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 22.1", title: "A transistor as a flume", hint: "Turn a wheel", readout: `V_GS ${vgs.toFixed(2)} · V_DS ${vds.toFixed(2)} · ${Math.round(r.i * 1e6)} µA · ${r.region}`, body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/sluice-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}

if (name === "cam") {
  // state,input,phi,lift  e.g. 2,1,2.5,1 (from S10 on a 1, half way through its one quarter turn, feeler lifted)
  const [state, input, phi = state, lift = 0] = arg.split(",").map(Number);
  const c = { ...cam.restCam(state, input), phi };
  const body = cam.layers({ cam: c, finger: input, lift, lever: input, press: 0 }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: cam.WIDTH, height: cam.HEIGHT, label: cam.LABEL, body });
  const html = k.pageHtml({
    title: "FSM", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 16.1", title: "A 101 detector", hint: "Press the plunger", readout: `${cam.STATES[state].name} · input ${input} · out ${cam.STATES[state].out}`, body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/cam-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}

if (name === "gantry") {
  // t in seconds into the run, or "end"  e.g. 30
  const st = gantry.stateAt(arg === "end" ? gantry.DURATION : Number(arg));
  const body = gantry.layers(st).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: gantry.WIDTH, height: gantry.HEIGHT, label: gantry.LABEL, body });
  const html = k.pageHtml({
    title: "RTL to GDS", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 25.1", title: "A layout, plotted", hint: "Pick a stage", readout: gantry.readoutOf(st), body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/gantry-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file, "duration", gantry.DURATION.toFixed(1), gantry.STAGES.map((s) => `${s} ${gantry.stageStart(s).toFixed(1)}`).join(" "));
}

if (name === "shutter") {
  // edge,tau in ns  e.g. -3,2 (D changed 3 ns before the edge, the cursor 2 ns after it)
  const [edge, tau] = arg.split(",").map(Number);
  const pose = { edge, tau, d: shutter.dAt(edge, tau), shut: tau >= 0 ? 1 : 0, q: shutter.qTarget(edge, tau), shake: 0 };
  const body = shutter.layers(pose).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
  const svg = k.figureSvg({ width: shutter.WIDTH, height: shutter.HEIGHT, label: shutter.LABEL, body });
  const html = k.pageHtml({
    title: "Setup and hold", theme: theme as "dark" | "light", width: 720,
    body: k.plateHtml({ fig: "Fig 17.1", title: "A photo finish", hint: "Move D", readout: shutter.readoutOf(edge), body: `<div class="iso-stage">${svg}</div>` }),
  });
  const file = `figures/out/shutter-${arg}${theme === "light" ? "-light" : ""}.html`;
  writeFileSync(file, html);
  console.log("wrote", file);
}
