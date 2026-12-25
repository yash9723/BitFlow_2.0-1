/**
 * lib/grade-message.ts — what a submission that wasn't accepted says to its learner, for problems graded by one hidden test bench
 * (lib/grading.ts gradeDesign). The simulator prints a lot, some of it about files the learner has never seen: this keeps the
 * compiler's complaints about their own design, or the first checks that failed.
 */
const KEEP = 3;
const clean = (log: string) => log.split("\n").map((l) => l.trim()).filter(Boolean);
const first = (lines: string[], what: string) => [
  ...lines.slice(0, KEEP).map((l) => (l.length > 200 ? `${l.slice(0, 199)}…` : l)),
  ...(lines.length > KEEP ? [`…and ${lines.length - KEEP} more ${what}.`] : []),
].join("\n");

export function gradeMessage(r: { status?: string; stdout?: string | null; stderr?: string | null }): string {
  const log = clean(`${r.stderr ?? ""}\n${r.stdout ?? ""}`);
  if (r.status === "compile_error") {
    // "design.v:1:      : It was declared here" continues the line before it.
    const errors = [...new Set(log.filter((l) => /^\S+\.\w+:\d+:/.test(l) && !/^\S+:\d+:\s+:/.test(l) && !/\bwarning:/i.test(l)))];
    const own = errors.filter((l) => !/^tb\.\w+:/.test(l));
    if (!own.length) {      // a renamed module or a missing port is only noticed in the test bench, which isn't theirs to fix
      const name = /Unknown module type: (\w+)/.exec(log.join("\n"))?.[1], port = /port\s+[`']*(\w+)'*\s+is not a port/.exec(log.join("\n"))?.[1];
      if (name) return `There's no module called ${name} in your design. Keep the module name you were given.`;
      if (port) return `Your module has no port called ${port}. Keep the ports you were given.`;
    }
    return first(own.length ? own : errors, "errors") || "Your design doesn't compile.";
  }
  if (r.status === "timeout") return "The simulation didn't finish in time. Look for a loop that never ends.";
  const checks = log.filter((l) => /^\W*(fail|error|mismatch)/i.test(l));
  return first(checks, "failed checks") || log.find((l) => /fail|error/i.test(l) && !l.startsWith("/"))?.slice(0, 200) || "The design's results don't match what the problem asks for.";
}
