FROM us-east4-docker.pkg.dev/bitflow-513606/cloud-run-source-deploy/bitflow-layout-tools:3.0.4
COPY group passwd /etc/
COPY . /workspace
COPY keep /workspace/out/keep
USER 0:0
RUN ["python3", "/workspace/cells.py"]
