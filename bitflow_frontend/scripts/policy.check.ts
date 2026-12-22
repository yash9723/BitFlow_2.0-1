/**
 * scripts/policy.check.ts — self-check for the graded-design policy in lib/grading.ts
 * (npx tsx scripts/policy.check.ts). Comment markers inside strings, and quotes inside
 * comments, must not hide a statement from the check.
 */
import assert from "node:assert/strict";
import { designPolicyViolation as violation } from "../lib/grading";

const tb = ["module tb_x_hidden; endmodule"];
const ok = (code: string) => assert.equal(violation(code, tb), null, code);
const bad = (code: string) => assert.notEqual(violation(code, tb), null, code);

ok("module m(input a, output y); assign y = a; endmodule");
ok('module m; // $display("x") in a comment is fine\nendmodule');
ok('module m; /* $display */ endmodule');
ok('module m; reg [8*8:1] s = "$display"; endmodule');
ok('module m; reg [8*4:1] s = "a\\"b"; endmodule');                     // escaped quote stays inside the string

bad('module m; initial $display("x"); endmodule');
bad('module m; reg [15:0] s = "//"; initial $display("x"); endmodule');    // "//" in a string isn't a comment
bad('module m; reg [15:0] s = "/*"; initial $display("x"); reg [15:0] t = "*/"; endmodule');
bad('module m; // "\ninitial $display("x"); endmodule');                   // a quote in a comment isn't a string
bad("module m; tb_x_hidden t(); endmodule");
bad("module m; initial force y = 1; endmodule");
bad("`include \"tb.v\"\nmodule m; endmodule");
bad('module m; wire \\q" ; initial $display("x"); endmodule');             // a quote in an escaped name isn't a string
bad('module m; // a\rinitial $display("x");\nendmodule');                  // plain line endings only

// Attributes and pragmas a graded design can't set. Others, and @(*), are fine.
ok("module m(input a, output reg y); always @(*) y = a; endmodule\r\n");
ok("module m(input a, output reg y); always @ ( * ) y = a; always @(* ) y = a; endmodule");
ok("module m(input [1:0] s, output reg y); always @(*) (* full_case, parallel_case *) case (s) 0: y = 1; endcase endmodule");
ok('module m; (* ASYNC_REG = "TRUE", keep = "true" *) reg s1; (* ram_style = "top" *) reg [7:0] mem [0:3]; endmodule');
ok("module m(input top, output blackbox); wire top_level = top; assign blackbox = top_level; sub u(.*); endmodule");
ok("module m; // synthesis is translated to gates\nendmodule");
for (const name of ["top", "blackbox", "whitebox", "lib_whitebox", "keep_hierarchy"]) {
  bad(`(* ${name} *) module m; endmodule`);
  bad(`(*${name}=1*)module m; endmodule`);
  bad(`(* full_case, ${name} = "yes" *) module m; endmodule`);
  bad(`(* /* note */ \\${name} \n*) module m; endmodule`);
  bad(`module m; always @(*) y = a; (* ${name} *) sub u(); endmodule`);
}
bad("module m; // synopsys translate_off\nendmodule");
bad("module m; /* synthesis\n translate_off */ endmodule");

console.log("policy: all checks passed");
