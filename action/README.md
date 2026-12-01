# BitFlow check (GitHub Action)

Runs your Verilog/SystemVerilog project's checks on BitFlow on every push and pull request: Verilator lint, every
testbench, clock-domain crossings, synthesis, Sky130 timing and equivalence to a reference.

- Findings appear as annotations on the changed lines.
- The job summary shows every check.
- A pull request gets one comment, updated on each push, with the change against its base branch in tests, lint,
  gates, logic depth, Sky130 area, Fmax, worst slack and power.
- The job fails when a check fails (exit code 1) or can't run (exit code 2).

## Setup

1. Make a token at https://bitflowvlsi.com/tokens and add it to the repo as the secret `BITFLOW_TOKEN`.
2. Add a `bitflow.json` at the repo root:

   ```json
   {
     "sources": ["rtl/fifo.v"],
     "tests": [{ "name": "basic", "testbench": "tb/fifo_tb.v" }],
     "checks": { "sta": { "clockPeriodNs": 10, "clock": "clk" } }
   }
   ```

   `lint`, `cdc` and `synth` run unless set to `false`; `sta` (timing) and `equivalence` (`{ "reference": "ref/fifo.v" }`)
   run when given.
3. Add `.github/workflows/bitflow.yml`:

   ```yaml
   name: BitFlow
   on: [push, pull_request]
   permissions:
     contents: read
     pull-requests: write   # for the comment
   jobs:
     check:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
         - uses: yash9723/bitflow-check@v1   # published copy of this folder and cli/
           with:
             token: ${{ secrets.BITFLOW_TOKEN }}
   ```

The comparison needs a run of the base branch: once `main` has been checked by a push, pull requests into it show
the change.

## Limits

- Pull requests from forks get no secrets, so they can't run checks. That's GitHub's rule, protecting your token.
- The comment needs `pull-requests: write`. Without it, annotations and the job summary still work.

## README badge

```markdown
![BitFlow](https://bitflowvlsi.com/api/badge?user=<your-username>&label=github:<owner>/<repo>@main)
```

It shows the latest run of that branch, and only while your BitFlow profile is public.
