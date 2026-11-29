"""layout/lanex: LanEx's run-folder readers, vendored unchanged from https://github.com/lanex-eda/lanex
(commit 6c31f6912fb591596354653d3b0f3be1b1aa5830, lanex/controller/), Apache-2.0: see LICENSE and NOTICE here.

Standard library only; they read a LibreLane run folder (runs/<tag>/NNN-step/, resolved.json, final/metrics.json).
Used by app.py when ENGINE=librelane: runexplain.explain_run for the failure message and fix sheet.
Their imports of librelane, KLayout and the rest of LanEx are inside functions this service doesn't call.
"""
