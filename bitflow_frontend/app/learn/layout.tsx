import { GATED } from "@/lib/site";
import AuthGate from "@/components/AuthGate";

export const metadata = {
  ...GATED,
  title: "Learning path",
  description: "One guided path through digital design: read each Academy chapter, then practise it with graded Verilog problems, from logic gates to a RISC-V CPU.",
};

export default function LearnLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}
