#!/bin/bash
# layout/user-data.sh: first-boot setup for the BitFlow layout server (EC2, Ubuntu 24.04, t3.medium, 30 GB disk).
# Installs Docker, pulls the pinned OpenROAD image, runs layout/app.py as a systemd service on 127.0.0.1:8090
# and puts Caddy in front for HTTPS ($DOMAIN's DNS A record must point here). Reached by SSM, no SSH.
# Only the JWT PUBLIC key is set here (paste it into /opt/bitflow-layout/layout.env after boot): nothing secret.
set -euxo pipefail
exec > >(tee /var/log/bitflow-layout-setup.log) 2>&1

DOMAIN=layout.bitflowvlsi.tech
BRANCH=main
ORFS_IMAGE=openroad/orfs@sha256:d64a1e6edb83726c4816e2ae2144fbd5691f7b67403db0e86789cb30a2763d06
ENGINE=orfs        # or librelane
LIBRELANE_IMAGE=ghcr.io/librelane/librelane@sha256:eab07a50fa9ae481f631d904bd9fbaa99752c587fdbddb7c8cf2ac04208eecd9   # 3.0.4
PDK_VERSION=8afc8346a57fe1ab7934ba5a6056ea8b43078e71    # open_pdks build LibreLane 3.0.4 asks ciel for

fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y docker.io git python3-venv
systemctl enable --now docker

# The service runs as uid 1000 (ubuntu), the same uid as the job containers, so job folders are writable by both.
# It starts containers, so it's in the docker group (root-equivalent on this box: nothing else runs here).
usermod -aG docker ubuntu
mkdir -p /opt/bitflow-layout /var/lib/bitflow-layout/jobs && chown -R ubuntu:ubuntu /opt/bitflow-layout /var/lib/bitflow-layout

cd /opt/bitflow-layout
git clone --depth 1 --branch "$BRANCH" https://github.com/yash9723/BitFlow_2.0-1 repo
python3 -m venv venv && venv/bin/pip install -q -r repo/layout/requirements.txt
docker pull "$ORFS_IMAGE"
# the job image: ORFS plus KLayout for sign-off DRC/LVS (layout/Dockerfile.klayout)
docker build -q -t bitflow/orfs-klayout:1 -f repo/layout/Dockerfile.klayout repo/layout
ORFS_IMAGE=bitflow/orfs-klayout:1
# slow/fast corner libraries for sign-off timing (ORFS ships only tt); SkyWater data, Apache-2.0, ~84 MB
mkdir -p libs && for c in ss_n40C_1v40 ff_n40C_1v95; do
  curl -fsSL -o "libs/sky130_fd_sc_hd__$c.lib" "https://raw.githubusercontent.com/The-OpenROAD-Project/OpenROAD/master/test/sky130hd/sky130_fd_sc_hd__$c.lib"
done

# ENGINE=librelane (app.py): LibreLane's image (7.5 GB) and the sky130A build it was made for (~1.1 GB, fetched by
# ciel, which pins the version); needs ~20 GB more disk than ORFS alone. Same steps on a running server when switching.
if [ "$ENGINE" = librelane ]; then
  docker pull "$LIBRELANE_IMAGE"
  docker run --rm -v /opt/bitflow-layout/pdk-store:/pdk "$LIBRELANE_IMAGE" ciel enable --pdk-root /pdk --pdk-family sky130 "$PDK_VERSION"
fi

cat > layout.env <<ENV
ENGINE=$ENGINE
LIBRELANE_IMAGE=$LIBRELANE_IMAGE
PDK_DIR=/opt/bitflow-layout/pdk-store/ciel/sky130/versions/$PDK_VERSION
ORFS_IMAGE=$ORFS_IMAGE
JOBS_DIR=/var/lib/bitflow-layout/jobs
WORKERS=1
MAX_QUEUE=20
JOB_TIMEOUT_S=420
JOB_MEMORY=2g
JOB_CPUS=2
JWT_PUBLIC_KEY=
ENV
chown -R ubuntu:ubuntu /opt/bitflow-layout

cat > /etc/systemd/system/bitflow-layout.service <<'UNIT'
[Unit]
Description=BitFlow layout (RTL to GDS) service
After=docker.service
Requires=docker.service
[Service]
User=ubuntu
WorkingDirectory=/opt/bitflow-layout/repo/layout
EnvironmentFile=/opt/bitflow-layout/layout.env
ExecStart=/opt/bitflow-layout/venv/bin/uvicorn app:app --host 127.0.0.1 --port 8090
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now bitflow-layout

docker run -d --name caddy --restart always --network host -v caddy-data:/data caddy:2.8.4 \
  caddy reverse-proxy --from "$DOMAIN" --to 127.0.0.1:8090
