# The layout service on Google Cloud Run

`layout/app.py` with `RUNNER=direct`, inside the LibreLane image. One container does one layout and ends; there is one at a time.

- `tools.Dockerfile`: LibreLane 3.0.4 and the SkyWater data (1.7 GB, about ten minutes to build). Only when LibreLane changes.
- `Dockerfile`: the service on top of it, with its own tests as a build step.
- `serve.py`: starts the server with LibreLane's own Python.

From the repository's root (PowerShell or bash), with `TAG` the commit:

```
gcloud builds submit layout --config layout/cloudrun/cloudbuild.yaml --substitutions _TAG=TAG
gcloud run deploy bitflow-layout --region us-east4 --image us-east4-docker.pkg.dev/bitflow-513606/cloud-run-source-deploy/bitflow-layout:TAG
```

The settings stay from one deployment to the next: 4 CPUs, 4 GiB, at most 1 instance, none when idle, up to 40 requests at once
(the answer "busy" must get through while a layout runs), 60 s per request, billed only while a request is open, and an
identity without any role. `JWT_PUBLIC_KEY` is the public half of the site's signing key, the same as on `bitflow-sim`.

The site needs `LAYOUT_URL` (Vercel). How many layouts may start is decided there: `bitflow_frontend/lib/layout-start.ts`.
