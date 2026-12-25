# Living Chip tiles, made by hand in Cloud Build

- `cells.py` writes `bitflow_frontend/lib/chip/cells.json` (what each standard cell does, and its widths) from the Liberty file
  `sky130_fd_sc_hd__tt_025C_1v80.lib` in the tools image, less the `lpflow_`, `macro_` and `probe` cells. That file is from the
  SkyWater SKY130 PDK, Copyright 2020 The SkyWater PDK Authors, Apache License 2.0.
- `run.py <name> 120` lays out `<name>.v` (module `tile`) with `layout/app.py`'s own job and keeps its final netlist and DEF.

Put the scripts, the `.v` files, `group`, `passwd` and a copy of `layout/` as `app/` in an empty folder, with the matching Dockerfile
and `cloudbuild.yaml`, and `gcloud builds submit` it. The tools image can't start as a build step (its /etc/group has a line too long
for the builder), which is why the work happens inside an image build with short `group` and `passwd` files.

`home/*.v` are the landing page's five lines (`lib/home/line.ts` `moduleOf`, word for word). `scripts/make-home-lines.ts <folder>` turns their
layouts into `lib/home/lines.json`, and `scripts/home-line.check.ts` proves all three are the same circuit.
