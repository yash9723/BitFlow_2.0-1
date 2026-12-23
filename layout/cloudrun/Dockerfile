# layout/cloudrun/Dockerfile — the layout service on Google Cloud Run (layout/app.py with RUNNER=direct). Built from layout/
# by cloudbuild.yaml; README.md has the commands.
ARG TOOLS
# the same Python as LibreLane's own (3.13), which runs the server and has none of its packages
FROM python:3.13-slim AS server
COPY requirements.txt /
RUN pip install -q --no-cache-dir -r /requirements.txt && pip install -q --no-cache-dir --target /deps -r /requirements.txt \
 && mkdir /deps/lib && cp /lib/x86_64-linux-gnu/libgcc_s.so.1 /deps/lib/
# the service's own checks, on Linux: a build that fails them makes no image
COPY . /check
RUN cd /check && python test_flow.py && python test_app.py && touch /deps/checked

FROM ${TOOLS}
COPY --from=server /deps /deps
COPY app.py flow.py render_views.py cloudrun/serve.py /app/
COPY lanex /app/lanex
ENV HOME=/tmp RUNNER=direct ENGINE=librelane JOBS_DIR=/tmp/jobs PDK_DIR=/pdk PYTHONUNBUFFERED=1
USER 1000:1000
ENTRYPOINT ["python3", "/app/serve.py"]
