# layout/cloudrun/tools.Dockerfile — LibreLane and the SkyWater 130 nm data it needs. Changes only with LibreLane's version;
# the service itself is a thin layer on top (Dockerfile). Build from this folder: see README.md.
FROM debian:bookworm-slim AS pdk
RUN apt-get update -qq && apt-get install -y -qq curl zstd ca-certificates >/dev/null
SHELL ["/bin/bash", "-eo", "pipefail", "-c"]
# the open_pdks build LibreLane 3.0.4 asks ciel for (layout/user-data.sh PDK_VERSION); sky130B isn't used
RUN mkdir /pdk /links && cd /pdk && for f in common sky130_fd_sc_hd sky130_fd_pr sky130_fd_io; do \
      curl -fsSL "https://github.com/fossi-foundation/ciel-releases/releases/download/sky130-8afc8346a57fe1ab7934ba5a6056ea8b43078e71/$f.tar.zst" \
        | tar --zstd -x --exclude='*sky130B*' || exit 1; done \
    && ln -s /tmp/work /links/work

FROM ghcr.io/librelane/librelane:3.0.4
COPY --from=pdk /pdk /pdk
# config files name /work; app.py points /tmp/work at the job's folder
COPY --from=pdk /links/ /
