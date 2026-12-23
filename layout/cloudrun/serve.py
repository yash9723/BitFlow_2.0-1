"""layout/cloudrun/serve.py — starts layout/app.py inside the LibreLane image. That image's Python has none of the server's
packages, so they come from /deps (Dockerfile); the tools the service starts never see them."""
import ctypes
import os
import shutil
import subprocess
import sys

ctypes.CDLL("/deps/lib/libgcc_s.so.1", mode=ctypes.RTLD_GLOBAL)      # the compiled packages want it and this image has none to find
sys.path[:0] = ["/deps", "/app"]
box = ["unshare", "-rn"]      # no network for the tools, where the machine allows it
if shutil.which(box[0]) and subprocess.run([*box, "true"], capture_output=True).returncode == 0:
    os.environ["NO_NETWORK"] = " ".join(box)
print(f"python {sys.version.split()[0]}, tools without a network: {'NO_NETWORK' in os.environ}", flush=True)

import uvicorn      # noqa: E402

uvicorn.run("app:app", host="0.0.0.0", port=int(os.environ.get("PORT", "8080")), log_level="warning")
