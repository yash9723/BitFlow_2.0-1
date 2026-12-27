"""scripts/python/run.py: runs scripts on files, for scripts/scripts.check.ts. In: JSON on stdin, {sets: {id: files}, jobs: [[script, id], ...]}. Out: what each printed, as JSON."""
import contextlib, io, json, os, shutil, sys, tempfile

d, out, home = json.load(sys.stdin), [], os.getcwd()
folder = {}
for name, files in d["sets"].items():
    folder[name] = tempfile.mkdtemp()
    for path, text in files.items():
        full = os.path.join(folder[name], *path.split("/"))
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="") as f:
            f.write(text)
import glob as _glob
_real = _glob.glob
_glob.glob = lambda p, **k: [x.replace(os.sep, "/") for x in _real(p, **k)]      # Windows would give a\\b
for script, name in d["jobs"]:
    os.chdir(folder[name])
    said = io.StringIO()
    with contextlib.redirect_stdout(said):
        try:
            exec(compile(script, "script.py", "exec"), {"__name__": "__main__"})
        except Exception as e:
            print("ERROR", type(e).__name__, e)
    out.append(said.getvalue())
os.chdir(home)
for path in folder.values():
    shutil.rmtree(path, ignore_errors=True)
json.dump(out, sys.stdout)
