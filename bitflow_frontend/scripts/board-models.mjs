#!/usr/bin/env node
/**
 * scripts/board-models.mjs — build the Board Lab's real-board 3D models (public/models/) from
 * the boards' own open KiCad files, and the microcontroller models from Sketchfab downloads.
 * Dev-time only, on Linux/WSL with git, curl, unzip, kicad-cli (KiCad 9) and npx:
 *
 *   node scripts/board-models.mjs <work dir> [--only=id,id] [sketchfab zip dir]
 *
 * For each board: clone it (only its board file, 3D parts and licence), point its 3D model paths at a local folder, fetch the KiCad
 * library parts it uses (STEP, from gitlab.com/kicad/libraries/kicad-packages3D), export a GLB
 * with kicad-cli, compress it with gltf-transform, and write <board>.json: the board's outline
 * and where its LEDs and buttons are (from the footprints), so the lab lights the real ones.
 * Sketchfab zips (glTF downloads) are unpacked and compressed the same way.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../public/models");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const [work, sketchfab] = process.argv.slice(2).filter((a) => !a.startsWith("--")).map((p) => resolve(p));
if (!work) { console.error("usage: node scripts/board-models.mjs <work dir> [--only=id,id] [sketchfab zip dir]"); process.exit(1); }
const LIB3D = join(work, "3d");
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).toString();
const GLTF = ["-y", "@gltf-transform/cli@4.1.1"];

/** The USB-C socket most of these boards have, as the KiCad library's nearest. */
const HRO_USB_C = [/^USB_C_Receptacle_HRO/, "Connector_USB.3dshapes/USB_C_Receptacle_GCT_USB4105-xx-A_16P_TopMnt_Horizontal"];

/** Boards: repo, board file, licence file, and which footprint is which lab part (led[i], btn[i]). */
const BOARDS = [
  {
    id: "ulx3s", repo: "https://github.com/emard/ulx3s", pcb: "ulx3s.kicad_pcb", licence: "LICENSE.md",
    credit: "ULX3S by EMARD and Radiona (radiona.org/ulx3s), MIT-style licence; the EMARD, RADIONA and FER logos are kept as on the board.",
    leds: ["D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7"], buttons: ["B1", "B2", "B3", "B4", "B5", "B6"],
    // The design's own parts are VRML only (kicad-cli reads STEP): use the KiCad library's equivalents.
    substitute: [
      [/\$\{KIPRJMOD\}\/footprints\/pushbutton\/PTS645\.3dshapes\/PTS645\.wrl/g, "lib:Button_Switch_SMD.3dshapes/SW_SPST_PTS645Sx43SMTR92"],
      [/\.\/footprints\/sdram\/TSOP54\.3dshapes\/TSOP54\.wrl/g, "lib:Package_SO.3dshapes/TSOP-II-54_22.2x10.16mm_P0.8mm"],
      [/\.\/footprints\/micro-sd\/micro-sd-schd3a0100\.3dshapes\/SCHD3A0100\.wrl/g, "lib:Connector_Card.3dshapes/microSD_HC_Hirose_DM3AT-SF-PEJM5"],
      [/\.\/footprints\/esp32\/ESP32\.3dshapes\/ESP32-WROVER\.wrl/g, "lib:RF_Module.3dshapes/ESP32-WROOM-32"],
      [/\.\/footprints\/dipswitch\/dipswitch_smd\.3dshapes\/dipswitch_smd\.wrl/g, "lib:Button_Switch_SMD.3dshapes/SW_DIP_SPSTx04_Slide_6.7x11.72mm_W8.61mm_P2.54mm_LowProfile"],
      [/\$\{KIPRJMOD\}\/footprints\/hdmi-d\/hdmi-d\.3dshapes\/10029449-111RLF\.wrl/g, "lib:Connector_Video.3dshapes/HDMI_Micro-D_Molex_46765-0xxx"],
      [/\$\{KIPRJMOD\}\/footprints\/battery\/keystone3000tr\.3dshapes\/keystone3000tr\.wrl/g, "lib:Battery.3dshapes/BatteryHolder_Keystone_3000_1x12mm"],
    ],
    // One 4-way DIP switch, turned 90°: its switches are 2.54 mm apart along the board's x.
    switches: [{ ref: "SW1", count: 4, dx: 2.54 }],
  },
  {
    id: "orangecrab", repo: "https://github.com/orangecrab-fpga/orangecrab-hardware", pcb: "hardware/orangecrab_r0.2.1/OrangeCrab.kicad_pcb",
    licence: "LICENCE-CERN-OHL", submodules: ["lib/gkl"], fixPaths: [["/home/greg/projects/OrangeCrab", "${REPO}"]],
    substitute: [[/\$\{KIPRJMOD\}\/3d\/csBGA285\.step/g, "repo:lib/gkl/packages3d/gkl_housings_bga.3dshapes/csBGA285.step"]],
    credit: "OrangeCrab r0.2.1 by Greg Davill (github.com/orangecrab-fpga), hardware licensed under CERN OHL v1.2.",
    rgb: "D1", buttons: ["SW1"],
  },
  {
    id: "icezum", repo: "https://github.com/FPGAwars/icezum", pcb: "src-kicad/icezum.kicad_pcb", licence: "LICENSE",
    credit: "Icezum Alhambra by Eladio Delgado and Juan González (Obijuan), FPGAwars (github.com/FPGAwars/icezum), GPL-3.0.",
    leds: ["LD0", "LD1", "LD2", "LD3", "LD4", "LD5", "LD6", "LD7"], buttons: ["SW1", "SW2"],
  },
  {
    id: "tinyfpga-bx", repo: "https://github.com/tinyfpga/TinyFPGA-BX", pcb: "board/TinyFPGA-BX.kicad_pcb", licence: "LICENSE",
    credit: "TinyFPGA BX by Luke Valenty (github.com/tinyfpga/TinyFPGA-BX), CERN OHL v1.2.",
    leds: ["D2"], buttons: [],   // D1 is the power LED; SW1 resets into the bootloader
  },
  {
    id: "fomu", repo: "https://github.com/im-tomu/fomu-hardware", pcb: "archive/pvt/pcb/tomu-fpga.kicad_pcb", licence: "LICENSE",
    credit: "Fomu (PVT) by the Tomu project (github.com/im-tomu/fomu-hardware), CC BY-SA 4.0.",
    rgb: "U10", buttons: [],
  },
  // Lights and buttons below are in the order of the maker's own pin file, checked against the copper of the design.
  {
    id: "upduino", repo: "https://github.com/tinyvision-ai-inc/UPduino-v3.0", pcb: "Board/v3.01/UPduino_v3.01.kicad_pcb", licence: "LICENSE",
    credit: "UPduino v3.01 by tinyVision.ai (github.com/tinyvision-ai-inc/UPduino-v3.0), MIT.",
    rgb: "D3", buttons: [], bare: [[/^USB_Micro_AB_Female/, "Connector_USB.3dshapes/USB_Micro-B_Molex_47346-0001"], [/^PinHeader/, null]],   // its pins come loose in the bag
  },
  {
    id: "pico-ice", repo: "https://github.com/tinyvision-ai-inc/pico-ice", pcb: "Board/Rev3/pico-ice.kicad_pcb", licence: "LICENSE",
    credit: "pico-ice Rev 3 by tinyVision.ai (github.com/tinyvision-ai-inc/pico-ice), MIT.",
    substitute: [[/E:\/KICAD_LIB\/3D STEP\/PTS820J25KSMTRLFS\.stp/g, "lib:Button_Switch_SMD.3dshapes/SW_SPST_PTS810"]],
    rgb: "D2", buttons: ["SW2"], bare: [[/^PinHeader/, null]],   // SW1 is the RP2040's
  },
  {
    id: "icepi-zero", repo: "https://github.com/cheyao/icepi-zero", pcb: "hardware/v1.2/icepi-zero.kicad_pcb", licence: "LICENSE",
    credit: "Icepi Zero v1.2 by Chengyin Yao (github.com/cheyao/icepi-zero), Solderpad Hardware License v2.1.",
    leds: ["D1", "D4", "D2", "D3", "D5"], buttons: [], bare: [[/^PinHeader/, null]],   // its two buttons are underneath
  },
  {
    id: "ice40hx8k-evb", repo: "https://github.com/OLIMEX/iCE40HX8K-EVB", pcb: "HARDWARE/REV-B1/iCE40HX8K-EVB_Rev_B1.kicad_pcb", licence: "LICENSE",
    credit: "iCE40HX8K-EVB Rev B1 by Olimex (github.com/OLIMEX/iCE40HX8K-EVB), Apache-2.0.",
    leds: ["LED1", "LED2"], buttons: ["BUT1", "BUT2"],
    bare: [
      [/^C_0402/, "Capacitor_SMD.3dshapes/C_0402_1005Metric"], [/^C_0603/, "Capacitor_SMD.3dshapes/C_0603_1608Metric"], [/^C_0805/, "Capacitor_SMD.3dshapes/C_0805_2012Metric"],
      [/^R_0402/, "Resistor_SMD.3dshapes/R_0402_1005Metric"], [/^R_0603/, "Resistor_SMD.3dshapes/R_0603_1608Metric"], [/^LED_0603/, "LED_SMD.3dshapes/LED_0603_1608Metric"],
      [/^SOD-123/, "Diode_SMD.3dshapes/D_SOD-123"], [/^DO214AA/, "Diode_SMD.3dshapes/D_SMB"], [/^SOT-?23-5/, "Package_TO_SOT_SMD.3dshapes/SOT-23-5"], [/^CD32/, "Inductor_SMD.3dshapes/L_Vishay_IHLP-1212"],
      [/^256-Ball/, "Package_BGA.3dshapes/BGA-256_14.0x14.0mm_Layout16x16_P0.8mm_Ball0.45mm_Pad0.32mm_NSMD"], [/^SO-8_208mil/, "Package_SO.3dshapes/SOIC-8_5.3x5.3mm_P1.27mm"],
      [/^TSOP-44/, "Package_SO.3dshapes/TSOP-II-44_10.16x18.41mm_P0.8mm", 90], [/^Oscillator_7/, "Oscillator.3dshapes/Oscillator_SMD_Abracon_ASV-4Pin_7.0x5.1mm"],
      [/^GPH127SMT/, "Connector_PinHeader_1.27mm.3dshapes/PinHeader_2x20_P1.27mm_Vertical_SMD", 90],
      [/^HN1x/, null],
      [/^UEXT_ML10/, "Connector_IDC.3dshapes/IDC-Header_2x05_P2.54mm_Vertical", "pin1"], [/^BH34R/, "Connector_IDC.3dshapes/IDC-Header_2x17_P2.54mm_Horizontal", "pin1"],
    ],
  },
  {
    id: "cynthion", repo: "https://github.com/greatscottgadgets/cynthion-hardware", pcb: "cynthion.kicad_pcb", licence: "LICENSE",
    credit: "Cynthion by Great Scott Gadgets (github.com/greatscottgadgets/cynthion-hardware), CERN-OHL-P-2.0.",
    leds: ["D7", "D6", "D5", "D4", "D3", "D2"], buttons: ["SW3"], needs: ["libraries/cynthion.3dshapes"], fixPaths: [["$(KIPRJMOD)", "${REPO}"]], 
    bare: [[/^SWD_CONNECTOR|^USB_A_Kycon|^SW_Tactile|^Amphenol/, null], HRO_USB_C],   // the shapes in its files are the part makers' own: drawn in the lab instead
  },
  {
    id: "glasgow", repo: "https://github.com/GlasgowEmbedded/glasgow", pcb: "hardware/boards/glasgow/revC3/glasgow.kicad_pcb", licence: "LICENSE-0BSD.txt",
    credit: "Glasgow Interface Explorer revC3 by the Glasgow contributors (github.com/GlasgowEmbedded/glasgow), 0BSD.",
    leds: ["D6", "D7", "D8", "D9", "D10"], buttons: [], needs: ["hardware/packages3D"], // The file says NULL where the board's maker goes; revC3 was made by 1BitSquared.
    drop: /^null_logo/i, bare: [HRO_USB_C, [/^SOT-143/, "Package_TO_SOT_SMD.3dshapes/SOT-143"]], fixPaths: [['(gr_text "NULL" (at 73.6 86.8)', '(gr_text "1BitSquared" (at 73.6 86.8)'], ["$(KIPRJMOD)/../../packages3D", "${REPO}/hardware/packages3D"], ['"../../packages3D', '"${REPO}/hardware/packages3D']],
  },
  {
    id: "butterstick", repo: "https://github.com/butterstick-fpga/butterstick-hardware", pcb: "hardware/ButterStick_r1.0/ButterStick.kicad_pcb", licence: "LICENSE",
    credit: "ButterStick r1.0 by Greg Davill (github.com/butterstick-fpga), hardware licensed under CERN OHL v1.2.",
    leds: ["D1", "D2", "D3", "D4", "D5", "D6", "D7"], buttons: ["SW1", "SW2"], sharedParts: [["/home/greg/Projects/ButterStick/lib/gkl", "orangecrab/lib/gkl"]],
    bare: [[/^SYZYGY|^MAGJACK/, null], HRO_USB_C],
  },
  {
    id: "supercon-badge", repo: "https://github.com/Spritetm/hadbadge2019_pcb", pcb: "hadbadge2019.kicad_pcb", licence: "LICENSE",
    credit: "2019 Hackaday Superconference badge by Jeroen Domburg (github.com/Spritetm/hadbadge2019_pcb), CC BY-SA 3.0; this 3D model of it is under CC BY-SA 3.0 too.",
    leds: ["D11", "D12", "D13", "D14", "D15", "D5", "D6", "D7", "D8", "D9", "D10"], buttons: ["SW5", "SW6"],
    bare: [[/^Lattice_caBGA/, "Package_BGA.3dshapes/BGA-256_17.0x17.0mm_Layout16x16_P1.0mm_Ball0.5mm_Pad0.4mm_NSMD"], [/^USB_Micro-B/, "Connector_USB.3dshapes/USB_Micro-B_Molex_47346-0001"], [/^SW_Push|^PinSocket_2x06|^PinSocket_1x02/, null]],
  },
  {
    id: "tinytapeout", repo: "https://github.com/TinyTapeout/tt-demo-pcb", commit: "d830790", pcb: "tinytapeout-demo.kicad_pcb", licence: "LICENSE",
    credit: "Tiny Tapeout demo board v3.2 by Psychogenic Technologies and Tiny Tapeout (github.com/TinyTapeout/tt-demo-pcb), Apache-2.0.",
    fixPaths: [[":KICAD9_3DMODEL_DIR:", "${KICAD9_3DMODEL_DIR}/"]], leds: ["U2"], buttons: [],   // its lights are the parts of its digit
    switches: [{ ref: "SW1", count: 8, dy: 2.54 }], bare: [[/^WL_S7DS|^PinHeader|^PinSocket_2x05|^TT_HRS_CARRIER/, null], [/^L_2016/, "Inductor_SMD.3dshapes/L_0805_2012Metric"]],
  },
];

/**
 * Old or project-local part models (VRML, or KiCad 4 library names) → today's KiCad library STEP
 * model of the same package, by file name. kicad-cli's GLB export only reads STEP.
 */
const EQUIVALENTS = {
  // The same body with another pad underneath, or its name in today's library.
  "QFN-48-1EP_7x7mm_P0.5mm_EP5.6x5.6mm": "Package_DFN_QFN.3dshapes/QFN-48-1EP_7x7mm_P0.5mm_EP5.15x5.15mm", "QFN-48-1EP_7x7mm_P0.5mm_EP5.45x5.45mm": "Package_DFN_QFN.3dshapes/QFN-48-1EP_7x7mm_P0.5mm_EP5.15x5.15mm",
  "VQFN-24-1EP_4x4mm_P0.5mm_EP2.45x2.45mm": "Package_DFN_QFN.3dshapes/QFN-24-1EP_4x4mm_P0.5mm_EP2.6x2.6mm", "QFN-16-1EP_3x3mm_P0.5mm_EP1.45x1.45mm": "Package_DFN_QFN.3dshapes/QFN-16-1EP_3x3mm_P0.5mm_EP1.7x1.7mm",
  "WQFN-14-1EP_2.5x2.5mm_P0.5mm_EP1.45x1.45mm": "Package_DFN_QFN.3dshapes/QFN-16-1EP_3x3mm_P0.5mm_EP1.7x1.7mm", "QFN-56-1EP_8x8mm_P0.5mm_EP6.22x6.22mm_ThermalVias": "Package_DFN_QFN.3dshapes/QFN-56-1EP_8x8mm_P0.5mm_EP4.5x5.2mm",
  "SOIC-8_5.23x5.23mm_P1.27mm": "Package_SO.3dshapes/SOIC-8_5.3x5.3mm_P1.27mm", "SOIJ-8_5.3x5.3mm_P1.27mm": "Package_SO.3dshapes/SOIC-8_5.3x5.3mm_P1.27mm", "SSOP-8_5.25x5.24mm_P1.27mm": "Package_SO.3dshapes/SOIC-8_5.3x5.3mm_P1.27mm",
  "VSSOP-10_3x3mm_P0.5mm": "Package_SO.3dshapes/MSOP-10_3x3mm_P0.5mm", "Oscillator_SMD_Abracon_ASDMB-4Pin_2.5x2.0mm": "Oscillator.3dshapes/Oscillator_SMD_SeikoEpson_SG210-4Pin_2.5x2.0mm",
  "USB_C_Receptacle_HRO_TYPE-C-31-M-12": "Connector_USB.3dshapes/USB_C_Receptacle_GCT_USB4105-xx-A_16P_TopMnt_Horizontal",
  C_0201_0603Metric: "Capacitor_SMD.3dshapes/C_0201_0603Metric", R_0201_0603Metric: "Resistor_SMD.3dshapes/R_0201_0603Metric",
  L_0201_0603Metric: "Inductor_SMD.3dshapes/L_0201_0603Metric", C_0402_1005Metric: "Capacitor_SMD.3dshapes/C_0402_1005Metric",
  C_0402: "Capacitor_SMD.3dshapes/C_0402_1005Metric", R_0402: "Resistor_SMD.3dshapes/R_0402_1005Metric",
  C_0603: "Capacitor_SMD.3dshapes/C_0603_1608Metric", C_1206: "Capacitor_SMD.3dshapes/C_1206_3216Metric",
  L_0603: "Inductor_SMD.3dshapes/L_0603_1608Metric", L_0805: "Inductor_SMD.3dshapes/L_0805_2012Metric",
  LED_0603: "LED_SMD.3dshapes/LED_0603_1608Metric", LED_0603_white: "LED_SMD.3dshapes/LED_0603_1608Metric",
  "SOT23-3": "Package_TO_SOT_SMD.3dshapes/SOT-23", "SOT-23-5": "Package_TO_SOT_SMD.3dshapes/SOT-23-5",
  "SC-70-5": "Package_TO_SOT_SMD.3dshapes/SOT-353_SC-70-5", "SOT-563": "Package_TO_SOT_SMD.3dshapes/SOT-563",
  "SOD-323": "Diode_SMD.3dshapes/D_SOD-323", "DO-214AC": "Diode_SMD.3dshapes/D_SMA",
  "SOIC-8_3.9x4.9mm_Pitch1.27mm": "Package_SO.3dshapes/SOIC-8_3.9x4.9mm_P1.27mm",
  "MSOP-8_3x3mm_Pitch0.65mm": "Package_SO.3dshapes/MSOP-8_3x3mm_P0.65mm",
  "TQFP-144-iCE40": "Package_QFP.3dshapes/TQFP-144_20x20mm_P0.5mm", "FTDI_QFN-64": "Package_DFN_QFN.3dshapes/QFN-64-1EP_9x9mm_P0.5mm_EP4.1x4.1mm",
  "UCBGA-81_9x9_4x4mm_Pitch0.4mm": "Package_BGA.3dshapes/BGA-81_4.496x4.377mm_Layout9x9_P0.4mm_Ball0.25mm_Pad0.2mm_NSMD",
  "USB-micro-B": "Connector_USB.3dshapes/USB_Micro-B_Molex_47346-0001", "USB-Micro": "Connector_USB.3dshapes/USB_Micro-B_Molex_47346-0001",
  "jack-2.1mm": "Connector_BarrelJack.3dshapes/BarrelJack_Horizontal", Xtal_3_2x2_5: "Crystal.3dshapes/Crystal_SMD_3225-4Pin_3.2x2.5mm",
  "Xtal-3_2x2_5": "Crystal.3dshapes/Crystal_SMD_3225-4Pin_3.2x2.5mm",
  Oscillator_SMD_TCXO_G158: "Oscillator.3dshapes/Oscillator_SMD_TCXO_G158",
  "LED_WS2812B-PLCC4": "LED_SMD.3dshapes/LED_WS2812B_PLCC4_5.0x5.0mm_P3.2mm",
  WE_434331013822: "Button_Switch_SMD.3dshapes/SW_SPST_PTS645Sx43SMTR92", "sw-vert-tht-7.5x6x6.5": "Button_Switch_THT.3dshapes/SW_PUSH_6mm",
  "slide-sw-spdt-right-angle": "Button_Switch_SMD.3dshapes/SW_SPDT_PCM12",
  "Pin_Header_Straight_1x14_Pitch2.54mm": "Connector_PinHeader_2.54mm.3dshapes/PinHeader_1x14_P2.54mm_Vertical",
  "Pin_Header_Straight_2x08_Pitch2.54mm_SMD": "Connector_PinHeader_2.54mm.3dshapes/PinHeader_2x08_P2.54mm_Vertical_SMD",
  "Pin_Header_Straight_2x03_Pitch2.54mm_SMD": "Connector_PinHeader_2.54mm.3dshapes/PinHeader_2x03_P2.54mm_Vertical_SMD",
  ...Object.fromEntries([3, 4, 6, 8].flatMap((n) => ["", "-red", "-gray", "-cyan"].map((c) =>
    [`1x${n}-pin-header-2.54mm${c}`, `Connector_PinHeader_2.54mm.3dshapes/PinHeader_1x0${n}_P2.54mm_Vertical`]))),
  "2x4-pin-header-2.54mm-yellow": "Connector_PinHeader_2.54mm.3dshapes/PinHeader_2x04_P2.54mm_Vertical",
  "1x6-socket-header-2.54mm": "Connector_PinSocket_2.54mm.3dshapes/PinSocket_1x06_P2.54mm_Vertical",
  "1x8-socket-header-2.54mm": "Connector_PinSocket_2.54mm.3dshapes/PinSocket_1x08_P2.54mm_Vertical",
  "1x10-socket-header-2.54mm": "Connector_PinSocket_2.54mm.3dshapes/PinSocket_1x10_P2.54mm_Vertical",
};

/** A .kicad_pcb's footprints, whatever KiCad wrote it: reference, footprint name, position (mm), side, its 3D models, and where its text starts and ends. */
function footprints(text) {
  const out = [], open = /\((?:footprint|module)\s+(?:"([^"]+)"|([^\s"]+))/g;
  for (let m; (m = open.exec(text)); ) {
    let depth = 0, i = m.index, quoted = false;
    for (; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; } else if (c === '"') quoted = true; else if (c === "(") depth++; else if (c === ")" && --depth === 0) break;
    }
    const body = text.slice(m.index, i); open.lastIndex = i;
    const at = /\(at ([\d.-]+) ([\d.-]+)(?: ([\d.-]+))?\)/.exec(body), layer = /\(layer "?([^")\s]+)"?\)/.exec(body);
    const ref = /\(property "Reference" "([^"]+)"/.exec(body) ?? /\(fp_text reference (?:"([^"]+)"|([^\s"]+))/.exec(body);
    if (at && ref) out.push({ ref: ref[1] ?? ref[2], lib: (m[1] ?? m[2]).split(":").pop(), x: +at[1], y: +at[2], back: layer?.[1] === "B.Cu", models: [...body.matchAll(MODEL)].map((x) => x[1] ?? x[2]), start: m.index, end: i });
  }
  return out;
}

/** (model "path with spaces" …) or (model path …) */
const MODEL = /\(model\s+(?:"([^"]+)"|([^\s"()]+))/g;

/**
 * Give footprints a 3D part from KiCad's library by their name, for boards that name none (or an old one). KiCad's connectors are
 * drawn from pin 1 with the row going down; "pin1" moves and turns the part to where this footprint has its pin 1 and its row; a number just turns it.
 */
function fillBare(text, bare) {
  for (const f of footprints(text).reverse()) {
    const to = bare.find(([re]) => re.test(f.lib));
    if (!to) continue;
    let at = [0, 0], turn = typeof to[2] === "number" ? to[2] : 0;
    if (to[1] && to[2] === "pin1") {
      const pad = (n) => new RegExp(`\\(pad "?${n}"?[^(]*\\(at ([\\d.-]+) ([\\d.-]+)(?: ([\\d.-]+))?`).exec(text.slice(f.start, f.end)).slice(1, 3).map(Number);
      const [a, b] = [pad(1), pad(/2x\d\d/.test(to[1]) ? 3 : 2)];
      at = [a[0], -a[1]]; turn = Math.round((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI);
    }
    const body = text.slice(f.start, f.end).replace(MODEL, "(model none.step");
    if (!to[1]) { text = text.slice(0, f.start) + body + text.slice(f.end); continue; }   // not fitted on the board you buy, or drawn in the lab
    text = `${text.slice(0, f.start)}${body} (model "\${KISYS3DMOD}/${to[1]}.step" (offset (xyz ${at[0]} ${at[1]} 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 ${-turn})))${text.slice(f.end)}`;
  }
  return text;
}

function fetchLibraryModels(text) {
  const wanted = new Set([...text.matchAll(/\$\{(?:KISYS3DMOD|KICAD\d*_3DMODEL_DIR)\}\/([^\s")]+?)\.(?:wrl|step)(?=[\s")])/g)].map((m) => m[1]));
  let got = 0;
  for (const m of wanted) {
    const file = join(LIB3D, `${m}.step`);
    if (existsSync(file) && statSync(file).size) continue;
    mkdirSync(dirname(file), { recursive: true });
    try { run("curl", ["-sfL", `https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/master/${m}.step`, "-o", file]); got++; }
    catch { console.warn(`  no library model for ${m}`); }
  }
  console.log(`  ${wanted.size} library parts, ${got} downloaded`);
}

const kb = (f) => `${Math.round(statSync(f).size / 1024)} KB`;
// --palette false: a palette texture loses the parts' colours in three.js.
const compress = (from, to) => run("npx", [...GLTF, "optimize", from, to, "--compress", "meshopt", "--palette", "false", "--texture-compress", "webp", "--texture-size", "1024", "--simplify-ratio", "0.5", "--simplify-error", "0.0005"]);

/**
 * The designs don't set a solder mask colour and kicad-cli exports it white: colour the board
 * like KiCad's own 3D viewer does (green mask, gold copper), before compressing.
 */
async function colourBoard(file) {
  const tools = join(work, "tools");
  if (!existsSync(join(tools, "node_modules/@gltf-transform/core"))) run("npm", ["install", "--silent", "--prefix", tools, "@gltf-transform/core@4.1.1"]);
  const { NodeIO } = await import(join(tools, "node_modules/@gltf-transform/core/dist/index.js"));
  const io = new NodeIO(), doc = await io.read(file);
  const set = (re, color, metal, rough) => doc.getRoot().listMeshes().filter((m) => re.test(m.getName())).forEach((m) =>
    m.listPrimitives().forEach((p) => p.getMaterial()?.setBaseColorFactor(color).setMetallicFactor(metal).setRoughnessFactor(rough).setAlphaMode("OPAQUE")));
  set(/soldermask/i, [0.04, 0.24, 0.12, 1], 0, 0.45);
  set(/_PCB$/i, [0.16, 0.2, 0.12, 1], 0, 0.8);
  set(/_(copper|pad|via)$/i, [0.83, 0.68, 0.32, 1], 0.85, 0.3);
  await io.write(file, doc);
}

mkdirSync(OUT, { recursive: true });
mkdirSync(LIB3D, { recursive: true });

for (const b of BOARDS.filter((x) => !only || only.includes(x.id))) {
  console.log(`== ${b.id}`);
  const repo = join(work, b.id), git = (...args) => run("git", ["-C", repo, ...args]);
  if (!existsSync(repo) && b.submodules) run("git", ["clone", "-q", "--depth", "1", b.repo, repo]);
  else if (!existsSync(repo)) {
    run("git", ["clone", "-q", "--filter=blob:none", "--no-checkout", ...(b.commit ? [] : ["--depth", "1"]), b.repo, repo]);
    git("checkout", "-q", b.commit ?? "HEAD", "--", b.pcb, b.licence, ...(b.needs ?? []));
  }
  for (const s of b.submodules ?? []) run("git", ["-C", repo, "submodule", "update", "--init", "--depth", "1", s]);
  const src = join(repo, b.pcb);
  let text = readFileSync(src, "utf8");
  if (b.drop) for (const f of footprints(text).reverse()) if (b.drop.test(f.lib)) text = text.slice(0, f.start) + text.slice(f.end + 1);
  text = fillBare(text, b.bare ?? []);
  text = text.replace(/\(model "?([^\s")]+)"?/g, (all, path) => {
    const lib = !/KIPRJMOD|packages3D|packages3d/.test(path) && EQUIVALENTS[path.split(/[/\\]/).pop().replace(/\.(wrl|step|stp)$/i, "")];
    return lib ? `(model \${KISYS3DMOD}/${lib}.step` : all;
  });
  for (const [re, to] of b.substitute ?? []) {
    text = text.replace(re, to.startsWith("lib:") ? `\${KISYS3DMOD}/${to.slice(4)}.step` : join(repo, to.slice(5)));
  }
  for (const [from, to] of b.fixPaths ?? []) text = text.split(from).join(to.replace("${REPO}", repo));
  for (const [from, to] of b.sharedParts ?? []) text = text.split(from).join(join(work, to));   // the same designer's parts, from the board above
  fetchLibraryModels(text);
  // kicad-cli doesn't expand these in older board files, so write the paths out in full.
  // Only the STEP versions of library parts were fetched; kicad-cli's --subst-models doesn't find them here.
  text = text.replace(/(\$\{(?:KISYS3DMOD|KICAD\d*_3DMODEL_DIR)\}\/[^\s")]+?)\.wrl(?=[\s")])/g, "$1.step");
  text = text.replace(/\$\{(?:KISYS3DMOD|KICAD\d*_3DMODEL_DIR)\}/g, LIB3D);
  const pcb = src.replace(/\.kicad_pcb$/, ".bitflow.kicad_pcb");   // next to the original, so ${KIPRJMOD} still works
  writeFileSync(pcb, text);
  // kicad-cli leaves out a part whose 3D file is missing without a word, so say it here.
  const gone = footprints(text).filter((f) => f.models.length ? !f.models.some((m) => m === "none.step" || m.startsWith("kicad-embed:") || existsSync(m.replace("${KIPRJMOD}", dirname(pcb)))) : !/TestPoint|Fiducial|Jumper|MountingHole|Stitch|Logo|NetTie|TEST_PAD/i.test(f.lib));
  if (gone.length) console.log(`  no 3D part: ${gone.map((f) => `${f.ref} ${f.lib}${f.models[0] ? ` (${f.models[0].split("/").pop()})` : ""} ${f.back ? "back" : "front"} ${f.x},${f.y}`).join("\n    ")}`);

  const raw = join(work, `${b.id}.raw.glb`), glb = join(OUT, `${b.id}.glb`);
  run("kicad-cli", ["pcb", "export", "glb", "-f", "--subst-models", "--include-tracks", "--include-pads", "--include-silkscreen", "--include-soldermask", "-o", raw, pcb]);
  await colourBoard(raw);
  compress(raw, glb);
  console.log(`  ${kb(raw)} → ${kb(glb)}`);

  // kicad-cli writes metres in the board's own frame: x = board x, z = board y, y up.
  const fps = new Map(footprints(text).map((f) => [f.ref, f]));
  const at = (ref) => {
    const f = fps.get(ref);
    if (!f) throw new Error(`${b.id}: no footprint ${ref}`);
    return [f.x / 1000, f.y / 1000];
  };
  writeFileSync(join(OUT, `${b.id}.json`), JSON.stringify({
    leds: (b.leds ?? []).map(at), rgb: b.rgb ? at(b.rgb) : null, buttons: b.buttons.map(at),
    switches: (b.switches ?? []).flatMap(({ ref, count, dx = 0, dy = 0 }) => {
      const [x, z] = at(ref), k = (i) => (i - (count - 1) / 2) / 1000;
      return Array.from({ length: count }, (_, i) => [x + k(i) * dx, z + k(i) * dy]);
    }),
  }));
  if (b.licence) copyFileSync(join(repo, b.licence), join(OUT, `${b.id}.LICENSE.txt`));
}

// Sketchfab downloads (glTF zips), credited per their CC Attribution licence.
const MCUS = [
  { id: "mcu-arduino-uno", zip: /arduino.?uno/i, credit: '"Arduino Uno" by kakaeka, sketchfab.com/3d-models/arduino-uno-775a2bf901a74fd190f175f5f0dcf2d0, CC Attribution 4.0' },
  { id: "mcu-esp32", zip: /esp32/i, credit: '"ESP32 WROOM 32 - Low Poly Photorealistic" by wojteX, sketchfab.com/3d-models/esp32-wroom-32-low-poly-photorealistic-af0851c326ef4cbaa42439f801acbe98, CC Attribution 4.0' },
  { id: "mcu-nodemcu", zip: /nodemcu|lolin/i, credit: '"LoLin NodeMcu V3" by Jamie Hamel-Smith (jamie3d), sketchfab.com/3d-models/lolin-nodemcu-v3-c93922b794cc421e88f3ecaad107d454, CC Attribution 4.0' },
];
if (sketchfab) {
  for (const m of MCUS) {
    const zip = readdirSync(sketchfab).find((f) => f.endsWith(".zip") && m.zip.test(f));
    if (!zip) { console.warn(`== ${m.id}: no zip matching ${m.zip} in ${sketchfab}`); continue; }
    console.log(`== ${m.id} (${zip})`);
    const dir = join(work, m.id);
    run("unzip", ["-oq", join(sketchfab, zip), "-d", dir]);
    const gltf = run("find", [dir, "-name", "*.gltf"]).trim().split("\n")[0];
    const glb = join(OUT, `${m.id}.glb`);
    compress(gltf, glb);
    console.log(`  → ${kb(glb)}`);
  }
}

writeFileSync(join(OUT, "CREDITS.json"), JSON.stringify([...BOARDS, ...MCUS].map(({ id, credit }) => ({ id, credit })), null, 1));
console.log(`wrote ${OUT}`);
