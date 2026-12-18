// Reference arithmetic and independent specifications. The app never imports this file.
export const mirrorSweep = [
  {
    mu: 1,
    bias: 0,
    iss: 20e-6,
    gm: 1e-4,
    r: 1e6,
    a: 10000,
    gx: 13.884,
    pm: 61.82,
  },
  {
    mu: 0.5,
    bias: 0,
    iss: 20e-6,
    gm: 70.71068e-6,
    r: 1e6,
    a: 7071.068,
    gx: 10.318,
    pm: 68.36,
  },
  {
    mu: 0.5,
    bias: 2,
    iss: 40e-6,
    gm: 100e-6,
    r: 0.5e6,
    a: 5000,
    gx: 13.83,
    pm: 62.04,
  },
];
export const millerSweep = [
  { rz: 0, z: 1e9, gx: 13.864, pm: 57.08, p: 2 },
  { rz: 1e3, z: Infinity, gx: 13.884, pm: 61.82, p: 3 },
  { rz: 2e3, z: -1e9, gx: 13.994, pm: 66.44, p: 3 },
];
export const identicalPoles = [
  { k: 4, pm: 27.14, gm: 6.02, state: "stable" },
  { k: 8, pm: 0, gm: 0, state: "marginal" },
  { k: 16, pm: -19.86, gm: -6.02, state: "unstable" },
];
