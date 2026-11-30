First-party blocks for the BitFlow IP library (bitflow_frontend/lib/ip.ts). Each folder is a project with a
bitflow.json; its testbenches run in CI (tests/test_ip_seed.py), and it is published with
`node cli/bitflow.mjs publish --manifest ip/<name>/bitflow.json --name <name> --version 1.0.0 --license MIT --description "..."`,
which runs every check on the server first.
