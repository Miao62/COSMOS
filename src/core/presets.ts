import type { Project } from "./types";
export const presets = [
  ["INV", "Inverter", "~A"],
  ["NAND2", "NAND gate", "~(A · B)"],
  ["NOR2", "NOR gate", "~(A + B)"],
  ["AND2", "AND gate", "A · B"],
  ["AOI21", "AND–OR–Invert", "~(A · B + C)"],
  ["OAI22", "OR–AND–Invert", "~((A + B) · (C + D))"],
  ["XOR2", "Exclusive OR", "A ⊕ B"],
  ["MUX 2:1", "2-to-1 multiplexer", "~S · A + S · B"],
  ["Full-Adder ~Cout", "Inverted carry", "~(A · B + C · (A + B))"],
] as const;
export function preset(index = 4): Project {
  const [name, , expression] = presets[index];
  return {
    name,
    expression,
    mode: "Auto-INV",
    form: "Literal",
    locked: true,
    inputs: {},
  };
}
