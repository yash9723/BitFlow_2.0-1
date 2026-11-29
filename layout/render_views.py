"""layout/render_views.py: draw a finished LibreLane run's chip views with KLayout (LanEx layoutview), run inside the
LibreLane image by app.ll_views at the end of a job, no network.

  python3 render_views.py RUN_DIR OUT_DIR

Writes view_final.png (FINAL_PX, the page pans and zooms it), view_<stage>.png (STAGE_PX: floorplan, power grid,
placement, clock tree, routing) and views.json: [{id, label, blurb, file, px, bbox_um}], final first. A view that can't
be drawn is left out; the job never fails over a picture.
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lanex import layoutview as lv  # noqa: E402

FINAL_PX, STAGE_PX = 2048, 1024


def main(run: pathlib.Path, out: pathlib.Path) -> None:
    src = lv.sources(run)
    todo = [{"id": "final", "label": "Chip", "blurb": "The finished chip as it goes to the fab (the sign-off GDS).",
             "source": "final", "px": FINAL_PX}]
    todo += [{"id": s["id"], "label": s["label"], "blurb": s.get("blurb"), "source": s["source"], "px": STAGE_PX}
             for s in src.get("stages") or [] if s["id"] != "final"]      # LanEx lists the final GDS as a stage too
    views = []
    for v in todo:
        try:
            info = lv.open_session(run, v["source"])
            png = lv.render(info["sid"], box=None, w=v["px"], h=v["px"])
            lv.close_session(info["sid"])
        except Exception as e:     # noqa: BLE001  one view failing must not lose the others
            print(f"view {v['id']}: {type(e).__name__}: {e}", file=sys.stderr)
            continue
        if not png:
            continue
        name = f"view_{v['id']}.png"
        (out / name).write_bytes(png)
        views.append({"id": v["id"], "label": v["label"], "blurb": v["blurb"], "file": name, "px": v["px"],
                      "bbox_um": info.get("bbox")})
    (out / "views.json").write_text(json.dumps(views))


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]))
