// src/server/createApiApp.ts
import express from "express";
import fs2 from "node:fs";
import path2 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// src/quantum/elements.ts
var ANG_TO_BOHR = 1.8897261246257702;
var CATEGORY_CPK = {
  "reactive-nonmetal": "#0284c7",
  "noble-gas": "#06b6d4",
  "alkali-metal": "#7c3aed",
  "alkaline-earth": "#16a34a",
  metalloid: "#0d9488",
  halogen: "#65a30d",
  "transition-metal": "#d97706",
  "post-transition": "#64748b",
  lanthanide: "#db2777",
  actinide: "#dc2626"
};
var SYMBOL_CPK_OVERRIDE = {
  H: "#e2e8f0",
  C: "#334155",
  N: "#2563eb",
  O: "#dc2626",
  F: "#16a34a",
  P: "#ea580c",
  S: "#eab308",
  Cl: "#16a34a",
  Br: "#991b1b",
  I: "#6d28d9",
  Fe: "#c2410c",
  Cu: "#b45309",
  Ag: "#94a3b8",
  Au: "#ca8a04"
};
var RAW_ELEMENTS = [
  [1, "H", "Hydrogen", 1.008, 1, 1, 1, 1, "reactive-nonmetal", 0.31, 1, "1s1"],
  [2, "He", "Helium", 4.0026, 1, 18, 1, 18, "noble-gas", 0.28, 0, "1s2"],
  [3, "Li", "Lithium", 6.94, 2, 1, 2, 1, "alkali-metal", 1.28, 1, "[He] 2s1"],
  [4, "Be", "Beryllium", 9.0122, 2, 2, 2, 2, "alkaline-earth", 0.96, 0, "[He] 2s2"],
  [5, "B", "Boron", 10.81, 2, 13, 2, 13, "metalloid", 0.84, 1, "[He] 2s2 2p1"],
  [6, "C", "Carbon", 12.011, 2, 14, 2, 14, "reactive-nonmetal", 0.76, 2, "[He] 2s2 2p2"],
  [7, "N", "Nitrogen", 14.007, 2, 15, 2, 15, "reactive-nonmetal", 0.71, 3, "[He] 2s2 2p3"],
  [8, "O", "Oxygen", 15.999, 2, 16, 2, 16, "reactive-nonmetal", 0.66, 2, "[He] 2s2 2p4"],
  [9, "F", "Fluorine", 18.998, 2, 17, 2, 17, "halogen", 0.57, 1, "[He] 2s2 2p5"],
  [10, "Ne", "Neon", 20.18, 2, 18, 2, 18, "noble-gas", 0.58, 0, "[He] 2s2 2p6"],
  [11, "Na", "Sodium", 22.99, 3, 1, 3, 1, "alkali-metal", 1.66, 1, "[Ne] 3s1"],
  [12, "Mg", "Magnesium", 24.305, 3, 2, 3, 2, "alkaline-earth", 1.41, 0, "[Ne] 3s2"],
  [13, "Al", "Aluminium", 26.982, 3, 13, 3, 13, "post-transition", 1.21, 1, "[Ne] 3s2 3p1"],
  [14, "Si", "Silicon", 28.085, 3, 14, 3, 14, "metalloid", 1.11, 2, "[Ne] 3s2 3p2"],
  [15, "P", "Phosphorus", 30.974, 3, 15, 3, 15, "reactive-nonmetal", 1.07, 3, "[Ne] 3s2 3p3"],
  [16, "S", "Sulfur", 32.06, 3, 16, 3, 16, "reactive-nonmetal", 1.05, 2, "[Ne] 3s2 3p4"],
  [17, "Cl", "Chlorine", 35.45, 3, 17, 3, 17, "halogen", 1.02, 1, "[Ne] 3s2 3p5"],
  [18, "Ar", "Argon", 39.948, 3, 18, 3, 18, "noble-gas", 1.06, 0, "[Ne] 3s2 3p6"],
  [19, "K", "Potassium", 39.098, 4, 1, 4, 1, "alkali-metal", 2.03, 1, "[Ar] 4s1"],
  [20, "Ca", "Calcium", 40.078, 4, 2, 4, 2, "alkaline-earth", 1.76, 0, "[Ar] 4s2"],
  [21, "Sc", "Scandium", 44.956, 4, 3, 4, 3, "transition-metal", 1.7, 1, "[Ar] 3d1 4s2"],
  [22, "Ti", "Titanium", 47.867, 4, 4, 4, 4, "transition-metal", 1.6, 2, "[Ar] 3d2 4s2"],
  [23, "V", "Vanadium", 50.942, 4, 5, 4, 5, "transition-metal", 1.53, 3, "[Ar] 3d3 4s2"],
  [24, "Cr", "Chromium", 51.996, 4, 6, 4, 6, "transition-metal", 1.39, 6, "[Ar] 3d5 4s1"],
  [25, "Mn", "Manganese", 54.938, 4, 7, 4, 7, "transition-metal", 1.39, 5, "[Ar] 3d5 4s2"],
  [26, "Fe", "Iron", 55.845, 4, 8, 4, 8, "transition-metal", 1.32, 4, "[Ar] 3d6 4s2"],
  [27, "Co", "Cobalt", 58.933, 4, 9, 4, 9, "transition-metal", 1.26, 3, "[Ar] 3d7 4s2"],
  [28, "Ni", "Nickel", 58.693, 4, 10, 4, 10, "transition-metal", 1.24, 2, "[Ar] 3d8 4s2"],
  [29, "Cu", "Copper", 63.546, 4, 11, 4, 11, "transition-metal", 1.32, 1, "[Ar] 3d10 4s1"],
  [30, "Zn", "Zinc", 65.38, 4, 12, 4, 12, "transition-metal", 1.22, 0, "[Ar] 3d10 4s2"],
  [31, "Ga", "Gallium", 69.723, 4, 13, 4, 13, "post-transition", 1.22, 1, "[Ar] 3d10 4s2 4p1"],
  [32, "Ge", "Germanium", 72.63, 4, 14, 4, 14, "metalloid", 1.2, 2, "[Ar] 3d10 4s2 4p2"],
  [33, "As", "Arsenic", 74.922, 4, 15, 4, 15, "metalloid", 1.19, 3, "[Ar] 3d10 4s2 4p3"],
  [34, "Se", "Selenium", 78.971, 4, 16, 4, 16, "reactive-nonmetal", 1.2, 2, "[Ar] 3d10 4s2 4p4"],
  [35, "Br", "Bromine", 79.904, 4, 17, 4, 17, "halogen", 1.2, 1, "[Ar] 3d10 4s2 4p5"],
  [36, "Kr", "Krypton", 83.798, 4, 18, 4, 18, "noble-gas", 1.16, 0, "[Ar] 3d10 4s2 4p6"],
  [37, "Rb", "Rubidium", 85.468, 5, 1, 5, 1, "alkali-metal", 2.2, 1, "[Kr] 5s1"],
  [38, "Sr", "Strontium", 87.62, 5, 2, 5, 2, "alkaline-earth", 1.95, 0, "[Kr] 5s2"],
  [39, "Y", "Yttrium", 88.906, 5, 3, 5, 3, "transition-metal", 1.9, 1, "[Kr] 4d1 5s2"],
  [40, "Zr", "Zirconium", 91.224, 5, 4, 5, 4, "transition-metal", 1.75, 2, "[Kr] 4d2 5s2"],
  [41, "Nb", "Niobium", 92.906, 5, 5, 5, 5, "transition-metal", 1.64, 5, "[Kr] 4d4 5s1"],
  [42, "Mo", "Molybdenum", 95.95, 5, 6, 5, 6, "transition-metal", 1.54, 6, "[Kr] 4d5 5s1"],
  [43, "Tc", "Technetium", 98, 5, 7, 5, 7, "transition-metal", 1.47, 5, "[Kr] 4d5 5s2"],
  [44, "Ru", "Ruthenium", 101.07, 5, 8, 5, 8, "transition-metal", 1.46, 4, "[Kr] 4d7 5s1"],
  [45, "Rh", "Rhodium", 102.91, 5, 9, 5, 9, "transition-metal", 1.42, 3, "[Kr] 4d8 5s1"],
  [46, "Pd", "Palladium", 106.42, 5, 10, 5, 10, "transition-metal", 1.39, 0, "[Kr] 4d10"],
  [47, "Ag", "Silver", 107.87, 5, 11, 5, 11, "transition-metal", 1.45, 1, "[Kr] 4d10 5s1"],
  [48, "Cd", "Cadmium", 112.41, 5, 12, 5, 12, "transition-metal", 1.44, 0, "[Kr] 4d10 5s2"],
  [49, "In", "Indium", 114.82, 5, 13, 5, 13, "post-transition", 1.42, 1, "[Kr] 4d10 5s2 5p1"],
  [50, "Sn", "Tin", 118.71, 5, 14, 5, 14, "post-transition", 1.39, 2, "[Kr] 4d10 5s2 5p2"],
  [51, "Sb", "Antimony", 121.76, 5, 15, 5, 15, "metalloid", 1.39, 3, "[Kr] 4d10 5s2 5p3"],
  [52, "Te", "Tellurium", 127.6, 5, 16, 5, 16, "metalloid", 1.38, 2, "[Kr] 4d10 5s2 5p4"],
  [53, "I", "Iodine", 126.9, 5, 17, 5, 17, "halogen", 1.39, 1, "[Kr] 4d10 5s2 5p5"],
  [54, "Xe", "Xenon", 131.29, 5, 18, 5, 18, "noble-gas", 1.4, 0, "[Kr] 4d10 5s2 5p6"],
  [55, "Cs", "Cesium", 132.91, 6, 1, 6, 1, "alkali-metal", 2.44, 1, "[Xe] 6s1"],
  [56, "Ba", "Barium", 137.33, 6, 2, 6, 2, "alkaline-earth", 2.15, 0, "[Xe] 6s2"],
  [57, "La", "Lanthanum", 138.91, 6, 3, 9, 4, "lanthanide", 2.07, 1, "[Xe] 5d1 6s2"],
  [58, "Ce", "Cerium", 140.12, 6, 3, 9, 5, "lanthanide", 2.04, 2, "[Xe] 4f1 5d1 6s2"],
  [59, "Pr", "Praseodymium", 140.91, 6, 3, 9, 6, "lanthanide", 2.03, 3, "[Xe] 4f3 6s2"],
  [60, "Nd", "Neodymium", 144.24, 6, 3, 9, 7, "lanthanide", 2.01, 4, "[Xe] 4f4 6s2"],
  [61, "Pm", "Promethium", 145, 6, 3, 9, 8, "lanthanide", 1.99, 5, "[Xe] 4f5 6s2"],
  [62, "Sm", "Samarium", 150.36, 6, 3, 9, 9, "lanthanide", 1.98, 6, "[Xe] 4f6 6s2"],
  [63, "Eu", "Europium", 151.96, 6, 3, 9, 10, "lanthanide", 1.98, 7, "[Xe] 4f7 6s2"],
  [64, "Gd", "Gadolinium", 157.25, 6, 3, 9, 11, "lanthanide", 1.96, 8, "[Xe] 4f7 5d1 6s2"],
  [65, "Tb", "Terbium", 158.93, 6, 3, 9, 12, "lanthanide", 1.94, 5, "[Xe] 4f9 6s2"],
  [66, "Dy", "Dysprosium", 162.5, 6, 3, 9, 13, "lanthanide", 1.92, 4, "[Xe] 4f10 6s2"],
  [67, "Ho", "Holmium", 164.93, 6, 3, 9, 14, "lanthanide", 1.92, 3, "[Xe] 4f11 6s2"],
  [68, "Er", "Erbium", 167.26, 6, 3, 9, 15, "lanthanide", 1.89, 2, "[Xe] 4f12 6s2"],
  [69, "Tm", "Thulium", 168.93, 6, 3, 9, 16, "lanthanide", 1.9, 1, "[Xe] 4f13 6s2"],
  [70, "Yb", "Ytterbium", 173.05, 6, 3, 9, 17, "lanthanide", 1.87, 0, "[Xe] 4f14 6s2"],
  [71, "Lu", "Lutetium", 174.97, 6, 3, 9, 18, "lanthanide", 1.87, 1, "[Xe] 4f14 5d1 6s2"],
  [72, "Hf", "Hafnium", 178.49, 6, 4, 6, 4, "transition-metal", 1.75, 2, "[Xe] 4f14 5d2 6s2"],
  [73, "Ta", "Tantalum", 180.95, 6, 5, 6, 5, "transition-metal", 1.7, 3, "[Xe] 4f14 5d3 6s2"],
  [74, "W", "Tungsten", 183.84, 6, 6, 6, 6, "transition-metal", 1.62, 4, "[Xe] 4f14 5d4 6s2"],
  [75, "Re", "Rhenium", 186.21, 6, 7, 6, 7, "transition-metal", 1.51, 5, "[Xe] 4f14 5d5 6s2"],
  [76, "Os", "Osmium", 190.23, 6, 8, 6, 8, "transition-metal", 1.44, 4, "[Xe] 4f14 5d6 6s2"],
  [77, "Ir", "Iridium", 192.22, 6, 9, 6, 9, "transition-metal", 1.41, 3, "[Xe] 4f14 5d7 6s2"],
  [78, "Pt", "Platinum", 195.08, 6, 10, 6, 10, "transition-metal", 1.36, 2, "[Xe] 4f14 5d9 6s1"],
  [79, "Au", "Gold", 196.97, 6, 11, 6, 11, "transition-metal", 1.36, 1, "[Xe] 4f14 5d10 6s1"],
  [80, "Hg", "Mercury", 200.59, 6, 12, 6, 12, "transition-metal", 1.32, 0, "[Xe] 4f14 5d10 6s2"],
  [81, "Tl", "Thallium", 204.38, 6, 13, 6, 13, "post-transition", 1.45, 1, "[Xe] 4f14 5d10 6s2 6p1"],
  [82, "Pb", "Lead", 207.2, 6, 14, 6, 14, "post-transition", 1.46, 2, "[Xe] 4f14 5d10 6s2 6p2"],
  [83, "Bi", "Bismuth", 208.98, 6, 15, 6, 15, "post-transition", 1.48, 3, "[Xe] 4f14 5d10 6s2 6p3"],
  [84, "Po", "Polonium", 209, 6, 16, 6, 16, "post-transition", 1.4, 2, "[Xe] 4f14 5d10 6s2 6p4"],
  [85, "At", "Astatine", 210, 6, 17, 6, 17, "halogen", 1.5, 1, "[Xe] 4f14 5d10 6s2 6p5"],
  [86, "Rn", "Radon", 222, 6, 18, 6, 18, "noble-gas", 1.5, 0, "[Xe] 4f14 5d10 6s2 6p6"],
  [87, "Fr", "Francium", 223, 7, 1, 7, 1, "alkali-metal", 2.6, 1, "[Rn] 7s1"],
  [88, "Ra", "Radium", 226, 7, 2, 7, 2, "alkaline-earth", 2.21, 0, "[Rn] 7s2"],
  [89, "Ac", "Actinium", 227, 7, 3, 10, 4, "actinide", 2.15, 1, "[Rn] 6d1 7s2"],
  [90, "Th", "Thorium", 232.04, 7, 3, 10, 5, "actinide", 2.06, 2, "[Rn] 6d2 7s2"],
  [91, "Pa", "Protactinium", 231.04, 7, 3, 10, 6, "actinide", 2, 3, "[Rn] 5f2 6d1 7s2"],
  [92, "U", "Uranium", 238.03, 7, 3, 10, 7, "actinide", 1.96, 4, "[Rn] 5f3 6d1 7s2"],
  [93, "Np", "Neptunium", 237, 7, 3, 10, 8, "actinide", 1.9, 5, "[Rn] 5f4 6d1 7s2"],
  [94, "Pu", "Plutonium", 244, 7, 3, 10, 9, "actinide", 1.87, 6, "[Rn] 5f6 7s2"],
  [95, "Am", "Americium", 243, 7, 3, 10, 10, "actinide", 1.8, 7, "[Rn] 5f7 7s2"],
  [96, "Cm", "Curium", 247, 7, 3, 10, 11, "actinide", 1.69, 8, "[Rn] 5f7 6d1 7s2"],
  [97, "Bk", "Berkelium", 247, 7, 3, 10, 12, "actinide", 1.66, 5, "[Rn] 5f9 7s2"],
  [98, "Cf", "Californium", 251, 7, 3, 10, 13, "actinide", 1.68, 4, "[Rn] 5f10 7s2"],
  [99, "Es", "Einsteinium", 252, 7, 3, 10, 14, "actinide", 1.65, 3, "[Rn] 5f11 7s2"],
  [100, "Fm", "Fermium", 257, 7, 3, 10, 15, "actinide", 1.67, 2, "[Rn] 5f12 7s2"],
  [101, "Md", "Mendelevium", 258, 7, 3, 10, 16, "actinide", 1.73, 1, "[Rn] 5f13 7s2"],
  [102, "No", "Nobelium", 259, 7, 3, 10, 17, "actinide", 1.76, 0, "[Rn] 5f14 7s2"],
  [103, "Lr", "Lawrencium", 266, 7, 3, 10, 18, "actinide", 1.61, 1, "[Rn] 5f14 7s2 7p1"],
  [104, "Rf", "Rutherfordium", 267, 7, 4, 7, 4, "transition-metal", 1.57, 2, "[Rn] 5f14 6d2 7s2"],
  [105, "Db", "Dubnium", 268, 7, 5, 7, 5, "transition-metal", 1.49, 3, "[Rn] 5f14 6d3 7s2"],
  [106, "Sg", "Seaborgium", 269, 7, 6, 7, 6, "transition-metal", 1.43, 4, "[Rn] 5f14 6d4 7s2"],
  [107, "Bh", "Bohrium", 270, 7, 7, 7, 7, "transition-metal", 1.41, 5, "[Rn] 5f14 6d5 7s2"],
  [108, "Hs", "Hassium", 277, 7, 8, 7, 8, "transition-metal", 1.34, 4, "[Rn] 5f14 6d6 7s2"],
  [109, "Mt", "Meitnerium", 278, 7, 9, 7, 9, "transition-metal", 1.29, 3, "[Rn] 5f14 6d7 7s2"],
  [110, "Ds", "Darmstadtium", 281, 7, 10, 7, 10, "transition-metal", 1.28, 2, "[Rn] 5f14 6d8 7s2"],
  [111, "Rg", "Roentgenium", 282, 7, 11, 7, 11, "transition-metal", 1.21, 1, "[Rn] 5f14 6d9 7s2"],
  [112, "Cn", "Copernicium", 285, 7, 12, 7, 12, "transition-metal", 1.22, 0, "[Rn] 5f14 6d10 7s2"],
  [113, "Nh", "Nihonium", 286, 7, 13, 7, 13, "post-transition", 1.36, 1, "[Rn] 5f14 6d10 7s2 7p1"],
  [114, "Fl", "Flerovium", 289, 7, 14, 7, 14, "post-transition", 1.43, 2, "[Rn] 5f14 6d10 7s2 7p2"],
  [115, "Mc", "Moscovium", 290, 7, 15, 7, 15, "post-transition", 1.62, 3, "[Rn] 5f14 6d10 7s2 7p3"],
  [116, "Lv", "Livermorium", 293, 7, 16, 7, 16, "post-transition", 1.75, 2, "[Rn] 5f14 6d10 7s2 7p4"],
  [117, "Ts", "Tennessine", 294, 7, 17, 7, 17, "halogen", 1.65, 1, "[Rn] 5f14 6d10 7s2 7p5"],
  [118, "Og", "Oganesson", 294, 7, 18, 7, 18, "noble-gas", 1.57, 0, "[Rn] 5f14 6d10 7s2 7p6"]
];
function computeEcpCore(z, period, group) {
  if (z <= 36) return 0;
  if (period === 5) return 36;
  if (period === 6) {
    if (z <= 71) return z <= 56 ? 54 : 54 + (z - 57);
    return 68;
  }
  if (z <= 103) return z <= 88 ? 86 : 86 + (z - 89);
  return 100;
}
var ELEMENTS = RAW_ELEMENTS.map((row) => {
  const [z, symbol, name, mass, period, group, gridRow, gridCol, category, cov, twoS, valenceConfig] = row;
  const braggAng = z === 1 ? 0.35 : z <= 2 ? 0.35 : Math.max(0.55, Math.min(2.1, cov * 0.9));
  return {
    z,
    symbol,
    name,
    mass,
    period,
    group,
    gridRow,
    gridCol,
    category,
    covalentRadiusAng: cov,
    braggSlaterBohr: braggAng * ANG_TO_BOHR,
    cpkColor: SYMBOL_CPK_OVERRIDE[symbol] || CATEGORY_CPK[category],
    twoS,
    valenceConfig,
    ecpCoreElectrons: computeEcpCore(z, period, group)
  };
});
var BY_SYMBOL = /* @__PURE__ */ new Map();
var BY_Z = /* @__PURE__ */ new Map();
var BY_NAME = /* @__PURE__ */ new Map();
for (const el of ELEMENTS) {
  BY_SYMBOL.set(el.symbol, el);
  BY_SYMBOL.set(el.symbol.toLowerCase(), el);
  BY_Z.set(el.z, el);
  BY_NAME.set(el.name.toLowerCase(), el);
}
function getElementBySymbol(symbol) {
  const clean = symbol.trim();
  if (!clean) return null;
  return BY_SYMBOL.get(clean) || BY_SYMBOL.get(clean.toLowerCase()) || BY_NAME.get(clean.toLowerCase()) || null;
}
function getElementByZ(z) {
  return BY_Z.get(z) || null;
}
function defaultSpinForSystem(symbols, totalElectrons, explicitSpin) {
  if (typeof explicitSpin === "number" && Number.isInteger(explicitSpin) && explicitSpin >= 0) {
    return explicitSpin;
  }
  if (symbols.length === 1) {
    const rec = getElementBySymbol(symbols[0]);
    if (rec && (totalElectrons - rec.twoS) % 2 === 0 && totalElectrons >= rec.twoS) {
      return rec.twoS;
    }
  }
  if (symbols.length === 2 && symbols[0].toUpperCase() === "O" && symbols[1].toUpperCase() === "O" && totalElectrons % 2 === 0 && totalElectrons >= 2) {
    return 2;
  }
  return totalElectrons % 2 === 0 ? 0 : 1;
}
function buildElementFormula(elements, charge = 0) {
  const counts = /* @__PURE__ */ new Map();
  for (const el of elements) {
    counts.set(el, (counts.get(el) || 0) + 1);
  }
  const keys = Array.from(counts.keys()).sort((a, b) => {
    if (a === "C") return -1;
    if (b === "C") return 1;
    if (a === "H" && counts.has("C")) return -1;
    if (b === "H" && counts.has("C")) return 1;
    return a.localeCompare(b);
  });
  const SUB = ["\u2080", "\u2081", "\u2082", "\u2083", "\u2084", "\u2085", "\u2086", "\u2087", "\u2088", "\u2089"];
  const toSub = (n) => n <= 1 ? "" : String(n).split("").map((d) => SUB[Number(d)]).join("");
  let f = keys.map((k) => `${k}${toSub(counts.get(k) || 1)}`).join("");
  if (charge > 0) f += charge === 1 ? "\u207A" : `${charge}\u207A`;
  else if (charge < 0) f += charge === -1 ? "\u207B" : `${Math.abs(charge)}\u207B`;
  return f;
}

// src/quantum/constants.ts
var HA_TO_EV = 27.211386245988;
var ANG_TO_BOHR2 = 1.8897261246257702;
var DEBYE_PER_AU = 2.541746473;
var MOLECULES = {
  water: {
    id: "water",
    name: "Water",
    formula: "H\u2082O",
    smiles: "O",
    pointGroup: "C\u2082v",
    isSymmetricNonpolar: false,
    experimentalDipoleD: 1.85,
    keyFeature: "Oxygen lone pairs, bent polar geometry (104.5 deg)",
    xyz: `O  0.000  0.000  0.117
H  0.000  0.757 -0.469
H  0.000 -0.757 -0.469`
  },
  methane: {
    id: "methane",
    name: "Methane",
    formula: "CH\u2084",
    smiles: "C",
    pointGroup: "T_d",
    isSymmetricNonpolar: true,
    experimentalDipoleD: 0,
    keyFeature: "Tetrahedral symmetry enforces zero dipole moment",
    xyz: `C  0.000  0.000  0.000
H  0.629  0.629  0.629
H -0.629 -0.629  0.629
H -0.629  0.629 -0.629
H  0.629 -0.629 -0.629`
  },
  ethylene: {
    id: "ethylene",
    name: "Ethylene",
    formula: "C\u2082H\u2084",
    smiles: "C=C",
    pointGroup: "D\u2082h",
    isSymmetricNonpolar: true,
    experimentalDipoleD: 0,
    keyFeature: "Planar sp2 C=C pi bond (HOMO = pi, LUMO = pi*)",
    xyz: `C  0.000  0.000  0.667
C  0.000  0.000 -0.667
H  0.000  0.928  1.232
H  0.000 -0.928  1.232
H  0.000  0.928 -1.232
H  0.000 -0.928 -1.232`
  },
  formaldehyde: {
    id: "formaldehyde",
    name: "Formaldehyde",
    formula: "CH\u2082O",
    smiles: "C=O",
    pointGroup: "C\u2082v",
    isSymmetricNonpolar: false,
    experimentalDipoleD: 2.33,
    keyFeature: "Polar carbonyl C=O double bond (n -> pi* frontier)",
    xyz: `C  0.000  0.000  0.000
O  0.000  0.000  1.208
H  0.000  0.944 -0.547
H  0.000 -0.944 -0.547`
  },
  benzene: {
    id: "benzene",
    name: "Benzene",
    formula: "C\u2086H\u2086",
    smiles: "c1ccccc1",
    pointGroup: "D\u2086h",
    isSymmetricNonpolar: true,
    experimentalDipoleD: 0,
    keyFeature: "Delocalized aromatic pi sextet, degenerate frontier MOs",
    xyz: `C  0.000  0.000  1.396
C  1.209  0.000  0.698
C  1.209  0.000 -0.698
C  0.000  0.000 -1.396
C -1.209  0.000 -0.698
C -1.209  0.000  0.698
H  0.000  0.000  2.479
H  2.145  0.000  1.240
H  2.145  0.000 -1.240
H  0.000  0.000 -2.479
H -2.145  0.000 -1.240
H -2.145  0.000  1.240`
  },
  ammonia: {
    id: "ammonia",
    name: "Ammonia",
    formula: "NH\u2083",
    smiles: "N",
    pointGroup: "C\u2083v",
    isSymmetricNonpolar: false,
    experimentalDipoleD: 1.47,
    keyFeature: "Pyramidal sp3 nitrogen with lone-pair HOMO",
    xyz: `N  0.000  0.000  0.116
H  0.000  0.938 -0.270
H  0.812 -0.469 -0.270
H -0.812 -0.469 -0.270`
  },
  co2: {
    id: "co2",
    name: "Carbon Dioxide",
    formula: "CO\u2082",
    smiles: "O=C=O",
    pointGroup: "D_inf_h",
    isSymmetricNonpolar: true,
    experimentalDipoleD: 0,
    keyFeature: "Linear centrosymmetric double-bonded oxide (0 D dipole)",
    xyz: `C  0.000  0.000  0.000
O  0.000  0.000  1.162
O  0.000  0.000 -1.162`
  }
};
var BENCHMARK_MOLECULES = [
  "water",
  "methane",
  "ethylene",
  "formaldehyde",
  "benzene"
];
var SUPPORTED_MOLECULES = [
  "water",
  "methane",
  "ethylene",
  "formaldehyde",
  "benzene",
  "ammonia",
  "co2"
];
var SUPPORTED_METHODS = [
  {
    type: "HF",
    basis: "sto-3g",
    label: "HF / STO-3G",
    description: "Hartree-Fock (RHF/UHF) with minimal STO-3G contraction"
  },
  {
    type: "B3LYP",
    basis: "6-31g*",
    label: "B3LYP / 6-31G*",
    description: "Hybrid DFT (20% HF + B88/LYP/VWN5) with polarized split-valence basis"
  }
];
var UNSUPPORTED_NAMED_SYSTEMS = /* @__PURE__ */ new Set([
  "aspirin",
  "caffeine",
  "glucose",
  "ibuprofen",
  "penicillin",
  "taxol",
  "protein",
  "dna",
  "insulin"
]);
function makeAtomSpec(el, x, y, z) {
  return {
    element: el.symbol,
    atomicNumber: el.z,
    effectiveCharge: el.z - el.ecpCoreElectrons,
    ecpCoreElectrons: el.ecpCoreElectrons,
    braggSlaterBohr: el.braggSlaterBohr,
    covalentRadiusAng: el.covalentRadiusAng,
    coordsAng: [x, y, z],
    coordsBohr: [x * ANG_TO_BOHR2, y * ANG_TO_BOHR2, z * ANG_TO_BOHR2]
  };
}
function parseRawXyzLines(xyzText) {
  const rawLines = xyzText.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (rawLines.length === 0) {
    throw new Error("Empty XYZ geometry input.");
  }
  let dataLines = rawLines;
  if (rawLines.length >= 3 && /^\d+$/.test(rawLines[0])) {
    const declaredCount = Number(rawLines[0]);
    if (rawLines.length >= declaredCount + 2) {
      dataLines = rawLines.slice(2, 2 + declaredCount);
    }
  }
  if (dataLines.length > 25) {
    throw new Error(
      `Geometry contains ${dataLines.length} atoms (max 25 atoms per calculation for interactive SCF bounds).`
    );
  }
  const atoms = [];
  for (let i = 0; i < dataLines.length; i++) {
    const parts = dataLines[i].split(/\s+/);
    if (parts.length < 4) {
      throw new Error(
        `Invalid XYZ line ${i + 1}: "${dataLines[i]}". Expected "Symbol x y z" in Angstroms.`
      );
    }
    const el = getElementBySymbol(parts[0]);
    if (!el) {
      throw new Error(`Unknown chemical element "${parts[0]}" on line ${i + 1}. Supported: Z=1..118 (H through Og).`);
    }
    const x = Number(parts[1]);
    const y = Number(parts[2]);
    const z = Number(parts[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      throw new Error(`Non-finite Cartesian coordinates on line ${i + 1}.`);
    }
    atoms.push(makeAtomSpec(el, x, y, z));
  }
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const dx = atoms[i].coordsBohr[0] - atoms[j].coordsBohr[0];
      const dy = atoms[i].coordsBohr[1] - atoms[j].coordsBohr[1];
      const dz = atoms[i].coordsBohr[2] - atoms[j].coordsBohr[2];
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (r < 0.35) {
        throw new Error(
          `Atoms #${i + 1} (${atoms[i].element}) and #${j + 1} (${atoms[j].element}) overlap too closely (${r.toFixed(3)} Bohr).`
        );
      }
    }
  }
  return atoms;
}
function resolveSystemSpec(req) {
  const charge = typeof req.charge === "number" && Number.isInteger(req.charge) ? req.charge : 0;
  if (Math.abs(charge) > 6) {
    throw new Error(`Unsupported molecular charge ${charge}. Allowed range: -6 to +6.`);
  }
  let id = (req.molecule || req.element || req.name || "").trim();
  const idLower = id.toLowerCase();
  if (UNSUPPORTED_NAMED_SYSTEMS.has(idLower) && !req.xyz) {
    throw new Error(
      `Unsupported complex system "${id}". Provide explicit 3D XYZ coordinates (up to 25 atoms), use PubChem 3D lookup, select any of the 118 periodic table elements, or use a benchmark molecule.`
    );
  }
  let atoms;
  let name;
  let formula;
  let pointGroup;
  let isSymmetricNonpolar = false;
  let experimentalDipoleD = null;
  if (req.xyz && req.xyz.trim().length > 0) {
    atoms = parseRawXyzLines(req.xyz);
    const symbols = atoms.map((a) => a.element);
    formula = buildElementFormula(symbols, charge);
    name = (req.name || req.molecule || "").trim() || (atoms.length === 1 ? getElementBySymbol(atoms[0].element).name : formula);
    id = (req.molecule || "").trim().toLowerCase() || (atoms.length === 1 ? atoms[0].element.toLowerCase() : `custom_${formula}`);
    pointGroup = atoms.length === 1 ? "SO(3)" : atoms.length === 2 ? atoms[0].element === atoms[1].element ? "D_inf_h" : "C_inf_v" : "C1 / Custom";
    isSymmetricNonpolar = atoms.length === 1 || atoms.length === 2 && atoms[0].element === atoms[1].element;
  } else if (idLower && Object.prototype.hasOwnProperty.call(MOLECULES, idLower)) {
    const meta = MOLECULES[idLower];
    atoms = parseRawXyzLines(meta.xyz);
    id = meta.id;
    name = meta.name;
    formula = charge === 0 ? meta.formula : buildElementFormula(atoms.map((a) => a.element), charge);
    pointGroup = meta.pointGroup;
    isSymmetricNonpolar = charge === 0 ? meta.isSymmetricNonpolar : false;
    experimentalDipoleD = charge === 0 ? meta.experimentalDipoleD : null;
  } else {
    const singleEl = id === "HF" ? null : getElementBySymbol(id);
    if (singleEl) {
      atoms = [makeAtomSpec(singleEl, 0, 0, 0)];
      id = singleEl.symbol.toLowerCase();
      name = charge === 0 ? singleEl.name : `${singleEl.name} ion`;
      formula = buildElementFormula([singleEl.symbol], charge);
      pointGroup = "SO(3)";
      isSymmetricNonpolar = true;
      experimentalDipoleD = 0;
    } else if (/^([A-Z][a-z]?)2$/i.test(id)) {
      const sym = id.slice(0, -1);
      const el = getElementBySymbol(sym);
      if (!el) {
        throw new Error(`Unsupported molecule or element "${id}".`);
      }
      const bondAng = Math.max(0.74, Math.min(3.4, el.covalentRadiusAng * 1.85));
      const half = Number((bondAng / 2).toFixed(4));
      atoms = [makeAtomSpec(el, 0, 0, -half), makeAtomSpec(el, 0, 0, half)];
      id = `${el.symbol.toLowerCase()}2`;
      name = `${el.name} dimer (${el.symbol}2)`;
      formula = buildElementFormula([el.symbol, el.symbol], charge);
      pointGroup = "D_inf_h";
      isSymmetricNonpolar = true;
      experimentalDipoleD = 0;
    } else if (/^H([A-Z][a-z]?)$/i.test(id) || /^([A-Z][a-z]?)H$/i.test(id)) {
      const isHFirst = /^H([A-Z][a-z]?)$/i.test(id);
      const partnerSym = isHFirst ? id.slice(1) : id.slice(0, -1);
      const el = getElementBySymbol(partnerSym);
      if (!el || el.symbol === "H") {
        throw new Error(
          `Unsupported molecule "${id}". Supported: preset molecules (${SUPPORTED_MOLECULES.join(", ")}), any element symbol H..Og (Z=1..118), homonuclear diatomics (e.g. N2, O2, Cl2), binary hydrides/halides (e.g. HCl, HF, LiH), or custom XYZ coordinates.`
        );
      }
      const bondAng = Math.max(0.85, Math.min(2.6, el.covalentRadiusAng + 0.35));
      const hEl = getElementBySymbol("H");
      atoms = [makeAtomSpec(hEl, 0, 0, 0), makeAtomSpec(el, 0, 0, Number(bondAng.toFixed(4)))];
      id = isHFirst ? `h${el.symbol.toLowerCase()}` : `${el.symbol.toLowerCase()}h`;
      const displayPair = isHFirst ? `H${el.symbol}` : `${el.symbol}H`;
      name = `${el.name} ${isHFirst ? "halide/hydride" : "hydride"} (${displayPair})`;
      formula = charge === 0 ? displayPair : buildElementFormula(isHFirst ? ["H", el.symbol] : [el.symbol, "H"], charge);
      pointGroup = "C_inf_v";
      isSymmetricNonpolar = false;
    } else {
      throw new Error(
        `Unsupported molecule "${id || "(empty)"}". Supported: preset molecules (${SUPPORTED_MOLECULES.join(", ")}), any element Z=1..118 (H..Og), or custom XYZ coordinates.`
      );
    }
  }
  const totalNuclearElectrons = atoms.reduce((s, a) => s + a.atomicNumber, 0) - charge;
  const totalEffectiveElectrons = atoms.reduce((s, a) => s + a.effectiveCharge, 0) - charge;
  if (totalEffectiveElectrons < 1) {
    throw new Error(
      `Invalid electron count (${totalEffectiveElectrons}) for ${formula} with charge ${charge}. At least 1 valence electron is required.`
    );
  }
  const spin = defaultSpinForSystem(
    atoms.map((a) => a.element),
    totalEffectiveElectrons,
    req.spin
  );
  if (spin < 0 || spin > 12) {
    throw new Error(`Invalid spin value ${spin}. Expected integer 2S between 0 and 12.`);
  }
  if ((totalEffectiveElectrons - spin) % 2 !== 0 || totalEffectiveElectrons - spin < 0) {
    throw new Error(
      `Electron/spin parity mismatch: ${totalEffectiveElectrons} active electrons cannot form spin 2S=${spin} (multiplicity ${spin + 1}).`
    );
  }
  const usesEcp = atoms.some((a) => a.ecpCoreElectrons > 0);
  const geomSig = atoms.map((a) => `${a.element}@${a.coordsAng.map((c) => c.toFixed(4)).join(",")}`).join(";");
  return {
    id,
    name,
    formula,
    pointGroup,
    isSymmetricNonpolar,
    experimentalDipoleD,
    charge,
    spin,
    atoms,
    totalNuclearElectrons,
    totalEffectiveElectrons,
    usesEcp,
    cacheKey: `${id}|q=${charge}|s=${spin}|${geomSig}`
  };
}

// src/quantum/molden.ts
function serializeMolden(internal) {
  const {
    atoms,
    basis,
    isUnrestricted,
    moEnergiesHa,
    moOccupations,
    moCoeffs,
    moEnergiesBetaHa,
    moOccupationsBeta,
    moCoeffsBeta
  } = internal;
  const N = basis.length;
  const lines = [];
  lines.push("[Molden Format]");
  lines.push("[Atoms] Angs");
  atoms.forEach((atom, idx) => {
    const [x, y, z] = atom.coordsAng;
    lines.push(
      `${atom.element.padEnd(2)} ${String(idx + 1).padStart(3)} ${String(atom.effectiveCharge).padStart(3)} ${x.toFixed(8).padStart(14)} ${y.toFixed(8).padStart(14)} ${z.toFixed(8).padStart(14)}`
    );
  });
  lines.push("[GTO]");
  atoms.forEach((_, atomIdx) => {
    lines.push(`  ${atomIdx + 1} 0`);
    const atomBasis = basis.filter((b) => b.atomIndex === atomIdx);
    let i = 0;
    while (i < atomBasis.length) {
      const b = atomBasis[i];
      const label = b.shellType.toLowerCase();
      lines.push(` ${label}    ${b.primitives.length} 1.00`);
      for (const p of b.primitives) {
        lines.push(`  ${p.exponent.toExponential(8).padStart(16)}  ${p.coeff.toExponential(8).padStart(16)}`);
      }
      if (b.shellType === "S") i += 1;
      else if (b.shellType === "P") i += 3;
      else i += 6;
    }
    lines.push("");
  });
  lines.push("[MO]");
  for (let mo = 0; mo < N; mo++) {
    lines.push(` Sym= ${mo + 1}a`);
    lines.push(` Ene= ${moEnergiesHa[mo].toFixed(8)}`);
    lines.push(" Spin= Alpha");
    lines.push(` Occup= ${moOccupations[mo].toFixed(6)}`);
    for (let ao = 0; ao < N; ao++) {
      lines.push(`${String(ao + 1).padStart(4)}  ${moCoeffs[ao * N + mo].toFixed(8)}`);
    }
  }
  if (isUnrestricted && moEnergiesBetaHa && moOccupationsBeta && moCoeffsBeta) {
    for (let mo = 0; mo < N; mo++) {
      lines.push(` Sym= ${mo + 1}b`);
      lines.push(` Ene= ${moEnergiesBetaHa[mo].toFixed(8)}`);
      lines.push(" Spin= Beta");
      lines.push(` Occup= ${moOccupationsBeta[mo].toFixed(6)}`);
      for (let ao = 0; ao < N; ao++) {
        lines.push(`${String(ao + 1).padStart(4)}  ${moCoeffsBeta[ao * N + mo].toFixed(8)}`);
      }
    }
  }
  void ANG_TO_BOHR2;
  return lines.join("\n") + "\n";
}
function parseMolden(moldenText) {
  const lines = moldenText.split(/\r?\n/);
  let section = "";
  let atomsCount = 0;
  const moEnergiesHa = [];
  const moOccupations = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("[")) {
      const upper = line.toUpperCase();
      if (upper.startsWith("[ATOMS]")) section = "ATOMS";
      else if (upper.startsWith("[GTO]")) section = "GTO";
      else if (upper.startsWith("[MO]")) section = "MO";
      else section = "OTHER";
      continue;
    }
    if (section === "ATOMS") {
      const parts = line.split(/\s+/);
      if (parts.length >= 6) atomsCount += 1;
    } else if (section === "MO") {
      if (line.startsWith("Ene=")) {
        moEnergiesHa.push(Number(line.slice(4).trim()));
      } else if (line.startsWith("Occup=")) {
        moOccupations.push(Number(line.slice(6).trim()));
      }
    }
  }
  const totalElectrons = moOccupations.reduce((acc, v) => acc + v, 0);
  return {
    atomsCount,
    moEnergiesHa,
    moOccupations,
    totalElectrons
  };
}

// src/quantum/basis.ts
function doubleFactorial(n) {
  if (n <= 1) return 1;
  let res = 1;
  for (let k = n; k >= 2; k -= 2) res *= k;
  return res;
}
function primitiveNorm(alpha, lx, ly, lz) {
  const L = lx + ly + lz;
  const num = Math.pow(2 * alpha / Math.PI, 0.75) * Math.pow(4 * alpha, L / 2);
  const den = Math.sqrt(
    doubleFactorial(2 * lx - 1) * doubleFactorial(2 * ly - 1) * doubleFactorial(2 * lz - 1)
  );
  return num / den;
}
function normalizeContractedCoeffs(exponents, coeffs, lx, ly, lz) {
  const L = lx + ly + lz;
  let selfOverlap = 0;
  for (let i = 0; i < exponents.length; i++) {
    const ai = exponents[i];
    const ni = primitiveNorm(ai, lx, ly, lz);
    for (let j = 0; j < exponents.length; j++) {
      const aj = exponents[j];
      const nj = primitiveNorm(aj, lx, ly, lz);
      const p = ai + aj;
      const factor = doubleFactorial(2 * lx - 1) * doubleFactorial(2 * ly - 1) * doubleFactorial(2 * lz - 1) / Math.pow(2 * p, L) * Math.pow(Math.PI / p, 1.5);
      selfOverlap += coeffs[i] * coeffs[j] * ni * nj * factor;
    }
  }
  if (selfOverlap <= 1e-18) return coeffs;
  const invSqrt = 1 / Math.sqrt(selfOverlap);
  return coeffs.map((c) => Number((c * invSqrt).toFixed(8)));
}
var EXACT_BASIS_DATA = {
  "sto-3g": {
    H: [
      { shellType: "S", exponents: [3.42525091, 0.62391373, 0.1688554], coeffs: [0.15432897, 0.53532814, 0.44463454] }
    ],
    He: [
      { shellType: "S", exponents: [6.36242139, 1.158923, 0.31364979], coeffs: [0.15432897, 0.53532814, 0.44463454] }
    ],
    Li: [
      { shellType: "S", exponents: [16.119575, 2.9362007, 0.7946505], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: "SP", exponents: [0.6362897, 0.1478601, 0.0480887], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] }
    ],
    Be: [
      { shellType: "S", exponents: [30.167871, 5.4951153, 1.4871927], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: "SP", exponents: [1.3148331, 0.3055389, 0.0993707], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] }
    ],
    B: [
      { shellType: "S", exponents: [48.791113, 8.8873622, 2.405267], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: "SP", exponents: [2.2369561, 0.5198205, 0.1690618], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] }
    ],
    C: [
      { shellType: "S", exponents: [71.616837, 13.045096, 3.5305122], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: "SP", exponents: [2.9412494, 0.6834831, 0.2222899], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] }
    ],
    N: [
      { shellType: "S", exponents: [99.106169, 18.052312, 4.8856602], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: "SP", exponents: [3.7804559, 0.8784966, 0.2857144], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] }
    ],
    O: [
      { shellType: "S", exponents: [130.70932, 23.808861, 6.4436083], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: "SP", exponents: [5.0331513, 1.1695961, 0.380389], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] }
    ],
    F: [
      { shellType: "S", exponents: [166.67913, 30.360812, 8.2168207], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: "SP", exponents: [6.4648032, 1.5022812, 0.4885885], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] }
    ],
    Ne: [
      { shellType: "S", exponents: [207.01561, 37.708151, 10.205297], coeffs: [0.15432897, 0.53532814, 0.44463454] },
      { shellType: "SP", exponents: [8.0812708, 1.8779075, 0.6107475], coeffs: [-0.09996723, 0.39951283, 0.70011547], coeffsP: [0.15591627, 0.60768372, 0.39195739] }
    ]
  },
  "6-31g*": {
    H: [
      { shellType: "S", exponents: [18.731137, 2.8253937, 0.6401217], coeffs: [0.0334946, 0.23472695, 0.81375733] },
      { shellType: "S", exponents: [0.1612778], coeffs: [1] }
    ],
    He: [
      { shellType: "S", exponents: [38.421634, 5.77803, 1.241774], coeffs: [0.023766, 0.154679, 0.869854] },
      { shellType: "S", exponents: [0.383], coeffs: [1] }
    ],
    Li: [
      { shellType: "S", exponents: [642.41892, 96.798515, 22.091121, 6.2010703, 1.9351177, 0.6367358], coeffs: [21426e-7, 0.0162089, 0.0773156, 0.2457861, 0.470189, 0.3454708] },
      { shellType: "SP", exponents: [2.3249184, 0.63243035, 0.07905344], coeffs: [-0.2502418, 0.0728341, 1.0887518], coeffsP: [0.0689, 0.3164, 0.7443] },
      { shellType: "SP", exponents: [0.028565], coeffs: [1], coeffsP: [1] },
      { shellType: "D", exponents: [0.2], coeffs: [1] }
    ],
    Be: [
      { shellType: "S", exponents: [1267.07, 190.356, 43.2959, 12.1449, 3.80923, 1.26847], coeffs: [19446e-7, 0.0148351, 0.0720906, 0.2371542, 0.4691987, 0.3565202] },
      { shellType: "SP", exponents: [3.19646, 0.747813, 0.219966], coeffs: [-0.228629, -8568e-6, 1.07716], coeffsP: [0.065265, 0.289903, 0.766213] },
      { shellType: "SP", exponents: [0.064415], coeffs: [1], coeffsP: [1] },
      { shellType: "D", exponents: [0.4], coeffs: [1] }
    ],
    B: [
      { shellType: "S", exponents: [2068.83, 310.725, 70.6601, 19.8396, 6.26502, 2.11303], coeffs: [18725e-7, 0.0143252, 0.0700222, 0.2339792, 0.4682555, 0.3600001] },
      { shellType: "SP", exponents: [5.41711, 1.27997, 0.365279], coeffs: [-0.145683, -0.119069, 1.12438], coeffsP: [0.068089, 0.304646, 0.753615] },
      { shellType: "SP", exponents: [0.11284], coeffs: [1], coeffsP: [1] },
      { shellType: "D", exponents: [0.6], coeffs: [1] }
    ],
    C: [
      { shellType: "S", exponents: [3047.5249, 457.36951, 103.94869, 29.210155, 9.286663, 3.163927], coeffs: [18347e-7, 0.0140373, 0.0688426, 0.2321844, 0.4679413, 0.362312] },
      { shellType: "SP", exponents: [7.8682724, 1.8812885, 0.5442493], coeffs: [-0.1193324, -0.1608542, 1.1434564], coeffsP: [0.0689991, 0.316424, 0.7443083] },
      { shellType: "SP", exponents: [0.1687144], coeffs: [1], coeffsP: [1] },
      { shellType: "D", exponents: [0.8], coeffs: [1] }
    ],
    N: [
      { shellType: "S", exponents: [4173.5115, 627.45791, 142.90209, 40.234329, 12.820213, 4.390437], coeffs: [18348e-7, 0.0139946, 0.0685866, 0.2322409, 0.4690699, 0.3604552] },
      { shellType: "SP", exponents: [11.626362, 2.7162798, 0.7722184], coeffs: [-0.1149612, -0.1691175, 1.1458519], coeffsP: [0.0675797, 0.3239073, 0.7408951] },
      { shellType: "SP", exponents: [0.2120313], coeffs: [1], coeffsP: [1] },
      { shellType: "D", exponents: [0.8], coeffs: [1] }
    ],
    O: [
      { shellType: "S", exponents: [5484.6717, 825.23495, 188.04696, 52.9645, 16.89757, 5.7996353], coeffs: [18311e-7, 0.0139501, 0.0684451, 0.2327143, 0.4701929, 0.3585209] },
      { shellType: "SP", exponents: [15.539616, 3.5999336, 1.0137618], coeffs: [-0.1107775, -0.1480263, 1.130767], coeffsP: [0.0708743, 0.3397528, 0.7271586] },
      { shellType: "SP", exponents: [0.2700058], coeffs: [1], coeffsP: [1] },
      { shellType: "D", exponents: [0.8], coeffs: [1] }
    ],
    F: [
      { shellType: "S", exponents: [7001.713, 1051.366, 239.286, 67.3974, 21.52, 7.4031], coeffs: [18196e-7, 0.013916, 0.068405, 0.233186, 0.471267, 0.356619] },
      { shellType: "SP", exponents: [20.865, 4.8083, 1.3472], coeffs: [-0.1095, -0.1404, 1.1243], coeffsP: [0.0734, 0.3471, 0.7209] },
      { shellType: "SP", exponents: [0.3581], coeffs: [1], coeffsP: [1] },
      { shellType: "D", exponents: [0.8], coeffs: [1] }
    ],
    Ne: [
      { shellType: "S", exponents: [8764.4, 1317.4, 299.66, 84.336, 26.866, 9.1936], coeffs: [1809e-6, 0.01389, 0.06834, 0.2335, 0.4718, 0.3556] },
      { shellType: "SP", exponents: [26.809, 6.231, 1.751], coeffs: [-0.107, -0.136, 1.119], coeffsP: [0.075, 0.352, 0.716] },
      { shellType: "SP", exponents: [0.464], coeffs: [1], coeffsP: [1] },
      { shellType: "D", exponents: [0.8], coeffs: [1] }
    ]
  }
};
var STO3G_1S_EXP = [2.22766058, 0.405771156, 0.10981751];
var STO3G_1S_COEFF = [0.15432897, 0.53532814, 0.44463454];
var STO3G_2SP_EXP = [0.994203, 0.23103, 0.0751386];
var STO3G_2S_COEFF = [-0.09996723, 0.39951283, 0.70011547];
var STO3G_2P_COEFF = [0.15591627, 0.60768372, 0.39195739];
var STO3G_3SP_EXP = [0.583, 0.163, 0.056];
var STO3G_3S_COEFF = [-0.18, 0.38, 0.78];
var STO3G_3P_COEFF = [0.09, 0.56, 0.49];
var STO3G_3D_EXP = [2.45, 0.64, 0.2];
var STO3G_3D_COEFF = [0.21, 0.56, 0.41];
function generateUniversalElementShells(symbol, z, basisId) {
  const exact = EXACT_BASIS_DATA[basisId]?.[symbol];
  if (exact) return exact;
  const scaleExp = (base, zeta) => base.map((e) => Number((e * zeta * zeta).toFixed(6)));
  const el = getElementByZ(z);
  const shells = [];
  if (z <= 36) {
    const z1 = Math.max(0.85, z - 0.3);
    shells.push({ shellType: "S", exponents: scaleExp(STO3G_1S_EXP, z1), coeffs: STO3G_1S_COEFF });
    const z2 = Math.max(1.2, (z - 4.15) / 2);
    shells.push({
      shellType: "SP",
      exponents: scaleExp(STO3G_2SP_EXP, z2),
      coeffs: STO3G_2S_COEFF,
      coeffsP: STO3G_2P_COEFF
    });
    if (z <= 18) {
      const z3 = Math.max(0.7, (z - 11.25 + (z - 10) * 0.35) / 3);
      if (basisId === "sto-3g") {
        shells.push({
          shellType: "SP",
          exponents: scaleExp(STO3G_3SP_EXP, z3),
          coeffs: STO3G_3S_COEFF,
          coeffsP: STO3G_3P_COEFF
        });
      } else {
        const innerExp = scaleExp(STO3G_3SP_EXP, z3 * 1.15);
        shells.push({
          shellType: "SP",
          exponents: innerExp,
          coeffs: STO3G_3S_COEFF,
          coeffsP: STO3G_3P_COEFF
        });
        shells.push({
          shellType: "SP",
          exponents: [Number((innerExp[2] * 0.42).toFixed(5))],
          coeffs: [1],
          coeffsP: [1]
        });
        shells.push({
          shellType: "D",
          exponents: [Number(Math.max(0.18, Math.min(0.85, 0.14 + (z - 11) * 0.085)).toFixed(4))],
          coeffs: [1]
        });
      }
      return shells;
    }
    const z3core = (z - 11.25) / 3;
    shells.push({
      shellType: "SP",
      exponents: scaleExp(STO3G_3SP_EXP, z3core),
      coeffs: STO3G_3S_COEFF,
      coeffsP: STO3G_3P_COEFF
    });
    const nVal4 = z - 18;
    const z3d = Math.max(1.4, (z - 18 - 0.35 * Math.min(10, Math.max(0, nVal4 - 2))) / 3 + 1);
    const z4sp = Math.max(0.75, 0.85 + 0.14 * Math.max(0, nVal4 - 2));
    if (z >= 21 || basisId === "6-31g*") {
      const dExp = z >= 21 ? scaleExp(STO3G_3D_EXP, z3d * 0.55) : [0.22];
      const dCoeff = z >= 21 ? STO3G_3D_COEFF : [1];
      shells.push({ shellType: "D", exponents: dExp, coeffs: dCoeff });
    }
    if (basisId === "sto-3g") {
      shells.push({
        shellType: "SP",
        exponents: scaleExp(STO3G_3SP_EXP, z4sp * 0.72),
        coeffs: STO3G_3S_COEFF,
        coeffsP: STO3G_3P_COEFF
      });
    } else {
      const valExp = scaleExp(STO3G_3SP_EXP, z4sp * 0.82);
      shells.push({
        shellType: "SP",
        exponents: valExp,
        coeffs: STO3G_3S_COEFF,
        coeffsP: STO3G_3P_COEFF
      });
      shells.push({
        shellType: "SP",
        exponents: [Number((valExp[2] * 0.44).toFixed(5))],
        coeffs: [1],
        coeffsP: [1]
      });
    }
    return shells;
  }
  const zVal = Math.max(1, el.z - el.ecpCoreElectrons);
  const rFactor = Math.max(0.65, Math.min(2.1, 1.35 / el.covalentRadiusAng));
  const zScale = rFactor * (0.75 + 0.04 * zVal);
  shells.push({
    shellType: "S",
    exponents: scaleExp([1.95, 0.62, 0.21], zScale),
    coeffs: [0.22, 0.55, 0.38]
  });
  shells.push({
    shellType: "SP",
    exponents: scaleExp([1.05, 0.32, 0.095], zScale * 0.85),
    coeffs: STO3G_2S_COEFF,
    coeffsP: STO3G_2P_COEFF
  });
  shells.push({
    shellType: "D",
    exponents: scaleExp([1.65, 0.52, 0.17], zScale * 0.75),
    coeffs: STO3G_3D_COEFF
  });
  if (basisId === "6-31g*") {
    shells.push({
      shellType: "SP",
      exponents: [Number((0.048 * zScale * zScale).toFixed(5))],
      coeffs: [1],
      coeffsP: [1]
    });
    shells.push({
      shellType: "D",
      exponents: [Number((0.12 * zScale * zScale).toFixed(5))],
      coeffs: [1]
    });
  }
  return shells;
}
var P_ANGULARS = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1]
];
var D_ANGULARS = [
  [2, 0, 0],
  [0, 2, 0],
  [0, 0, 2],
  [1, 1, 0],
  [1, 0, 1],
  [0, 1, 1]
];
function buildBasis(atoms, basisId) {
  const basis = [];
  const shells = [];
  let nelectron = 0;
  atoms.forEach((atom, atomIndex) => {
    nelectron += atom.effectiveCharge;
    const defs = generateUniversalElementShells(atom.element, atom.atomicNumber, basisId);
    for (const def of defs) {
      if (def.shellType === "S") {
        const coeffs = normalizeContractedCoeffs(def.exponents, def.coeffs, 0, 0, 0);
        const idx = basis.length;
        basis.push({
          index: idx,
          atomIndex,
          element: atom.element,
          shellType: "S",
          angular: [0, 0, 0],
          center: atom.coordsBohr,
          primitives: def.exponents.map((exp, k) => ({
            exponent: exp,
            coeff: coeffs[k],
            normCoeff: coeffs[k] * primitiveNorm(exp, 0, 0, 0)
          }))
        });
        shells.push({
          atomIndex,
          shellType: "S",
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffs,
          basisIndices: [idx]
        });
      } else if (def.shellType === "SP") {
        const coeffsS = normalizeContractedCoeffs(def.exponents, def.coeffs, 0, 0, 0);
        const sIdx = basis.length;
        basis.push({
          index: sIdx,
          atomIndex,
          element: atom.element,
          shellType: "S",
          angular: [0, 0, 0],
          center: atom.coordsBohr,
          primitives: def.exponents.map((exp, k) => ({
            exponent: exp,
            coeff: coeffsS[k],
            normCoeff: coeffsS[k] * primitiveNorm(exp, 0, 0, 0)
          }))
        });
        shells.push({
          atomIndex,
          shellType: "S",
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffsS,
          basisIndices: [sIdx]
        });
        const coeffsP = normalizeContractedCoeffs(def.exponents, def.coeffsP, 1, 0, 0);
        const pIndices = [];
        for (const ang of P_ANGULARS) {
          const pIdx = basis.length;
          pIndices.push(pIdx);
          basis.push({
            index: pIdx,
            atomIndex,
            element: atom.element,
            shellType: "P",
            angular: ang,
            center: atom.coordsBohr,
            primitives: def.exponents.map((exp, k) => ({
              exponent: exp,
              coeff: coeffsP[k],
              normCoeff: coeffsP[k] * primitiveNorm(exp, ang[0], ang[1], ang[2])
            }))
          });
        }
        shells.push({
          atomIndex,
          shellType: "P",
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffsP,
          basisIndices: pIndices
        });
      } else if (def.shellType === "P") {
        const coeffsP = normalizeContractedCoeffs(def.exponents, def.coeffs, 1, 0, 0);
        const pIndices = [];
        for (const ang of P_ANGULARS) {
          const pIdx = basis.length;
          pIndices.push(pIdx);
          basis.push({
            index: pIdx,
            atomIndex,
            element: atom.element,
            shellType: "P",
            angular: ang,
            center: atom.coordsBohr,
            primitives: def.exponents.map((exp, k) => ({
              exponent: exp,
              coeff: coeffsP[k],
              normCoeff: coeffsP[k] * primitiveNorm(exp, ang[0], ang[1], ang[2])
            }))
          });
        }
        shells.push({
          atomIndex,
          shellType: "P",
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffsP,
          basisIndices: pIndices
        });
      } else if (def.shellType === "D") {
        const coeffsD = normalizeContractedCoeffs(def.exponents, def.coeffs, 2, 0, 0);
        const dIndices = [];
        for (const ang of D_ANGULARS) {
          const dIdx = basis.length;
          dIndices.push(dIdx);
          basis.push({
            index: dIdx,
            atomIndex,
            element: atom.element,
            shellType: "D",
            angular: ang,
            center: atom.coordsBohr,
            primitives: def.exponents.map((exp, k) => ({
              exponent: exp,
              coeff: coeffsD[k],
              normCoeff: coeffsD[k] * primitiveNorm(exp, ang[0], ang[1], ang[2])
            }))
          });
        }
        shells.push({
          atomIndex,
          shellType: "D",
          center: atom.coordsBohr,
          exponents: def.exponents,
          rawCoeffs: coeffsD,
          basisIndices: dIndices
        });
      }
    }
  });
  return { basis, shells, nelectron };
}

// src/quantum/integrals.ts
var BOYS_MAX_M = 12;
var BOYS_TAYLOR_ORDER = 7;
var BOYS_STEP = 0.1;
var BOYS_N_BINS = 320;
var BOYS_TABLE = new Float64Array(BOYS_N_BINS * (BOYS_MAX_M + BOYS_TAYLOR_ORDER + 1));
function boysExact(m, T) {
  if (T < 1e-12) return 1 / (2 * m + 1);
  if (T < 35) {
    let term = 1 / (2 * m + 1);
    let sum = term;
    for (let k = 1; k < 70; k++) {
      term *= 2 * T / (2 * m + 2 * k + 1);
      sum += term;
      if (term < 1e-16 * sum) break;
    }
    return Math.exp(-T) * sum;
  }
  let f = 0.5 * Math.sqrt(Math.PI / T);
  for (let k = 1; k <= m; k++) f = (2 * k - 1) * f / (2 * T);
  return f;
}
var BOYS_ROW_LEN = BOYS_MAX_M + BOYS_TAYLOR_ORDER + 1;
for (let b = 0; b < BOYS_N_BINS; b++) {
  const T0 = b * BOYS_STEP;
  const off = b * BOYS_ROW_LEN;
  for (let m = 0; m < BOYS_ROW_LEN; m++) {
    BOYS_TABLE[off + m] = boysExact(m, T0);
  }
}
function boys(m, T) {
  if (T < 1e-12) return 1 / (2 * m + 1);
  if (T < 31.9) {
    const bin = Math.round(T * 10);
    const d = T - bin * BOYS_STEP;
    const off = bin * BOYS_ROW_LEN + m;
    const md = -d;
    return BOYS_TABLE[off] + md * (BOYS_TABLE[off + 1] + md * 0.5 * (BOYS_TABLE[off + 2] + md / 3 * (BOYS_TABLE[off + 3] + md / 4 * (BOYS_TABLE[off + 4] + md / 5 * (BOYS_TABLE[off + 5] + md / 6 * BOYS_TABLE[off + 6])))));
  }
  let f = 0.5 * Math.sqrt(Math.PI / T);
  for (let k = 1; k <= m; k++) f = (2 * k - 1) * f / (2 * T);
  return f;
}
function fillBoysArray(nMax, T, out, neg2p) {
  if (T < 1e-12) {
    let factor2 = 1;
    for (let n = 0; n <= nMax; n++) {
      out[n] = factor2 / (2 * n + 1);
      factor2 *= neg2p;
    }
    return;
  }
  if (T < 31.9) {
    const bin = Math.round(T * 10);
    const md = -(T - bin * BOYS_STEP);
    const base = bin * BOYS_ROW_LEN;
    let factor2 = 1;
    for (let n = 0; n <= nMax; n++) {
      const off = base + n;
      const fn = BOYS_TABLE[off] + md * (BOYS_TABLE[off + 1] + md * 0.5 * (BOYS_TABLE[off + 2] + md / 3 * (BOYS_TABLE[off + 3] + md / 4 * (BOYS_TABLE[off + 4] + md / 5 * (BOYS_TABLE[off + 5] + md / 6 * BOYS_TABLE[off + 6])))));
      out[n] = factor2 * fn;
      factor2 *= neg2p;
    }
    return;
  }
  let f = 0.5 * Math.sqrt(Math.PI / T);
  const inv2T = 0.5 / T;
  out[0] = f;
  let factor = neg2p;
  for (let n = 1; n <= nMax; n++) {
    f *= (2 * n - 1) * inv2T;
    out[n] = factor * f;
    factor *= neg2p;
  }
}
function hermiteE(i, j, t, PAx, PBx, oneOver2p) {
  if (t < 0 || t > i + j) return 0;
  if (i === 0 && j === 0) return t === 0 ? 1 : 0;
  if (j === 0) {
    return oneOver2p * hermiteE(i - 1, 0, t - 1, PAx, PBx, oneOver2p) + PAx * hermiteE(i - 1, 0, t, PAx, PBx, oneOver2p) + (t + 1) * hermiteE(i - 1, 0, t + 1, PAx, PBx, oneOver2p);
  }
  return oneOver2p * hermiteE(i, j - 1, t - 1, PAx, PBx, oneOver2p) + PBx * hermiteE(i, j - 1, t, PAx, PBx, oneOver2p) + (t + 1) * hermiteE(i, j - 1, t + 1, PAx, PBx, oneOver2p);
}
function buildEArray(iMax, jMax, PAx, PBx, oneOver2p) {
  const maxT = iMax + jMax;
  const arr = new Float64Array(maxT + 1);
  for (let t = 0; t <= maxT; t++) {
    arr[t] = hermiteE(iMax, jMax, t, PAx, PBx, oneOver2p);
  }
  return arr;
}
var R_SCRATCH = new Float64Array(2048);
function fillRTable(tMax, uMax, vMax, p, PCx, PCy, PCz) {
  const nMax = tMax + uMax + vMax;
  const strideV = nMax + 1;
  const strideU = (vMax + 1) * strideV;
  const strideT = (uMax + 1) * strideU;
  const T = p * (PCx * PCx + PCy * PCy + PCz * PCz);
  fillBoysArray(nMax, T, R_SCRATCH, -2 * p);
  for (let t = 0; t <= tMax; t++) {
    for (let u = 0; u <= uMax; u++) {
      for (let v = 0; v <= vMax; v++) {
        if (t === 0 && u === 0 && v === 0) continue;
        const limitN = nMax - (t + u + v);
        const baseIdx = t * strideT + u * strideU + v * strideV;
        if (t > 0) {
          const m1 = (t - 1) * strideT + u * strideU + v * strideV + 1;
          const m2 = t > 1 ? (t - 2) * strideT + u * strideU + v * strideV + 1 : 0;
          for (let n = 0; n <= limitN; n++) {
            R_SCRATCH[baseIdx + n] = PCx * R_SCRATCH[m1 + n] + (t > 1 ? (t - 1) * R_SCRATCH[m2 + n] : 0);
          }
        } else if (u > 0) {
          const m1 = (u - 1) * strideU + v * strideV + 1;
          const m2 = u > 1 ? (u - 2) * strideU + v * strideV + 1 : 0;
          for (let n = 0; n <= limitN; n++) {
            R_SCRATCH[baseIdx + n] = PCy * R_SCRATCH[m1 + n] + (u > 1 ? (u - 1) * R_SCRATCH[m2 + n] : 0);
          }
        } else {
          const m1 = (v - 1) * strideV + 1;
          const m2 = v > 1 ? (v - 2) * strideV + 1 : 0;
          for (let n = 0; n <= limitN; n++) {
            R_SCRATCH[baseIdx + n] = PCz * R_SCRATCH[m1 + n] + (v > 1 ? (v - 1) * R_SCRATCH[m2 + n] : 0);
          }
        }
      }
    }
  }
  return { strideT, strideU, strideV };
}
function overlap1D(i, j, PAx, PBx, p) {
  return hermiteE(i, j, 0, PAx, PBx, 0.5 / p) * Math.sqrt(Math.PI / p);
}
function overlapPrim(a, b, alpha, beta, A, B) {
  const p = alpha + beta;
  const mu = alpha * beta / p;
  const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
  const K = Math.exp(-mu * (dx * dx + dy * dy + dz * dz));
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  return K * overlap1D(a[0], b[0], Px - A[0], Px - B[0], p) * overlap1D(a[1], b[1], Py - A[1], Py - B[1], p) * overlap1D(a[2], b[2], Pz - A[2], Pz - B[2], p);
}
function kineticPrim(a, b, alpha, beta, A, B) {
  const p = alpha + beta;
  const mu = alpha * beta / p;
  const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
  const K = Math.exp(-mu * (dx * dx + dy * dy + dz * dz));
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  const PAx = Px - A[0], PBx = Px - B[0];
  const PAy = Py - A[1], PBy = Py - B[1];
  const PAz = Pz - A[2], PBz = Pz - B[2];
  const Sx = overlap1D(a[0], b[0], PAx, PBx, p);
  const Sy = overlap1D(a[1], b[1], PAy, PBy, p);
  const Sz = overlap1D(a[2], b[2], PAz, PBz, p);
  const term1D = (i, j, PAc, PBc) => {
    let t = beta * (2 * j + 1) * overlap1D(i, j, PAc, PBc, p);
    t -= 2 * beta * beta * overlap1D(i, j + 2, PAc, PBc, p);
    if (j >= 2) t -= 0.5 * j * (j - 1) * overlap1D(i, j - 2, PAc, PBc, p);
    return t;
  };
  return K * (term1D(a[0], b[0], PAx, PBx) * Sy * Sz + Sx * term1D(a[1], b[1], PAy, PBy) * Sz + Sx * Sy * term1D(a[2], b[2], PAz, PBz));
}
function nuclearPrim(a, b, alpha, beta, A, B, C) {
  const p = alpha + beta;
  const mu = alpha * beta / p;
  const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
  const K = Math.exp(-mu * (dx * dx + dy * dy + dz * dz));
  if (K < 1e-15) return 0;
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  const oneOver2p = 0.5 / p;
  const Ex = buildEArray(a[0], b[0], Px - A[0], Px - B[0], oneOver2p);
  const Ey = buildEArray(a[1], b[1], Py - A[1], Py - B[1], oneOver2p);
  const Ez = buildEArray(a[2], b[2], Pz - A[2], Pz - B[2], oneOver2p);
  const tMax = a[0] + b[0], uMax = a[1] + b[1], vMax = a[2] + b[2];
  const { strideT, strideU, strideV } = fillRTable(tMax, uMax, vMax, p, Px - C[0], Py - C[1], Pz - C[2]);
  let val = 0;
  for (let t = 0; t <= tMax; t++) {
    for (let u = 0; u <= uMax; u++) {
      for (let v = 0; v <= vMax; v++) {
        val += Ex[t] * Ey[u] * Ez[v] * R_SCRATCH[t * strideT + u * strideU + v * strideV];
      }
    }
  }
  return 2 * Math.PI / p * K * val;
}
function dipolePrim(a, b, alpha, beta, A, B) {
  const p = alpha + beta;
  const mu = alpha * beta / p;
  const dx = A[0] - B[0], dy = A[1] - B[1], dz = A[2] - B[2];
  const K = Math.exp(-mu * (dx * dx + dy * dy + dz * dz));
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  const Sx = overlap1D(a[0], b[0], Px - A[0], Px - B[0], p);
  const Sy = overlap1D(a[1], b[1], Py - A[1], Py - B[1], p);
  const Sz = overlap1D(a[2], b[2], Pz - A[2], Pz - B[2], p);
  const Xx = overlap1D(a[0], b[0] + 1, Px - A[0], Px - B[0], p) + B[0] * Sx;
  const Yy = overlap1D(a[1], b[1] + 1, Py - A[1], Py - B[1], p) + B[1] * Sy;
  const Zz = overlap1D(a[2], b[2] + 1, Pz - A[2], Pz - B[2], p) + B[2] * Sz;
  return [K * Xx * Sy * Sz, K * Sx * Yy * Sz, K * Sx * Sy * Zz];
}
function gaussianCorePrim(a, b, alpha, beta, A, B, C, gammaCore) {
  const p = alpha + beta;
  const q = p + gammaCore;
  const mu = alpha * beta / p;
  const dxAB = A[0] - B[0], dyAB = A[1] - B[1], dzAB = A[2] - B[2];
  const Px = (alpha * A[0] + beta * B[0]) / p;
  const Py = (alpha * A[1] + beta * B[1]) / p;
  const Pz = (alpha * A[2] + beta * B[2]) / p;
  const dxPC = Px - C[0], dyPC = Py - C[1], dzPC = Pz - C[2];
  const K = Math.exp(-mu * (dxAB * dxAB + dyAB * dyAB + dzAB * dzAB) - p * gammaCore / q * (dxPC * dxPC + dyPC * dyPC + dzPC * dzPC));
  if (K < 1e-16) return 0;
  const Qx = (p * Px + gammaCore * C[0]) / q;
  const Qy = (p * Py + gammaCore * C[1]) / q;
  const Qz = (p * Pz + gammaCore * C[2]) / q;
  return K * overlap1D(a[0], b[0], Qx - A[0], Qx - B[0], q) * overlap1D(a[1], b[1], Qy - A[1], Qy - B[1], q) * overlap1D(a[2], b[2], Qz - A[2], Qz - B[2], q);
}
function computeOneElectronIntegrals(basis, atoms) {
  const N = basis.length;
  const S = new Float64Array(N * N);
  const T = new Float64Array(N * N);
  const V = new Float64Array(N * N);
  const Dx = new Float64Array(N * N);
  const Dy = new Float64Array(N * N);
  const Dz = new Float64Array(N * N);
  for (let i = 0; i < N; i++) {
    const bi = basis[i];
    for (let j = i; j < N; j++) {
      const bj = basis[j];
      let sij = 0, tij = 0, vij = 0, dx = 0, dy = 0, dz = 0;
      for (const pi of bi.primitives) {
        for (const pj of bj.primitives) {
          const w = pi.normCoeff * pj.normCoeff;
          sij += w * overlapPrim(bi.angular, bj.angular, pi.exponent, pj.exponent, bi.center, bj.center);
          tij += w * kineticPrim(bi.angular, bj.angular, pi.exponent, pj.exponent, bi.center, bj.center);
          const dip = dipolePrim(bi.angular, bj.angular, pi.exponent, pj.exponent, bi.center, bj.center);
          dx += w * dip[0];
          dy += w * dip[1];
          dz += w * dip[2];
          for (const atom of atoms) {
            vij -= w * atom.effectiveCharge * nuclearPrim(bi.angular, bj.angular, pi.exponent, pj.exponent, bi.center, bj.center, atom.coordsBohr);
            if (atom.ecpCoreElectrons > 0) {
              const rCore = Math.max(0.55, atom.covalentRadiusAng * 0.8);
              const gammaCore = 1.6 / (rCore * rCore);
              const aCore = 0.85 * Math.sqrt(atom.effectiveCharge) * gammaCore;
              vij += w * aCore * gaussianCorePrim(
                bi.angular,
                bj.angular,
                pi.exponent,
                pj.exponent,
                bi.center,
                bj.center,
                atom.coordsBohr,
                gammaCore
              );
            }
          }
        }
      }
      S[i * N + j] = S[j * N + i] = sij;
      T[i * N + j] = T[j * N + i] = tij;
      V[i * N + j] = V[j * N + i] = vij;
      Dx[i * N + j] = Dx[j * N + i] = dx;
      Dy[i * N + j] = Dy[j * N + i] = dy;
      Dz[i * N + j] = Dz[j * N + i] = dz;
    }
  }
  let nuclearRepulsion = 0;
  for (let a = 0; a < atoms.length; a++) {
    for (let b = a + 1; b < atoms.length; b++) {
      const dx = atoms[a].coordsBohr[0] - atoms[b].coordsBohr[0];
      const dy = atoms[a].coordsBohr[1] - atoms[b].coordsBohr[1];
      const dz = atoms[a].coordsBohr[2] - atoms[b].coordsBohr[2];
      const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
      nuclearRepulsion += atoms[a].effectiveCharge * atoms[b].effectiveCharge / r;
    }
  }
  return { S, T, V, Dx, Dy, Dz, nuclearRepulsion };
}
var TWO_PI_25 = 2 * Math.pow(Math.PI, 2.5);
function evalPairQuartet(pairAB, pairCD) {
  const primsAB = pairAB.prims;
  const primsCD = pairCD.prims;
  const lenAB = primsAB.length;
  const lenCD = primsCD.length;
  if (pairAB.isPureSS && pairCD.isPureSS) {
    let sum = 0;
    for (let a = 0; a < lenAB; a++) {
      const pAB = primsAB[a];
      for (let c = 0; c < lenCD; c++) {
        const pCD = primsCD[c];
        const pq = pAB.p * pCD.p;
        const pPlusQ = pAB.p + pCD.p;
        const dx = pAB.Px - pCD.Px;
        const dy = pAB.Py - pCD.Py;
        const dz = pAB.Pz - pCD.Pz;
        const T = pq / pPlusQ * (dx * dx + dy * dy + dz * dz);
        sum += pAB.weightK * pCD.weightK / (pq * Math.sqrt(pPlusQ)) * boys(0, T);
      }
    }
    return TWO_PI_25 * sum;
  }
  const rT = pairAB.tMax + pairCD.tMax;
  const rU = pairAB.uMax + pairCD.uMax;
  const rV = pairAB.vMax + pairCD.vMax;
  let total = 0;
  for (let a = 0; a < lenAB; a++) {
    const pAB = primsAB[a];
    const termsAB = pAB.terms;
    const nAB = termsAB.length;
    if (nAB === 0) continue;
    for (let c = 0; c < lenCD; c++) {
      const pCD = primsCD[c];
      const termsCD = pCD.terms;
      const nCD = termsCD.length;
      if (nCD === 0) continue;
      const pq = pAB.p * pCD.p;
      const pPlusQ = pAB.p + pCD.p;
      const pre = pAB.weightK * pCD.weightK / (pq * Math.sqrt(pPlusQ));
      if (Math.abs(pre) < 1e-13) continue;
      const rho = pq / pPlusQ;
      const { strideT, strideU, strideV } = fillRTable(
        rT,
        rU,
        rV,
        rho,
        pAB.Px - pCD.Px,
        pAB.Py - pCD.Py,
        pAB.Pz - pCD.Pz
      );
      let val = 0;
      for (let ia = 0; ia < nAB; ia++) {
        const ta = termsAB[ia];
        const cA = ta.coeff;
        for (let ic = 0; ic < nCD; ic++) {
          const tc = termsCD[ic];
          const sign = tc.t + tc.u + tc.v & 1 ? -1 : 1;
          val += sign * cA * tc.coeff * R_SCRATCH[(ta.t + tc.t) * strideT + (ta.u + tc.u) * strideU + (ta.v + tc.v) * strideV];
        }
      }
      total += pre * val;
    }
  }
  return TWO_PI_25 * total;
}
function computeSparseTwoElectronIntegrals(basis, thresh = 1e-7) {
  const N = basis.length;
  const pairs = [];
  for (let i = 0; i < N; i++) {
    const bi = basis[i];
    for (let j = 0; j <= i; j++) {
      const bj = basis[j];
      const dx = bi.center[0] - bj.center[0];
      const dy = bi.center[1] - bj.center[1];
      const dz = bi.center[2] - bj.center[2];
      const r2 = dx * dx + dy * dy + dz * dz;
      const tMax = bi.angular[0] + bj.angular[0];
      const uMax = bi.angular[1] + bj.angular[1];
      const vMax = bi.angular[2] + bj.angular[2];
      const isPureSS = tMax === 0 && uMax === 0 && vMax === 0;
      const prims = [];
      for (const pi of bi.primitives) {
        for (const pj of bj.primitives) {
          const p = pi.exponent + pj.exponent;
          const mu = pi.exponent * pj.exponent / p;
          const K = Math.exp(-mu * r2);
          const weightK = pi.normCoeff * pj.normCoeff * K;
          if (Math.abs(weightK) < 1e-13) continue;
          const Px = (pi.exponent * bi.center[0] + pj.exponent * bj.center[0]) / p;
          const Py = (pi.exponent * bi.center[1] + pj.exponent * bj.center[1]) / p;
          const Pz = (pi.exponent * bi.center[2] + pj.exponent * bj.center[2]) / p;
          const oneOver2p = 0.5 / p;
          const terms = [];
          if (isPureSS) {
            terms.push({ t: 0, u: 0, v: 0, coeff: 1 });
          } else {
            const Ex = buildEArray(bi.angular[0], bj.angular[0], Px - bi.center[0], Px - bj.center[0], oneOver2p);
            const Ey = buildEArray(bi.angular[1], bj.angular[1], Py - bi.center[1], Py - bj.center[1], oneOver2p);
            const Ez = buildEArray(bi.angular[2], bj.angular[2], Pz - bi.center[2], Pz - bj.center[2], oneOver2p);
            for (let t = 0; t <= tMax; t++) {
              if (Math.abs(Ex[t]) < 1e-14) continue;
              for (let u = 0; u <= uMax; u++) {
                const exy = Ex[t] * Ey[u];
                if (Math.abs(exy) < 1e-14) continue;
                for (let v = 0; v <= vMax; v++) {
                  const coeff = exy * Ez[v];
                  if (Math.abs(coeff) >= 1e-14) {
                    terms.push({ t, u, v, coeff });
                  }
                }
              }
            }
          }
          prims.push({
            p,
            Px,
            Py,
            Pz,
            weightK,
            maxAbsWeight: Math.abs(weightK),
            terms
          });
        }
      }
      if (prims.length === 0) continue;
      const pair = {
        i,
        j,
        tMax,
        uMax,
        vMax,
        isPureSS,
        prims,
        schwarz: 0
      };
      const diag = evalPairQuartet(pair, pair);
      pair.schwarz = diag > 0 ? Math.sqrt(diag) : 0;
      if (pair.schwarz >= 1e-8) {
        pairs.push(pair);
      }
    }
  }
  let cap = Math.max(4096, pairs.length * 16);
  let iArr = new Uint16Array(cap);
  let jArr = new Uint16Array(cap);
  let kArr = new Uint16Array(cap);
  let lArr = new Uint16Array(cap);
  let valArr = new Float64Array(cap);
  let count = 0;
  const pushEri = (i, j, k, l, val) => {
    if (count === cap) {
      const newCap = cap * 2;
      const ni = new Uint16Array(newCap);
      ni.set(iArr);
      iArr = ni;
      const nj = new Uint16Array(newCap);
      nj.set(jArr);
      jArr = nj;
      const nk = new Uint16Array(newCap);
      nk.set(kArr);
      kArr = nk;
      const nl = new Uint16Array(newCap);
      nl.set(lArr);
      lArr = nl;
      const nv = new Float64Array(newCap);
      nv.set(valArr);
      valArr = nv;
      cap = newCap;
    }
    iArr[count] = i;
    jArr[count] = j;
    kArr[count] = k;
    lArr[count] = l;
    valArr[count] = val;
    count++;
  };
  for (let a = 0; a < pairs.length; a++) {
    const pAB = pairs[a];
    const sAB = pAB.schwarz;
    for (let b = 0; b <= a; b++) {
      const pCD = pairs[b];
      if (sAB * pCD.schwarz < thresh) continue;
      const val = a === b ? sAB * sAB : evalPairQuartet(pAB, pCD);
      if (Math.abs(val) < thresh) continue;
      pushEri(pAB.i, pAB.j, pCD.i, pCD.j, val);
    }
  }
  return {
    count,
    iArr: iArr.subarray(0, count),
    jArr: jArr.subarray(0, count),
    kArr: kArr.subarray(0, count),
    lArr: lArr.subarray(0, count),
    valArr: valArr.subarray(0, count)
  };
}

// src/quantum/xc.ts
var LEBEDEV_26 = (() => {
  const pts = [];
  const A1 = 1 / (21 * 4) * 4;
  const w1 = 1 / 21;
  const w2 = 4 / 105;
  const w3 = 9 / 280;
  const s2 = Math.SQRT1_2;
  const s3 = 1 / Math.sqrt(3);
  for (const s of [-1, 1]) {
    pts.push([s, 0, 0, w1]);
    pts.push([0, s, 0, w1]);
    pts.push([0, 0, s, w1]);
  }
  for (const s1 of [-1, 1]) {
    for (const s2gn of [-1, 1]) {
      pts.push([s1 * s2, s2gn * s2, 0, w2]);
      pts.push([s1 * s2, 0, s2gn * s2, w2]);
      pts.push([0, s1 * s2, s2gn * s2, w2]);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pts.push([sx * s3, sy * s3, sz * s3, w3]);
      }
    }
  }
  return pts;
})();
function buildMolecularGrid(atoms, nRadial = 26) {
  const points = [];
  const nAtoms = atoms.length;
  const distMat = Array.from({ length: nAtoms }, () => new Array(nAtoms).fill(0));
  const aijMat = Array.from({ length: nAtoms }, () => new Array(nAtoms).fill(0));
  for (let i = 0; i < nAtoms; i++) {
    const ri = atoms[i].braggSlaterBohr || 1.2;
    for (let j = i + 1; j < nAtoms; j++) {
      const rj = atoms[j].braggSlaterBohr || 1.2;
      const dx = atoms[i].coordsBohr[0] - atoms[j].coordsBohr[0];
      const dy = atoms[i].coordsBohr[1] - atoms[j].coordsBohr[1];
      const dz = atoms[i].coordsBohr[2] - atoms[j].coordsBohr[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      distMat[i][j] = distMat[j][i] = d;
      const chi = ri / rj;
      const u = (chi - 1) / (chi + 1);
      const a = Math.max(-0.5, Math.min(0.5, u / (u * u - 1)));
      aijMat[i][j] = a;
      aijMat[j][i] = -a;
    }
  }
  const beckeStep = (mu) => {
    let p = mu;
    for (let k = 0; k < 3; k++) {
      p = 1.5 * p - 0.5 * p * p * p;
    }
    return 0.5 * (1 - p);
  };
  for (let iAtom = 0; iAtom < nAtoms; iAtom++) {
    const atom = atoms[iAtom];
    const Rm = atom.atomicNumber <= 2 ? 0.8 : Math.max(0.95, Math.min(2, atom.braggSlaterBohr * 0.85));
    for (let k = 1; k <= nRadial; k++) {
      const theta = k * Math.PI / (nRadial + 1);
      const x = Math.cos(theta);
      const sinTheta = Math.sin(theta);
      const r = Rm * (1 + x) / (1 - x);
      const drdx = 2 * Rm / ((1 - x) * (1 - x));
      const wr = Math.PI / (nRadial + 1) * sinTheta * drdx * r * r;
      for (const [lx, ly, lz, lw] of LEBEDEV_26) {
        const px = atom.coordsBohr[0] + r * lx;
        const py = atom.coordsBohr[1] + r * ly;
        const pz = atom.coordsBohr[2] + r * lz;
        const dists = new Float64Array(nAtoms);
        for (let a = 0; a < nAtoms; a++) {
          const dx = px - atoms[a].coordsBohr[0];
          const dy = py - atoms[a].coordsBohr[1];
          const dz = pz - atoms[a].coordsBohr[2];
          dists[a] = Math.sqrt(dx * dx + dy * dy + dz * dz);
        }
        const P = new Float64Array(nAtoms);
        let sumP = 0;
        for (let a = 0; a < nAtoms; a++) {
          let pa = 1;
          for (let b = 0; b < nAtoms; b++) {
            if (a === b) continue;
            const mu = (dists[a] - dists[b]) / distMat[a][b];
            const nu = mu + aijMat[a][b] * (1 - mu * mu);
            pa *= beckeStep(nu);
          }
          P[a] = pa;
          sumP += pa;
        }
        const wBecke = sumP > 1e-18 ? P[iAtom] / sumP : 0;
        const totalW = 4 * Math.PI * lw * wr * wBecke;
        if (totalW > 1e-14) {
          points.push({ x: px, y: py, z: pz, weight: totalW });
        }
      }
    }
  }
  return points;
}
var CX_SLATER = 0.75 * Math.pow(3 / Math.PI, 1 / 3);
var B88_BETA = 42e-4;
var LYP_A = 0.04918;
var LYP_B = 0.132;
var LYP_C = 0.2533;
var LYP_D = 0.349;
var CF_TF = 0.3 * Math.pow(3 * Math.PI * Math.PI, 2 / 3);
var VWN_A = 0.0310907;
var VWN_X0 = -0.10498;
var VWN_B = 3.72744;
var VWN_C = 12.9352;
var VWN_Q = Math.sqrt(4 * VWN_C - VWN_B * VWN_B);
var VWN_XX0 = VWN_X0 * VWN_X0 + VWN_B * VWN_X0 + VWN_C;
function b3lypEnergyDensity(rho, gamma) {
  if (rho < 1e-14) return 0;
  const rho13 = Math.cbrt(rho);
  const rho43 = rho * rho13;
  const exSlater = -CX_SLATER * rho43;
  const rhoS = 0.5 * rho;
  const rhoS43 = rhoS * Math.cbrt(rhoS);
  const gradS = 0.5 * Math.sqrt(Math.max(0, gamma));
  const x = gradS / Math.max(rhoS43, 1e-20);
  const x2 = x * x;
  const denom = 1 + 6 * B88_BETA * x * Math.asinh(x);
  const dexB88 = -2 * rhoS43 * (B88_BETA * x2 / denom);
  const rs = Math.cbrt(3 / (4 * Math.PI * rho));
  const xV = Math.sqrt(rs);
  const Xx = xV * xV + VWN_B * xV + VWN_C;
  const atanTerm = Math.atan(VWN_Q / (2 * xV + VWN_B));
  const epsVWN = VWN_A * (Math.log(xV * xV / Xx) + 2 * VWN_B / VWN_Q * atanTerm - VWN_B * VWN_X0 / VWN_XX0 * (Math.log((xV - VWN_X0) * (xV - VWN_X0) / Xx) + 2 * (VWN_B + 2 * VWN_X0) / VWN_Q * atanTerm));
  const ecVWN = rho * epsVWN;
  const rm13 = 1 / rho13;
  const denomD = 1 + LYP_D * rm13;
  const omega = Math.exp(-LYP_C * rm13) / denomD * Math.pow(rho, -11 / 3);
  const delta = LYP_C * rm13 + LYP_D * rm13 / denomD;
  const ecLYP = -LYP_A * (rho / denomD) - LYP_A * LYP_B * omega * rho * rho * (CF_TF * Math.pow(rho, 8 / 3) - (1 / 24 + 7 / 72 * delta) * gamma);
  return 0.8 * exSlater + 0.72 * dexB88 + 0.19 * ecVWN + 0.81 * ecLYP;
}
function evalB3lypPoint(rho, gamma) {
  if (rho < 1e-12) {
    return { fxc: 0, vrho: 0, vgamma: 0 };
  }
  const fxc = b3lypEnergyDensity(rho, gamma);
  const hRho = Math.max(1e-7 * rho, 1e-11);
  const vrho = (b3lypEnergyDensity(rho + hRho, gamma) - b3lypEnergyDensity(Math.max(1e-15, rho - hRho), gamma)) / (2 * hRho);
  const hGamma = Math.max(1e-7 * gamma, 1e-11);
  const gMinus = Math.max(0, gamma - hGamma);
  const vgamma = (b3lypEnergyDensity(rho, gamma + hGamma) - b3lypEnergyDensity(rho, gMinus)) / (gamma + hGamma - gMinus);
  return { fxc, vrho, vgamma };
}
function computeB3lypXC(basis, grid, D) {
  const N = basis.length;
  const Vxc = new Float64Array(N * N);
  let exc = 0;
  const phi = new Float64Array(N);
  const dphix = new Float64Array(N);
  const dphiy = new Float64Array(N);
  const dphiz = new Float64Array(N);
  const active = new Uint16Array(N);
  for (let g = 0; g < grid.length; g++) {
    const pt = grid[g];
    let nActive = 0;
    for (let i = 0; i < N; i++) {
      const bi = basis[i];
      const dx = pt.x - bi.center[0];
      const dy = pt.y - bi.center[1];
      const dz = pt.z - bi.center[2];
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > 100) continue;
      let rad = 0;
      let drad = 0;
      for (const prim of bi.primitives) {
        const arg = prim.exponent * r2;
        if (arg > 38) continue;
        const e = prim.normCoeff * Math.exp(-arg);
        rad += e;
        drad -= 2 * prim.exponent * e;
      }
      if (Math.abs(rad) < 1e-12 && Math.abs(drad) < 1e-12) continue;
      const [lx, ly, lz] = bi.angular;
      const poly = (lx === 0 ? 1 : lx === 1 ? dx : dx * dx) * (ly === 0 ? 1 : ly === 1 ? dy : dy * dy) * (lz === 0 ? 1 : lz === 1 ? dz : dz * dz);
      const dpolyX = (lx === 0 ? 0 : lx === 1 ? 1 : 2 * dx) * (ly === 0 ? 1 : ly === 1 ? dy : dy * dy) * (lz === 0 ? 1 : lz === 1 ? dz : dz * dz);
      const dpolyY = (lx === 0 ? 1 : lx === 1 ? dx : dx * dx) * (ly === 0 ? 0 : ly === 1 ? 1 : 2 * dy) * (lz === 0 ? 1 : lz === 1 ? dz : dz * dz);
      const dpolyZ = (lx === 0 ? 1 : lx === 1 ? dx : dx * dx) * (ly === 0 ? 1 : ly === 1 ? dy : dy * dy) * (lz === 0 ? 0 : lz === 1 ? 1 : 2 * dz);
      phi[i] = poly * rad;
      dphix[i] = dpolyX * rad + poly * dx * drad;
      dphiy[i] = dpolyY * rad + poly * dy * drad;
      dphiz[i] = dpolyZ * rad + poly * dz * drad;
      active[nActive++] = i;
    }
    if (nActive === 0) continue;
    let rho = 0;
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let ai = 0; ai < nActive; ai++) {
      const i = active[ai];
      let s0 = 0;
      const row = i * N;
      for (let aj = 0; aj < nActive; aj++) {
        const j = active[aj];
        s0 += D[row + j] * phi[j];
      }
      rho += phi[i] * s0;
      gx += 2 * dphix[i] * s0;
      gy += 2 * dphiy[i] * s0;
      gz += 2 * dphiz[i] * s0;
    }
    if (rho < 1e-11) continue;
    const gamma = gx * gx + gy * gy + gz * gz;
    const { fxc, vrho, vgamma } = evalB3lypPoint(rho, gamma);
    exc += pt.weight * fxc;
    const wRho = pt.weight * vrho;
    const wG2 = 2 * pt.weight * vgamma;
    const wGx = wG2 * gx;
    const wGy = wG2 * gy;
    const wGz = wG2 * gz;
    for (let ai = 0; ai < nActive; ai++) {
      const i = active[ai];
      const pi = phi[i];
      const gradDotI = wGx * dphix[i] + wGy * dphiy[i] + wGz * dphiz[i];
      const row = i * N;
      for (let aj = ai; aj < nActive; aj++) {
        const j = active[aj];
        const pj = phi[j];
        const gradDotJ = wGx * dphix[j] + wGy * dphiy[j] + wGz * dphiz[j];
        const contrib = wRho * pi * pj + pi * gradDotJ + pj * gradDotI;
        Vxc[row + j] += contrib;
        if (i !== j) Vxc[j * N + i] += contrib;
      }
    }
  }
  return { exc, Vxc };
}
function spinB3lypEnergyDensity(rhoA, rhoB, gammaAA, gammaBB, gammaAB) {
  const rho = rhoA + rhoB;
  if (rho < 1e-14) return 0;
  const spinEx = (rhoS, gSS) => {
    if (rhoS < 1e-15) return { slater: 0, b88: 0 };
    const r43 = rhoS * Math.cbrt(rhoS);
    const slater = -CX_SLATER * Math.cbrt(2) * r43;
    const x = Math.sqrt(Math.max(0, gSS)) / Math.max(r43, 1e-20);
    const b88 = -r43 * (B88_BETA * x * x / (1 + 6 * B88_BETA * x * Math.asinh(x)));
    return { slater, b88 };
  };
  const exA = spinEx(rhoA, gammaAA);
  const exB = spinEx(rhoB, gammaBB);
  const exSlater = exA.slater + exB.slater;
  const dexB88 = exA.b88 + exB.b88;
  const rs = Math.cbrt(3 / (4 * Math.PI * rho));
  const xV = Math.sqrt(rs);
  const epsP = VWN_A * (Math.log(xV * xV / (xV * xV + VWN_B * xV + VWN_C)) + 2 * VWN_B / VWN_Q * Math.atan(VWN_Q / (2 * xV + VWN_B)) - VWN_B * VWN_X0 / VWN_XX0 * (Math.log((xV - VWN_X0) * (xV - VWN_X0) / (xV * xV + VWN_B * xV + VWN_C)) + 2 * (VWN_B + 2 * VWN_X0) / VWN_Q * Math.atan(VWN_Q / (2 * xV + VWN_B))));
  const VWN_AF = 0.01554535;
  const VWN_X0F = -0.325;
  const VWN_BF = 7.06042;
  const VWN_CF = 18.0578;
  const VWN_QF = Math.sqrt(4 * VWN_CF - VWN_BF * VWN_BF);
  const VWN_XX0F = VWN_X0F * VWN_X0F + VWN_BF * VWN_X0F + VWN_CF;
  const epsF = VWN_AF * (Math.log(xV * xV / (xV * xV + VWN_BF * xV + VWN_CF)) + 2 * VWN_BF / VWN_QF * Math.atan(VWN_QF / (2 * xV + VWN_BF)) - VWN_BF * VWN_X0F / VWN_XX0F * (Math.log((xV - VWN_X0F) * (xV - VWN_X0F) / (xV * xV + VWN_BF * xV + VWN_CF)) + 2 * (VWN_BF + 2 * VWN_X0F) / VWN_QF * Math.atan(VWN_QF / (2 * xV + VWN_BF))));
  const zeta = Math.max(-1, Math.min(1, (rhoA - rhoB) / rho));
  const fZeta = (Math.pow(1 + zeta, 4 / 3) + Math.pow(1 - zeta, 4 / 3) - 2) / (2 * (Math.cbrt(2) - 1));
  const epsVWN = epsP + fZeta * (epsF - epsP);
  const ecVWN = rho * epsVWN;
  const rho13 = Math.cbrt(rho);
  const rm13 = 1 / rho13;
  const denomD = 1 + LYP_D * rm13;
  const omega = Math.exp(-LYP_C * rm13) / denomD * Math.pow(rho, -11 / 3);
  const delta = LYP_C * rm13 + LYP_D * rm13 / denomD;
  const spinProd = rhoA * rhoB;
  const rhoGamma = gammaAA + gammaBB + 2 * gammaAB;
  const kinTerm = Math.pow(2, 11 / 3) * CF_TF * (Math.pow(rhoA, 8 / 3) + Math.pow(rhoB, 8 / 3));
  const coeffGG = 1 / 9 * (1 + 3 * delta);
  const ecLYP = -LYP_A * (4 * spinProd / (rho * denomD)) - LYP_A * LYP_B * omega * (spinProd * (kinTerm - (47 / 18 - 7 / 18 * delta) * rhoGamma + (2.5 - 1 / 18 * delta) * (gammaAA + gammaBB) - (delta - 11) / 9 * (rhoA / rho * gammaAA + rhoB / rho * gammaBB)) - coeffGG * (rho * rho * (gammaAA + gammaBB) * 0 + (rhoA * rhoA * gammaBB + rhoB * rhoB * gammaAA)));
  return 0.8 * exSlater + 0.72 * dexB88 + 0.19 * ecVWN + 0.81 * ecLYP;
}
function computeSpinB3lypXC(basis, grid, Da, Db) {
  const N = basis.length;
  const VxcA = new Float64Array(N * N);
  const VxcB = new Float64Array(N * N);
  let exc = 0;
  const phi = new Float64Array(N);
  const dphix = new Float64Array(N);
  const dphiy = new Float64Array(N);
  const dphiz = new Float64Array(N);
  const active = new Uint16Array(N);
  for (let g = 0; g < grid.length; g++) {
    const pt = grid[g];
    let nActive = 0;
    for (let i = 0; i < N; i++) {
      const bi = basis[i];
      const dx = pt.x - bi.center[0];
      const dy = pt.y - bi.center[1];
      const dz = pt.z - bi.center[2];
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > 100) continue;
      let rad = 0;
      let drad = 0;
      for (const prim of bi.primitives) {
        const arg = prim.exponent * r2;
        if (arg > 38) continue;
        const e = prim.normCoeff * Math.exp(-arg);
        rad += e;
        drad -= 2 * prim.exponent * e;
      }
      if (Math.abs(rad) < 1e-12 && Math.abs(drad) < 1e-12) continue;
      const [lx, ly, lz] = bi.angular;
      const poly = (lx === 0 ? 1 : lx === 1 ? dx : dx * dx) * (ly === 0 ? 1 : ly === 1 ? dy : dy * dy) * (lz === 0 ? 1 : lz === 1 ? dz : dz * dz);
      const dpolyX = (lx === 0 ? 0 : lx === 1 ? 1 : 2 * dx) * (ly === 0 ? 1 : ly === 1 ? dy : dy * dy) * (lz === 0 ? 1 : lz === 1 ? dz : dz * dz);
      const dpolyY = (lx === 0 ? 1 : lx === 1 ? dx : dx * dx) * (ly === 0 ? 0 : ly === 1 ? 1 : 2 * dy) * (lz === 0 ? 1 : lz === 1 ? dz : dz * dz);
      const dpolyZ = (lx === 0 ? 1 : lx === 1 ? dx : dx * dx) * (ly === 0 ? 1 : ly === 1 ? dy : dy * dy) * (lz === 0 ? 0 : lz === 1 ? 1 : 2 * dz);
      phi[i] = poly * rad;
      dphix[i] = dpolyX * rad + poly * dx * drad;
      dphiy[i] = dpolyY * rad + poly * dy * drad;
      dphiz[i] = dpolyZ * rad + poly * dz * drad;
      active[nActive++] = i;
    }
    if (nActive === 0) continue;
    let rhoA = 0, gAx = 0, gAy = 0, gAz = 0;
    let rhoB = 0, gBx = 0, gBy = 0, gBz = 0;
    for (let ai = 0; ai < nActive; ai++) {
      const i = active[ai];
      let sA = 0, sB = 0;
      const row = i * N;
      for (let aj = 0; aj < nActive; aj++) {
        const j = active[aj];
        const pj = phi[j];
        sA += Da[row + j] * pj;
        sB += Db[row + j] * pj;
      }
      rhoA += phi[i] * sA;
      gAx += 2 * dphix[i] * sA;
      gAy += 2 * dphiy[i] * sA;
      gAz += 2 * dphiz[i] * sA;
      rhoB += phi[i] * sB;
      gBx += 2 * dphix[i] * sB;
      gBy += 2 * dphiy[i] * sB;
      gBz += 2 * dphiz[i] * sB;
    }
    if (rhoA + rhoB < 1e-11) continue;
    const gAA = gAx * gAx + gAy * gAy + gAz * gAz;
    const gBB = gBx * gBx + gBy * gBy + gBz * gBz;
    const gAB = gAx * gBx + gAy * gBy + gAz * gBz;
    const fxc = spinB3lypEnergyDensity(rhoA, rhoB, gAA, gBB, gAB);
    exc += pt.weight * fxc;
    const hA = Math.max(1e-7 * rhoA, 1e-11);
    const vRhoA = (spinB3lypEnergyDensity(rhoA + hA, rhoB, gAA, gBB, gAB) - spinB3lypEnergyDensity(Math.max(0, rhoA - hA), rhoB, gAA, gBB, gAB)) / (rhoA + hA - Math.max(0, rhoA - hA));
    const hB = Math.max(1e-7 * rhoB, 1e-11);
    const vRhoB = (spinB3lypEnergyDensity(rhoA, rhoB + hB, gAA, gBB, gAB) - spinB3lypEnergyDensity(rhoA, Math.max(0, rhoB - hB), gAA, gBB, gAB)) / (rhoB + hB - Math.max(0, rhoB - hB));
    const hgA = Math.max(1e-7 * gAA, 1e-11);
    const vgAA = (spinB3lypEnergyDensity(rhoA, rhoB, gAA + hgA, gBB, gAB) - spinB3lypEnergyDensity(rhoA, rhoB, Math.max(0, gAA - hgA), gBB, gAB)) / (gAA + hgA - Math.max(0, gAA - hgA));
    const hgB = Math.max(1e-7 * gBB, 1e-11);
    const vgBB = (spinB3lypEnergyDensity(rhoA, rhoB, gAA, gBB + hgB, gAB) - spinB3lypEnergyDensity(rhoA, rhoB, gAA, Math.max(0, gBB - hgB), gAB)) / (gBB + hgB - Math.max(0, gBB - hgB));
    const hgAB = Math.max(1e-7 * Math.abs(gAB), 1e-11);
    const vgAB = (spinB3lypEnergyDensity(rhoA, rhoB, gAA, gBB, gAB + hgAB) - spinB3lypEnergyDensity(rhoA, rhoB, gAA, gBB, gAB - hgAB)) / (2 * hgAB);
    const wA = pt.weight * vRhoA;
    const wB = pt.weight * vRhoB;
    const gxA = pt.weight * (2 * vgAA * gAx + vgAB * gBx);
    const gyA = pt.weight * (2 * vgAA * gAy + vgAB * gBy);
    const gzA = pt.weight * (2 * vgAA * gAz + vgAB * gBz);
    const gxB = pt.weight * (2 * vgBB * gBx + vgAB * gAx);
    const gyB = pt.weight * (2 * vgBB * gBy + vgAB * gAy);
    const gzB = pt.weight * (2 * vgBB * gBz + vgAB * gAz);
    for (let ai = 0; ai < nActive; ai++) {
      const i = active[ai];
      const pi = phi[i];
      const gdotAI = gxA * dphix[i] + gyA * dphiy[i] + gzA * dphiz[i];
      const gdotBI = gxB * dphix[i] + gyB * dphiy[i] + gzB * dphiz[i];
      const row = i * N;
      for (let aj = ai; aj < nActive; aj++) {
        const j = active[aj];
        const pj = phi[j];
        const gdotAJ = gxA * dphix[j] + gyA * dphiy[j] + gzA * dphiz[j];
        const gdotBJ = gxB * dphix[j] + gyB * dphiy[j] + gzB * dphiz[j];
        const cA = wA * pi * pj + pi * gdotAJ + pj * gdotAI;
        const cB = wB * pi * pj + pi * gdotBJ + pj * gdotBI;
        VxcA[row + j] += cA;
        VxcB[row + j] += cB;
        if (i !== j) {
          VxcA[j * N + i] += cA;
          VxcB[j * N + i] += cB;
        }
      }
    }
  }
  return { exc, VxcA, VxcB };
}

// src/quantum/scf.ts
function jacobiEigensolver(A_in, N, maxSweeps = 80) {
  const A = new Float64Array(A_in);
  const V = new Float64Array(N * N);
  for (let i = 0; i < N; i++) V[i * N + i] = 1;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let offDiagSq = 0;
    for (let p = 0; p < N; p++) {
      for (let q = p + 1; q < N; q++) {
        const val = A[p * N + q];
        offDiagSq += val * val;
      }
    }
    if (offDiagSq < 1e-24) break;
    for (let p = 0; p < N; p++) {
      for (let q = p + 1; q < N; q++) {
        const apq = A[p * N + q];
        if (Math.abs(apq) < 1e-14) continue;
        const app = A[p * N + p];
        const aqq = A[q * N + q];
        const tau = (aqq - app) / (2 * apq);
        const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;
        A[p * N + p] = app - t * apq;
        A[q * N + q] = aqq + t * apq;
        A[p * N + q] = A[q * N + p] = 0;
        for (let r = 0; r < N; r++) {
          if (r === p || r === q) continue;
          const arp = A[r * N + p];
          const arq = A[r * N + q];
          A[r * N + p] = A[p * N + r] = c * arp - s * arq;
          A[r * N + q] = A[q * N + r] = s * arp + c * arq;
        }
        for (let r = 0; r < N; r++) {
          const vrp = V[r * N + p];
          const vrq = V[r * N + q];
          V[r * N + p] = c * vrp - s * vrq;
          V[r * N + q] = s * vrp + c * vrq;
        }
      }
    }
  }
  const evals = new Float64Array(N);
  for (let i = 0; i < N; i++) evals[i] = A[i * N + i];
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => evals[a] - evals[b]);
  const sortedVals = new Float64Array(N);
  const sortedVecs = new Float64Array(N * N);
  for (let col = 0; col < N; col++) {
    const srcCol = order[col];
    sortedVals[col] = evals[srcCol];
    for (let row = 0; row < N; row++) {
      sortedVecs[row * N + col] = V[row * N + srcCol];
    }
  }
  return { eigenvalues: sortedVals, eigenvectors: sortedVecs };
}
function matMul(A, B, N) {
  const C = new Float64Array(N * N);
  for (let i = 0; i < N; i++) {
    const rowA = i * N;
    for (let k = 0; k < N; k++) {
      const aik = A[rowA + k];
      if (aik === 0) continue;
      const rowB = k * N;
      for (let j = 0; j < N; j++) {
        C[rowA + j] += aik * B[rowB + j];
      }
    }
  }
  return C;
}
function matMulATB(A, B, N) {
  const C = new Float64Array(N * N);
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < N; k++) {
      const aki = A[k * N + i];
      if (aki === 0) continue;
      const rowB = k * N;
      for (let j = 0; j < N; j++) {
        C[i * N + j] += aki * B[rowB + j];
      }
    }
  }
  return C;
}
function solveLinearSystem(A_in, b_in) {
  const n = b_in.length;
  const A = A_in.map((r) => [...r]);
  const b = [...b_in];
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
    }
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    [b[i], b[maxRow]] = [b[maxRow], b[i]];
    if (Math.abs(A[i][i]) < 1e-14) return null;
    for (let k = i + 1; k < n; k++) {
      const factor = A[k][i] / A[i][i];
      for (let j = i; j < n; j++) A[k][j] -= factor * A[i][j];
      b[k] -= factor * b[i];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < n; j++) sum -= A[i][j] * x[j];
    x[i] = sum / A[i][i];
  }
  return x;
}
function buildSpinDensity(coeffs, N, nOcc, factor = 1) {
  const dOut = new Float64Array(N * N);
  if (nOcc <= 0) return dOut;
  for (let u = 0; u < N; u++) {
    for (let v = u; v < N; v++) {
      let sum = 0;
      for (let occ = 0; occ < nOcc; occ++) {
        sum += coeffs[u * N + occ] * coeffs[v * N + occ];
      }
      dOut[u * N + v] = dOut[v * N + u] = factor * sum;
    }
  }
  return dOut;
}
function computeOrthogonalDiisError(F, D, S, X, N) {
  const FD = matMul(F, D, N);
  const FDS = matMul(FD, S, N);
  const SD = matMul(S, D, N);
  const SDF = matMul(SD, F, N);
  const errAO = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) errAO[i] = FDS[i] - SDF[i];
  return matMul(matMulATB(X, errAO, N), X, N);
}
function runScfSolver(reqOrId, methodArg, basisArg) {
  const t0 = performance.now();
  const req = typeof reqOrId === "string" ? { molecule: reqOrId, method: methodArg || "B3LYP", basis: basisArg || "6-31g*" } : reqOrId;
  if (req.method !== "HF" && req.method !== "B3LYP") {
    throw new Error(
      `Method "${req.method}" requires the connected PySCF backend. Built-in solver supports HF and B3LYP.`
    );
  }
  if (req.basis !== "sto-3g" && req.basis !== "6-31g*") {
    throw new Error(
      `Basis "${req.basis}" requires the connected PySCF backend. Built-in solver supports sto-3g and 6-31g*.`
    );
  }
  const method = req.method;
  const basisId = req.basis;
  const spec = resolveSystemSpec(req);
  const atoms = spec.atoms;
  const { basis } = buildBasis(atoms, basisId);
  const N = basis.length;
  const nelectron = spec.totalEffectiveElectrons;
  const spin = spec.spin;
  const nAlpha = (nelectron + spin) / 2;
  const nBeta = (nelectron - spin) / 2;
  const isUnrestricted = spin > 0;
  if (nAlpha > N) {
    throw new Error(
      `Basis "${basisId}" has ${N} Cartesian AOs, fewer than ${nAlpha} occupied alpha orbitals needed for ${spec.formula}.`
    );
  }
  if (N > 140) {
    throw new Error(
      `System requires ${N} Cartesian AOs (max 140 for interactive SCF). Use fewer atoms or STO-3G basis.`
    );
  }
  const { S, T, V, Dx, Dy, Dz, nuclearRepulsion } = computeOneElectronIntegrals(basis, atoms);
  const Hcore = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) Hcore[i] = T[i] + V[i];
  const sparseEri = computeSparseTwoElectronIntegrals(basis, 1e-9);
  const { eigenvalues: sVals, eigenvectors: sVecs } = jacobiEigensolver(S, N);
  const X = new Float64Array(N * N);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      let sum = 0;
      for (let k = 0; k < N; k++) {
        if (sVals[k] > 1e-8) {
          sum += sVecs[i * N + k] * sVecs[j * N + k] / Math.sqrt(sVals[k]);
        }
      }
      X[i * N + j] = sum;
    }
  }
  const grid = method === "B3LYP" ? buildMolecularGrid(atoms) : null;
  const hfExchangeFrac = method === "B3LYP" ? 0.2 : 1;
  const MAX_DIIS = 6;
  const MAX_ITER = 80;
  const CONV_E = 1e-7;
  const CONV_D = 1e-6;
  let prevE = 0;
  let totalEnergy = 0;
  let converged = false;
  const scfHistory = [];
  let moEnergiesA = new Float64Array(N);
  let moEnergiesB = new Float64Array(N);
  let C_A = new Float64Array(N * N);
  let C_B = new Float64Array(N * N);
  let D_tot = new Float64Array(N * N);
  if (!isUnrestricted) {
    const nocc = nelectron / 2;
    let F = new Float64Array(Hcore);
    let Fp = matMul(matMulATB(X, F, N), X, N);
    const initEig = jacobiEigensolver(Fp, N);
    moEnergiesA = initEig.eigenvalues;
    C_A = matMul(X, initEig.eigenvectors, N);
    let D = buildSpinDensity(C_A, N, nocc, 2);
    const diisFocks = [];
    const diisErrors = [];
    let prevF = null;
    for (let iter = 1; iter <= MAX_ITER; iter++) {
      const J = new Float64Array(N * N);
      const K = new Float64Array(N * N);
      const { count: eriCount, iArr, jArr, kArr, lArr, valArr } = sparseEri;
      const doK = hfExchangeFrac > 0;
      for (let idx = 0; idx < eriCount; idx++) {
        const i = iArr[idx];
        const j = jArr[idx];
        const k = kArr[idx];
        const l = lArr[idx];
        const val = valArr[idx];
        const samePair = i === k && j === l;
        J[i * N + j] += (k === l ? 1 : 2) * D[k * N + l] * val;
        if (!samePair) {
          J[k * N + l] += (i === j ? 1 : 2) * D[i * N + j] * val;
        }
        if (doK) {
          const halfVal = 0.5 * val;
          K[i * N + k] += halfVal * D[j * N + l];
          if (k !== l) K[i * N + l] += halfVal * D[j * N + k];
          if (i !== j) {
            K[j * N + k] += halfVal * D[i * N + l];
            if (k !== l) K[j * N + l] += halfVal * D[i * N + k];
          }
          if (!samePair) {
            K[k * N + i] += halfVal * D[l * N + j];
            if (i !== j) K[k * N + j] += halfVal * D[l * N + i];
            if (k !== l) {
              K[l * N + i] += halfVal * D[k * N + j];
              if (i !== j) K[l * N + j] += halfVal * D[k * N + i];
            }
          }
        }
      }
      for (let u = 0; u < N; u++) {
        for (let v = u + 1; v < N; v++) {
          J[u * N + v] = J[v * N + u];
        }
      }
      let exc = 0;
      let Vxc = null;
      if (method === "B3LYP" && grid) {
        const xc = computeB3lypXC(basis, grid, D);
        exc = xc.exc;
        Vxc = xc.Vxc;
      }
      F = new Float64Array(N * N);
      let elecEnergy = 0;
      for (let i = 0; i < N * N; i++) {
        const fOnePlusTwo = Hcore[i] + J[i] - hfExchangeFrac * K[i];
        F[i] = fOnePlusTwo + (Vxc ? Vxc[i] : 0);
        elecEnergy += 0.5 * D[i] * (Hcore[i] + fOnePlusTwo);
      }
      totalEnergy = elecEnergy + exc + nuclearRepulsion;
      const errOrtho = computeOrthogonalDiisError(F, D, S, X, N);
      let maxErr = 0;
      for (let i = 0; i < N * N; i++) {
        if (Math.abs(errOrtho[i]) > maxErr) maxErr = Math.abs(errOrtho[i]);
      }
      diisFocks.push(new Float64Array(F));
      diisErrors.push(errOrtho);
      if (diisFocks.length > MAX_DIIS) {
        diisFocks.shift();
        diisErrors.shift();
      }
      let Fdiis = F;
      if (iter >= 2 && diisFocks.length >= 2) {
        const m = diisFocks.length;
        const B = Array.from({ length: m + 1 }, () => new Array(m + 1).fill(0));
        const rhs = new Array(m + 1).fill(0);
        for (let i = 0; i < m; i++) {
          B[i][m] = B[m][i] = -1;
          for (let j = i; j < m; j++) {
            let dot = 0;
            const ei = diisErrors[i];
            const ej = diisErrors[j];
            for (let k = 0; k < N * N; k++) dot += ei[k] * ej[k];
            B[i][j] = B[j][i] = dot;
          }
        }
        rhs[m] = -1;
        const weights = solveLinearSystem(B, rhs);
        if (weights) {
          Fdiis = new Float64Array(N * N);
          for (let i = 0; i < m; i++) {
            const wi = weights[i];
            const fi = diisFocks[i];
            for (let k = 0; k < N * N; k++) Fdiis[k] += wi * fi[k];
          }
        }
      }
      let prevRmsD = 1;
      if (iter > 16 && prevF && Math.abs(totalEnergy - prevE) > 1e-4) {
        for (let k = 0; k < N * N; k++) Fdiis[k] = 0.7 * Fdiis[k] + 0.3 * prevF[k];
      }
      prevF = new Float64Array(F);
      Fp = matMul(matMulATB(X, Fdiis, N), X, N);
      const eig = jacobiEigensolver(Fp, N);
      moEnergiesA = eig.eigenvalues;
      C_A = matMul(X, eig.eigenvectors, N);
      const Dnew = buildSpinDensity(C_A, N, nocc, 2);
      let rmsD = 0;
      for (let i = 0; i < N * N; i++) {
        const diff = Dnew[i] - D[i];
        rmsD += diff * diff;
      }
      rmsD = Math.sqrt(rmsD / (N * N));
      void prevRmsD;
      const deltaE = iter === 1 ? totalEnergy : totalEnergy - prevE;
      scfHistory.push({
        iteration: iter,
        energy_hartree: Number(totalEnergy.toFixed(7)),
        delta_e: Number(deltaE.toExponential(2)),
        rms_density: Number(rmsD.toExponential(2))
      });
      D = Dnew;
      prevE = totalEnergy;
      if (iter >= 2 && Math.abs(deltaE) < CONV_E && (rmsD < CONV_D || Math.abs(deltaE) < 1e-9 && rmsD < 1e-5) && maxErr < 2e-4) {
        converged = true;
        break;
      }
    }
    D_tot = D;
    moEnergiesB = new Float64Array(moEnergiesA);
    C_B = new Float64Array(C_A);
  } else {
    let Fp = matMul(matMulATB(X, Hcore, N), X, N);
    const initEig = jacobiEigensolver(Fp, N);
    moEnergiesA = initEig.eigenvalues;
    moEnergiesB = new Float64Array(initEig.eigenvalues);
    C_A = matMul(X, initEig.eigenvectors, N);
    C_B = new Float64Array(C_A);
    let Da = buildSpinDensity(C_A, N, nAlpha, 1);
    let Db = buildSpinDensity(C_B, N, nBeta, 1);
    const diisFA = [];
    const diisFB = [];
    const diisErrs = [];
    let prevFA = null;
    let prevFB = null;
    for (let iter = 1; iter <= MAX_ITER; iter++) {
      const Dtot = new Float64Array(N * N);
      for (let i = 0; i < N * N; i++) Dtot[i] = Da[i] + Db[i];
      const J = new Float64Array(N * N);
      const Ka = new Float64Array(N * N);
      const Kb = new Float64Array(N * N);
      const { count: eriCount, iArr, jArr, kArr, lArr, valArr } = sparseEri;
      const doK = hfExchangeFrac > 0;
      for (let idx = 0; idx < eriCount; idx++) {
        const i = iArr[idx];
        const j = jArr[idx];
        const k = kArr[idx];
        const l = lArr[idx];
        const val = valArr[idx];
        const samePair = i === k && j === l;
        J[i * N + j] += (k === l ? 1 : 2) * Dtot[k * N + l] * val;
        if (!samePair) {
          J[k * N + l] += (i === j ? 1 : 2) * Dtot[i * N + j] * val;
        }
        if (doK) {
          Ka[i * N + k] += val * Da[j * N + l];
          Kb[i * N + k] += val * Db[j * N + l];
          if (k !== l) {
            Ka[i * N + l] += val * Da[j * N + k];
            Kb[i * N + l] += val * Db[j * N + k];
          }
          if (i !== j) {
            Ka[j * N + k] += val * Da[i * N + l];
            Kb[j * N + k] += val * Db[i * N + l];
            if (k !== l) {
              Ka[j * N + l] += val * Da[i * N + k];
              Kb[j * N + l] += val * Db[i * N + k];
            }
          }
          if (!samePair) {
            Ka[k * N + i] += val * Da[l * N + j];
            Kb[k * N + i] += val * Db[l * N + j];
            if (i !== j) {
              Ka[k * N + j] += val * Da[l * N + i];
              Kb[k * N + j] += val * Db[l * N + i];
            }
            if (k !== l) {
              Ka[l * N + i] += val * Da[k * N + j];
              Kb[l * N + i] += val * Db[k * N + j];
              if (i !== j) {
                Ka[l * N + j] += val * Da[k * N + i];
                Kb[l * N + j] += val * Db[k * N + i];
              }
            }
          }
        }
      }
      for (let u = 0; u < N; u++) {
        for (let v = u + 1; v < N; v++) {
          J[u * N + v] = J[v * N + u];
        }
      }
      let exc = 0;
      let VxcA = null;
      let VxcB = null;
      if (method === "B3LYP" && grid) {
        const xc = computeSpinB3lypXC(basis, grid, Da, Db);
        exc = xc.exc;
        VxcA = xc.VxcA;
        VxcB = xc.VxcB;
      }
      const FA = new Float64Array(N * N);
      const FB = new Float64Array(N * N);
      let elecEnergy = 0;
      for (let i = 0; i < N * N; i++) {
        const fAOneTwo = Hcore[i] + J[i] - hfExchangeFrac * Ka[i];
        const fBOneTwo = Hcore[i] + J[i] - hfExchangeFrac * Kb[i];
        FA[i] = fAOneTwo + (VxcA ? VxcA[i] : 0);
        FB[i] = fBOneTwo + (VxcB ? VxcB[i] : 0);
        elecEnergy += 0.5 * (Da[i] * (Hcore[i] + fAOneTwo) + Db[i] * (Hcore[i] + fBOneTwo));
      }
      totalEnergy = elecEnergy + exc + nuclearRepulsion;
      const errA = computeOrthogonalDiisError(FA, Da, S, X, N);
      const errB = computeOrthogonalDiisError(FB, Db, S, X, N);
      const errCombined = new Float64Array(2 * N * N);
      errCombined.set(errA, 0);
      errCombined.set(errB, N * N);
      let maxErr = 0;
      for (let i = 0; i < errCombined.length; i++) {
        if (Math.abs(errCombined[i]) > maxErr) maxErr = Math.abs(errCombined[i]);
      }
      diisFA.push(new Float64Array(FA));
      diisFB.push(new Float64Array(FB));
      diisErrs.push(errCombined);
      if (diisFA.length > MAX_DIIS) {
        diisFA.shift();
        diisFB.shift();
        diisErrs.shift();
      }
      let FAdiis = FA;
      let FBdiis = FB;
      if (iter >= 2 && diisFA.length >= 2) {
        const m = diisFA.length;
        const B = Array.from({ length: m + 1 }, () => new Array(m + 1).fill(0));
        const rhs = new Array(m + 1).fill(0);
        for (let i = 0; i < m; i++) {
          B[i][m] = B[m][i] = -1;
          for (let j = i; j < m; j++) {
            let dot = 0;
            const ei = diisErrs[i];
            const ej = diisErrs[j];
            for (let k = 0; k < ei.length; k++) dot += ei[k] * ej[k];
            B[i][j] = B[j][i] = dot;
          }
        }
        rhs[m] = -1;
        const weights = solveLinearSystem(B, rhs);
        if (weights) {
          FAdiis = new Float64Array(N * N);
          FBdiis = new Float64Array(N * N);
          for (let i = 0; i < m; i++) {
            const wi = weights[i];
            const fa = diisFA[i];
            const fb = diisFB[i];
            for (let k = 0; k < N * N; k++) {
              FAdiis[k] += wi * fa[k];
              FBdiis[k] += wi * fb[k];
            }
          }
        }
      }
      if (iter > 16 && prevFA && prevFB && Math.abs(totalEnergy - prevE) > 1e-4) {
        for (let k = 0; k < N * N; k++) {
          FAdiis[k] = 0.65 * FAdiis[k] + 0.35 * prevFA[k];
          FBdiis[k] = 0.65 * FBdiis[k] + 0.35 * prevFB[k];
        }
      }
      prevFA = new Float64Array(FA);
      prevFB = new Float64Array(FB);
      const FpA = matMul(matMulATB(X, FAdiis, N), X, N);
      const FpB = matMul(matMulATB(X, FBdiis, N), X, N);
      const eigA = jacobiEigensolver(FpA, N);
      const eigB = jacobiEigensolver(FpB, N);
      moEnergiesA = eigA.eigenvalues;
      moEnergiesB = eigB.eigenvalues;
      C_A = matMul(X, eigA.eigenvectors, N);
      C_B = matMul(X, eigB.eigenvectors, N);
      const DaNew = buildSpinDensity(C_A, N, nAlpha, 1);
      const DbNew = buildSpinDensity(C_B, N, nBeta, 1);
      let rmsD = 0;
      for (let i = 0; i < N * N; i++) {
        const dA = DaNew[i] - Da[i];
        const dB = DbNew[i] - Db[i];
        rmsD += dA * dA + dB * dB;
      }
      rmsD = Math.sqrt(rmsD / (2 * N * N));
      const deltaE = iter === 1 ? totalEnergy : totalEnergy - prevE;
      scfHistory.push({
        iteration: iter,
        energy_hartree: Number(totalEnergy.toFixed(7)),
        delta_e: Number(deltaE.toExponential(2)),
        rms_density: Number(rmsD.toExponential(2))
      });
      Da = DaNew;
      Db = DbNew;
      prevE = totalEnergy;
      if (iter >= 2 && Math.abs(deltaE) < CONV_E && (rmsD < CONV_D || Math.abs(deltaE) < 1e-9 && rmsD < 1e-5) && maxErr < 2e-4) {
        converged = true;
        break;
      }
    }
    D_tot = new Float64Array(N * N);
    for (let i = 0; i < N * N; i++) D_tot[i] = Da[i] + Db[i];
  }
  let homoHa;
  let lumoHa;
  if (!isUnrestricted) {
    const nocc = nelectron / 2;
    homoHa = moEnergiesA[nocc - 1];
    lumoHa = nocc < N ? moEnergiesA[nocc] : homoHa;
  } else {
    const homoA = nAlpha > 0 ? moEnergiesA[nAlpha - 1] : -999;
    const homoB = nBeta > 0 ? moEnergiesB[nBeta - 1] : -999;
    homoHa = Math.max(homoA, homoB);
    const virtCandidates = [];
    if (nAlpha < N) virtCandidates.push(moEnergiesA[nAlpha]);
    if (nBeta < N) virtCandidates.push(moEnergiesB[nBeta]);
    lumoHa = virtCandidates.length > 0 ? Math.min(...virtCandidates) : homoHa;
  }
  const homoEv = homoHa * HA_TO_EV;
  const lumoEv = lumoHa * HA_TO_EV;
  const gapEv = Math.max(0, lumoEv - homoEv);
  const S_val = spin / 2;
  const s2Exact = S_val * (S_val + 1);
  let s2Expectation = s2Exact;
  if (isUnrestricted && nBeta > 0) {
    const DaTmp = buildSpinDensity(C_A, N, nAlpha, 1);
    const DbTmp = buildSpinDensity(C_B, N, nBeta, 1);
    const DaS = matMul(DaTmp, S, N);
    const DbS = matMul(DbTmp, S, N);
    let tr = 0;
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < N; k++) {
        tr += DaS[i * N + k] * DbS[k * N + i];
      }
    }
    s2Expectation = Math.max(s2Exact, s2Exact + nBeta - tr);
  }
  let dipElecX = 0, dipElecY = 0, dipElecZ = 0;
  for (let i = 0; i < N * N; i++) {
    dipElecX += D_tot[i] * Dx[i];
    dipElecY += D_tot[i] * Dy[i];
    dipElecZ += D_tot[i] * Dz[i];
  }
  let dipNucX = 0, dipNucY = 0, dipNucZ = 0;
  for (const atom of atoms) {
    dipNucX += atom.effectiveCharge * atom.coordsBohr[0];
    dipNucY += atom.effectiveCharge * atom.coordsBohr[1];
    dipNucZ += atom.effectiveCharge * atom.coordsBohr[2];
  }
  const dipVecDebye = [
    Number(((dipNucX - dipElecX) * DEBYE_PER_AU).toFixed(4)),
    Number(((dipNucY - dipElecY) * DEBYE_PER_AU).toFixed(4)),
    Number(((dipNucZ - dipElecZ) * DEBYE_PER_AU).toFixed(4))
  ];
  const dipoleDebye = Math.sqrt(
    dipVecDebye[0] ** 2 + dipVecDebye[1] ** 2 + dipVecDebye[2] ** 2
  );
  const DS = matMul(D_tot, S, N);
  const popByAtom = new Float64Array(atoms.length);
  for (let i = 0; i < N; i++) {
    popByAtom[basis[i].atomIndex] += DS[i * N + i];
  }
  const mullikenCharges = atoms.map((atom, idx) => ({
    atomIndex: idx,
    element: atom.element,
    charge: Number((atom.effectiveCharge - popByAtom[idx]).toFixed(3))
  }));
  const moOccupationsA = new Float64Array(N);
  const moOccupationsB = new Float64Array(N);
  if (!isUnrestricted) {
    for (let i = 0; i < nAlpha; i++) moOccupationsA[i] = 2;
  } else {
    for (let i = 0; i < nAlpha; i++) moOccupationsA[i] = 1;
    for (let i = 0; i < nBeta; i++) moOccupationsB[i] = 1;
  }
  const spinTreatment = isUnrestricted ? method === "B3LYP" ? "UKS" : "UHF" : method === "B3LYP" ? "RKS" : "RHF";
  const elapsedSeconds = (performance.now() - t0) / 1e3;
  return {
    spec,
    rawResult: {
      molecule: spec.id,
      name: spec.name,
      formula: spec.formula,
      point_group: spec.pointGroup,
      method,
      spin_treatment: spinTreatment,
      basis: basisId,
      basis_model: spec.usesEcp ? `${basisId.toUpperCase()} + Scalar Valence ECP (Z>36)` : `${basisId.toUpperCase()} All-Electron`,
      charge: spec.charge,
      spin: spec.spin,
      multiplicity: spec.spin + 1,
      n_basis: N,
      n_electrons: nelectron,
      n_alpha: nAlpha,
      n_beta: nBeta,
      converged,
      iterations: scfHistory.length,
      energy_hartree: Number(totalEnergy.toFixed(6)),
      nuclear_repulsion_hartree: Number(nuclearRepulsion.toFixed(6)),
      homo_ev: Number(homoEv.toFixed(3)),
      lumo_ev: Number(lumoEv.toFixed(3)),
      gap_ev: Number(gapEv.toFixed(3)),
      ...isUnrestricted ? {
        s2_expectation: Number(s2Expectation.toFixed(4)),
        s2_exact: Number(s2Exact.toFixed(4))
      } : {},
      dipole_debye: Number(dipoleDebye.toFixed(3)),
      dipole_vector_debye: [
        Number(dipVecDebye[0].toFixed(3)),
        Number(dipVecDebye[1].toFixed(3)),
        Number(dipVecDebye[2].toFixed(3))
      ],
      mo_energies_ev: Array.from(moEnergiesA, (e) => Number((e * HA_TO_EV).toFixed(3))),
      mo_occupations: Array.from(moOccupationsA),
      ...isUnrestricted ? {
        mo_energies_beta_ev: Array.from(moEnergiesB, (e) => Number((e * HA_TO_EV).toFixed(3))),
        mo_occupations_beta: Array.from(moOccupationsB)
      } : {},
      atoms: atoms.map((a) => ({
        element: a.element,
        atomicNumber: a.atomicNumber,
        effectiveCharge: a.effectiveCharge,
        coordsAng: a.coordsAng
      })),
      mulliken_charges: mullikenCharges,
      scf_history: scfHistory
    },
    internal: {
      atoms,
      basis,
      nelectron,
      nAlpha,
      nBeta,
      isUnrestricted,
      moEnergiesHa: moEnergiesA,
      moOccupations: moOccupationsA,
      moCoeffs: C_A,
      ...isUnrestricted ? {
        moEnergiesBetaHa: moEnergiesB,
        moOccupationsBeta: moOccupationsB,
        moCoeffsBeta: C_B
      } : {}
    },
    elapsedSeconds
  };
}

// src/quantum/validator.ts
var WARN_DEVIATION_D = 0.5;
function verifyMoldenRoundtrip(internal, moldenText) {
  const parsed = parseMolden(moldenText);
  if (parsed.atomsCount !== internal.atoms.length) return false;
  const expectedMoList = [
    ...Array.from(internal.moEnergiesHa),
    ...internal.isUnrestricted && internal.moEnergiesBetaHa ? Array.from(internal.moEnergiesBetaHa) : []
  ];
  if (parsed.moEnergiesHa.length !== expectedMoList.length) return false;
  const sortedScf = [...expectedMoList].sort((a, b) => a - b);
  const sortedParsed = [...parsed.moEnergiesHa].sort((a, b) => a - b);
  for (let i = 0; i < sortedScf.length; i++) {
    if (Math.abs(sortedScf[i] - sortedParsed[i]) > 1e-5) {
      return false;
    }
  }
  if (Math.abs(parsed.totalElectrons - internal.nelectron) > 1e-6) {
    return false;
  }
  return true;
}
function validateCalculation(spec, converged, dipoleDebye, internal, moldenText, s2Expectation, s2Exact) {
  const checks = {
    scf_converged: converged,
    molden_roundtrip: false,
    iodata_roundtrip: false
  };
  const notes = [];
  if (spec.isSymmetricNonpolar && spec.charge === 0) {
    checks.symmetry_zero_dipole = dipoleDebye < 0.01;
    if (!checks.symmetry_zero_dipole) {
      notes.push(
        `Symmetry check failed: ${spec.pointGroup} system has dipole ${dipoleDebye.toFixed(3)} D (>= 0.01 D)`
      );
    }
  }
  try {
    const ok = verifyMoldenRoundtrip(internal, moldenText);
    checks.molden_roundtrip = ok;
    checks.iodata_roundtrip = ok;
    if (!ok) {
      notes.push("Molden [GTO]/[MO] round-trip orbital energy or electron count mismatch");
    }
  } catch (err) {
    checks.molden_roundtrip = false;
    checks.iodata_roundtrip = false;
    notes.push(`Molden round-trip error: ${err instanceof Error ? err.message : String(err)}`);
  }
  let status = Object.values(checks).every(Boolean) ? "pass" : "fail";
  const maxZ = spec.atoms.reduce((m, a) => Math.max(m, a.atomicNumber), 0);
  if (spec.usesEcp) {
    const frozen = spec.totalNuclearElectrons - spec.totalEffectiveElectrons;
    notes.push(
      `Scalar Valence-ECP active for Z>36: ${spec.totalEffectiveElectrons} active valence e- (${frozen} core e- frozen)`
    );
  }
  if (maxZ > 86) {
    checks.relativistic_approximation = false;
    if (status === "pass") {
      status = "warn";
    }
    notes.push(
      `Superheavy element (Z=${maxZ} > 86): non-relativistic scalar ECP omits spin-orbit and relativistic effects; treat results as qualitative.`
    );
  }
  if (s2Expectation !== void 0 && s2Exact !== void 0) {
    const spinContam = Math.abs(s2Expectation - s2Exact);
    notes.push(
      `Open-shell multiplicity ${spec.spin + 1}: <S^2> = ${s2Expectation.toFixed(4)} (pure S(S+1) = ${s2Exact.toFixed(4)})`
    );
    if (spinContam > 0.25) {
      checks.spin_contamination = false;
      if (status === "pass") {
        status = "warn";
      }
      notes.push(`Elevated spin contamination (${spinContam.toFixed(3)}) in unrestricted reference`);
    } else {
      checks.spin_contamination = true;
    }
  }
  if (spec.experimentalDipoleD !== null && !spec.isSymmetricNonpolar) {
    const dev = dipoleDebye - spec.experimentalDipoleD;
    notes.push(
      `Computed dipole ${dipoleDebye.toFixed(3)} D vs gas-phase experiment ${spec.experimentalDipoleD.toFixed(2)} D (diff = ${dev >= 0 ? "+" : ""}${dev.toFixed(2)} D)`
    );
    if (status === "pass" && Math.abs(dev) > WARN_DEVIATION_D) {
      status = "warn";
    }
  }
  return { status, checks, notes };
}
function buildFrontierOrbitalSpec(internal, label, moIdx) {
  const N = internal.basis.length;
  if (moIdx < 0 || moIdx >= N) return null;
  const atomMinSExp = internal.atoms.map(() => Infinity);
  const atomMinPExp = internal.atoms.map(() => Infinity);
  for (const bf of internal.basis) {
    const minE = bf.primitives.reduce((m, p) => Math.min(m, p.exponent), Infinity);
    if (bf.shellType === "S" && minE < atomMinSExp[bf.atomIndex]) atomMinSExp[bf.atomIndex] = minE;
    if (bf.shellType === "P" && minE < atomMinPExp[bf.atomIndex]) atomMinPExp[bf.atomIndex] = minE;
  }
  const accum = internal.atoms.map((atom, atomIndex) => ({
    atomIndex,
    element: atom.element,
    atomicNumber: atom.atomicNumber,
    s: 0,
    px: 0,
    py: 0,
    pz: 0,
    dSq: 0
  }));
  for (let ao = 0; ao < N; ao++) {
    const bf = internal.basis[ao];
    const coeff = internal.moCoeffs[ao * N + moIdx];
    if (!Number.isFinite(coeff)) continue;
    const entry = accum[bf.atomIndex];
    const minE = bf.primitives.reduce((m, p) => Math.min(m, p.exponent), Infinity);
    if (bf.shellType === "S") {
      const isCoreShell = entry.atomicNumber > 2 && minE > atomMinSExp[bf.atomIndex] * 4;
      if (!isCoreShell) entry.s += coeff;
    } else if (bf.shellType === "P") {
      const isCoreShell = entry.atomicNumber > 10 && minE > atomMinPExp[bf.atomIndex] * 4;
      if (!isCoreShell) {
        if (bf.angular[0] === 1) entry.px += coeff;
        else if (bf.angular[1] === 1) entry.py += coeff;
        else if (bf.angular[2] === 1) entry.pz += coeff;
      }
    } else if (bf.shellType === "D") {
      entry.dSq += coeff * coeff;
    }
  }
  let domIdx = 0;
  let domAmp = -1;
  const rawContribs = accum.map((a) => {
    const dNorm = Math.sqrt(a.dSq);
    const mag = Math.hypot(a.s, a.px, a.py, a.pz, dNorm);
    return { ...a, dNorm, mag };
  });
  for (let i = 0; i < rawContribs.length; i++) {
    if (rawContribs[i].mag > domAmp) {
      domAmp = rawContribs[i].mag;
      domIdx = i;
    }
  }
  let globalFlip = 1;
  if (domAmp > 1e-6) {
    const dom = rawContribs[domIdx];
    const pMax = Math.max(Math.abs(dom.px), Math.abs(dom.py), Math.abs(dom.pz));
    const leadScalar = Math.abs(dom.s) >= pMax ? dom.s : Math.abs(dom.pz) >= Math.abs(dom.py) && Math.abs(dom.pz) >= Math.abs(dom.px) ? dom.pz : Math.abs(dom.py) >= Math.abs(dom.px) ? dom.py : dom.px;
    if (leadScalar < 0) globalFlip = -1;
  }
  const contributions = rawContribs.map((a) => ({
    atomIndex: a.atomIndex,
    element: a.element,
    s: Number((a.s * globalFlip).toFixed(5)),
    p: [
      Number((a.px * globalFlip).toFixed(5)),
      Number((a.py * globalFlip).toFixed(5)),
      Number((a.pz * globalFlip).toFixed(5))
    ],
    dNorm: Number(a.dNorm.toFixed(5)),
    weight: Number(a.mag.toFixed(5))
  }));
  return {
    label,
    index: moIdx,
    spin: internal.isUnrestricted ? "alpha" : "restricted",
    energy_ev: Number((internal.moEnergiesHa[moIdx] * HA_TO_EV).toFixed(3)),
    occupation: Number(internal.moOccupations[moIdx].toFixed(3)),
    contributions
  };
}
function extractFrontierOrbitals(internal) {
  const N = internal.basis.length;
  const homoIdx = internal.nAlpha > 0 && internal.nAlpha <= N ? internal.nAlpha - 1 : -1;
  const lumoIdx = internal.nAlpha < N ? internal.nAlpha : -1;
  return {
    homo: homoIdx >= 0 ? buildFrontierOrbitalSpec(internal, "HOMO", homoIdx) : null,
    lumo: lumoIdx >= 0 ? buildFrontierOrbitalSpec(internal, "LUMO", lumoIdx) : null
  };
}
var MAX_CALC_CACHE_ENTRIES = 256;
var calcCache = /* @__PURE__ */ new Map();
function runSingleCalculation(reqOrId, methodArg, basisArg) {
  const req = typeof reqOrId === "string" ? { molecule: reqOrId, method: methodArg || "B3LYP", basis: basisArg || "6-31g*" } : reqOrId;
  const spec = resolveSystemSpec(req);
  const key = `${spec.cacheKey}:${req.method}:${req.basis}`;
  const cached = calcCache.get(key);
  if (cached) {
    calcCache.delete(key);
    calcCache.set(key, cached);
    return cached;
  }
  const { rawResult, internal, elapsedSeconds } = runScfSolver(req);
  const moldenText = serializeMolden(internal);
  const validation = validateCalculation(
    spec,
    rawResult.converged,
    rawResult.dipole_debye,
    internal,
    moldenText,
    rawResult.s2_expectation,
    rawResult.s2_exact
  );
  const frontierOrbitals = extractFrontierOrbitals(internal);
  const output = {
    ...rawResult,
    molden_preview: moldenText.split("\n").slice(0, 48).join("\n"),
    frontier_orbitals: frontierOrbitals,
    time_seconds: Number(elapsedSeconds.toFixed(3)),
    validation
  };
  if (calcCache.size >= MAX_CALC_CACHE_ENTRIES) {
    const oldest = calcCache.keys().next().value;
    if (oldest !== void 0) calcCache.delete(oldest);
  }
  calcCache.set(key, output);
  return output;
}

// src/quantum/benchmark.ts
var CSV_FORMULA_RE = /^[=+\-@\t\r]/;
var CSV_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
function escapeBenchmarkCsvCell(val) {
  const raw = String(val ?? "");
  const safe = CSV_FORMULA_RE.test(raw) && !CSV_NUMBER_RE.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
function formatBenchmarkCsv(results) {
  const headers = [
    "molecule",
    "formula",
    "point_group",
    "method",
    "spin_treatment",
    "basis",
    "charge",
    "spin_2S",
    "n_basis",
    "n_electrons",
    "converged",
    "iterations",
    "energy_hartree",
    "homo_ev",
    "lumo_ev",
    "gap_ev",
    "dipole_debye",
    "time_seconds",
    "validation_status",
    "molden_roundtrip"
  ];
  const rows = results.map(
    (r) => [
      escapeBenchmarkCsvCell(r.molecule),
      escapeBenchmarkCsvCell(r.formula),
      escapeBenchmarkCsvCell(r.point_group),
      escapeBenchmarkCsvCell(r.method),
      escapeBenchmarkCsvCell(r.spin_treatment || r.method),
      escapeBenchmarkCsvCell(r.basis),
      r.charge,
      r.spin,
      r.n_basis,
      r.n_electrons,
      r.converged,
      r.iterations,
      r.energy_hartree.toFixed(6),
      r.homo_ev.toFixed(3),
      r.lumo_ev.toFixed(3),
      r.gap_ev.toFixed(3),
      r.dipole_debye.toFixed(3),
      r.time_seconds.toFixed(3),
      r.validation.status,
      r.validation.checks.molden_roundtrip ?? r.validation.checks.iodata_roundtrip
    ].join(",")
  );
  return [headers.join(","), ...rows].join("\n") + "\n";
}

// src/quantum/worker-pool.ts
import { Worker } from "node:worker_threads";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var MAX_SERVER_CACHE_ENTRIES = 256;
var serverCalcCache = /* @__PURE__ */ new Map();
var inflightCalcs = /* @__PURE__ */ new Map();
var latestBenchmark = [];
function cacheCalculation(key, value) {
  if (serverCalcCache.has(key)) {
    serverCalcCache.delete(key);
  } else if (serverCalcCache.size >= MAX_SERVER_CACHE_ENTRIES) {
    const oldest = serverCalcCache.keys().next().value;
    if (oldest !== void 0) serverCalcCache.delete(oldest);
  }
  serverCalcCache.set(key, value);
}
function spawnCalcWorker(req) {
  const workerPath = path.join(__dirname, "calc-worker.ts");
  if (process.env.VERCEL || !fs.existsSync(workerPath)) {
    return Promise.resolve().then(() => runSingleCalculation(req));
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const runInProcessFallback = (triggerErr) => {
      if (settled) return;
      settled = true;
      try {
        resolve(runSingleCalculation(req));
      } catch (syncErr) {
        reject(syncErr instanceof Error ? syncErr : triggerErr || new Error("Calculation failed"));
      }
    };
    try {
      const worker = new Worker(workerPath, {
        workerData: req,
        execArgv: process.execArgv.length ? process.execArgv : ["--import", "tsx"]
      });
      worker.on("message", (msg) => {
        if (settled) return;
        settled = true;
        if (msg.ok && msg.result) {
          resolve(msg.result);
        } else {
          reject(new Error(msg.error || "Worker calculation failed"));
        }
      });
      worker.on("error", (err) => {
        runInProcessFallback(err instanceof Error ? err : void 0);
      });
      worker.on("exit", (code) => {
        if (!settled && code !== 0) {
          runInProcessFallback(new Error(`Worker exited with code ${code}`));
        }
      });
    } catch (err) {
      runInProcessFallback(err instanceof Error ? err : void 0);
    }
  });
}
async function calculateAsync(reqOrMol, methodArg, basisArg) {
  const req = typeof reqOrMol === "string" ? { molecule: reqOrMol, method: methodArg || "B3LYP", basis: basisArg || "6-31g*" } : reqOrMol;
  const spec = resolveSystemSpec(req);
  const key = `${spec.cacheKey}:${req.method}:${req.basis}`;
  const cached = serverCalcCache.get(key);
  if (cached) {
    serverCalcCache.delete(key);
    serverCalcCache.set(key, cached);
    return cached;
  }
  const existing = inflightCalcs.get(key);
  if (existing) return existing;
  const promise = spawnCalcWorker(req).then((result) => {
    cacheCalculation(key, result);
    inflightCalcs.delete(key);
    return result;
  }).catch((err) => {
    inflightCalcs.delete(key);
    throw err;
  });
  inflightCalcs.set(key, promise);
  return promise;
}
async function benchmarkAsync(molecules, methods) {
  const results = [];
  let totalTime = 0;
  for (const mol of molecules) {
    const baseReq = typeof mol === "string" ? { molecule: mol } : mol;
    for (const m of methods) {
      const res = await calculateAsync({
        ...baseReq,
        method: m.type,
        basis: m.basis
      });
      results.push(res);
      totalTime += res.time_seconds;
    }
  }
  latestBenchmark = results;
  return {
    results,
    csv_url: "/api/results/csv",
    json_url: "/api/results/json",
    summary: {
      total_calculations: results.length,
      passed: results.filter((r) => r.validation.status === "pass").length,
      warned: results.filter((r) => r.validation.status === "warn").length,
      failed: results.filter((r) => r.validation.status === "fail").length,
      total_time_seconds: Number(totalTime.toFixed(3))
    }
  };
}

// src/server/pyscfClient.ts
var DEFAULT_TIMEOUT_MS = 9e4;
var MIN_TIMEOUT_MS = 2e3;
var MAX_TIMEOUT_MS = 3e5;
var HEALTH_CACHE_TTL_MS = 15e3;
var PYSCF_SUPPORTED_METHODS = ["HF", "B3LYP", "PBE", "PBE0"];
var PYSCF_SUPPORTED_BASES = [
  "sto-3g",
  "3-21g",
  "6-31g*",
  "def2-svp",
  "def2-tzvp",
  "cc-pvdz"
];
function normalizePyscfUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  if (!parsed.hostname) return null;
  parsed.username = "";
  parsed.password = "";
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString().replace(/\/+$/, "");
}
function readPyscfConfig(env = process.env) {
  const baseUrl = normalizePyscfUrl(env.PYSCF_SERVICE_URL);
  const token = (env.PYSCF_SERVICE_TOKEN || "").trim();
  const parsedTimeout = Number(env.PYSCF_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(parsedTimeout) ? Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(parsedTimeout))) : DEFAULT_TIMEOUT_MS;
  const allowFallbackRaw = (env.PYSCF_ALLOW_FALLBACK ?? "true").trim().toLowerCase();
  const allowFallback = allowFallbackRaw !== "false" && allowFallbackRaw !== "0" && allowFallbackRaw !== "no";
  return { baseUrl, token, timeoutMs, allowFallback };
}
function buildHeaders(token, hasJsonBody) {
  const headers = {};
  if (hasJsonBody) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}
async function parseErrorDetail(resp) {
  const contentType = resp.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      const json = await resp.json();
      if (typeof json.detail === "string" && json.detail.trim()) return json.detail.trim();
      if (typeof json.error === "string" && json.error.trim()) return json.error.trim();
    } catch {
    }
  }
  try {
    const text = (await resp.text()).trim();
    if (text) return text.slice(0, 300);
  } catch {
  }
  return `PySCF service returned HTTP ${resp.status}.`;
}
async function requestPyscfCalculation(payload, config = readPyscfConfig(), fetchImpl = fetch) {
  if (!config.baseUrl) {
    return {
      ok: false,
      status: 503,
      error: "PySCF service not configured",
      detail: "PYSCF_SERVICE_URL is not set.",
      fallbackAllowed: config.allowFallback
    };
  }
  try {
    const resp = await fetchImpl(`${config.baseUrl}/calculate`, {
      method: "POST",
      headers: buildHeaders(config.token, true),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(config.timeoutMs)
    });
    if (resp.ok) {
      const data = await resp.json();
      return {
        ok: true,
        data: {
          ...data,
          engine: data.engine || "PySCF",
          engine_mode: "pyscf"
        }
      };
    }
    const detail = await parseErrorDetail(resp);
    const isClientError = resp.status >= 400 && resp.status < 500 && resp.status !== 408 && resp.status !== 429;
    return {
      ok: false,
      status: resp.status === 401 || resp.status === 403 ? 502 : resp.status,
      error: isClientError ? "PySCF rejected calculation parameters" : "PySCF calculation error",
      detail: resp.status === 401 || resp.status === 403 ? "Authentication with the PySCF service failed. Check PYSCF_SERVICE_TOKEN." : detail,
      fallbackAllowed: !isClientError && config.allowFallback
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: "PySCF service unreachable",
      detail: err instanceof Error ? err.message : "Unable to reach PySCF service.",
      fallbackAllowed: config.allowFallback
    };
  }
}
async function requestPyscfFiguresPdf(payload, config = readPyscfConfig(), fetchImpl = fetch) {
  if (!config.baseUrl) {
    return {
      ok: false,
      status: 503,
      error: "PySCF service not configured",
      detail: "PYSCF_SERVICE_URL is not set."
    };
  }
  try {
    const resp = await fetchImpl(`${config.baseUrl}/figures/pdf`, {
      method: "POST",
      headers: buildHeaders(config.token, true),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(Math.min(config.timeoutMs, 85e3))
    });
    if (resp.ok) {
      const contentType = resp.headers.get("content-type") || "";
      const arrBuf = await resp.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      const isPdf = contentType.includes("application/pdf") && buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
      if (!isPdf) {
        return {
          ok: false,
          status: 502,
          error: "Invalid PDF response",
          detail: "PySCF service did not return a valid PDF binary."
        };
      }
      const disp = resp.headers.get("content-disposition") || "";
      const match = disp.match(/filename="([a-zA-Z0-9._-]+)"/);
      const safeName = match?.[1] || `${payload.molecule.replace(/[^a-zA-Z0-9_-]+/g, "_").toLowerCase() || "molecule"}_figures.pdf`;
      return { ok: true, pdfBuffer: buf, filename: safeName };
    }
    const detail = await parseErrorDetail(resp);
    return {
      ok: false,
      status: resp.status === 401 || resp.status === 403 ? 502 : resp.status,
      error: resp.status === 503 ? "Matplotlib unavailable" : "PySCF figures PDF error",
      detail
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: "PySCF service unreachable",
      detail: err instanceof Error ? err.message : "Unable to reach PySCF service."
    };
  }
}
async function requestPyscfBenchmark(items, config = readPyscfConfig(), fetchImpl = fetch) {
  if (!config.baseUrl) {
    return {
      ok: false,
      status: 503,
      error: "PySCF service not configured",
      detail: "PYSCF_SERVICE_URL is not set.",
      fallbackAllowed: config.allowFallback
    };
  }
  try {
    const batchTimeout = Math.min(MAX_TIMEOUT_MS, config.timeoutMs * 2);
    const resp = await fetchImpl(`${config.baseUrl}/benchmark`, {
      method: "POST",
      headers: buildHeaders(config.token, true),
      body: JSON.stringify({ items }),
      signal: AbortSignal.timeout(batchTimeout)
    });
    if (resp.ok) {
      const data = await resp.json();
      return {
        ok: true,
        data: {
          ...data,
          results: data.results.map((r) => ({
            ...r,
            engine: r.engine || "PySCF",
            engine_mode: "pyscf"
          }))
        }
      };
    }
    const detail = await parseErrorDetail(resp);
    const isClientError = resp.status >= 400 && resp.status < 500 && resp.status !== 408 && resp.status !== 429;
    return {
      ok: false,
      status: resp.status === 401 || resp.status === 403 ? 502 : resp.status,
      error: isClientError ? "PySCF rejected benchmark parameters" : "PySCF benchmark error",
      detail: resp.status === 401 || resp.status === 403 ? "Authentication with the PySCF service failed. Check PYSCF_SERVICE_TOKEN." : detail,
      fallbackAllowed: !isClientError && config.allowFallback
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: "PySCF service unreachable",
      detail: err instanceof Error ? err.message : "Unable to reach PySCF service.",
      fallbackAllowed: config.allowFallback
    };
  }
}
var cachedHealth = null;
function describePyscfHost(baseUrl) {
  if (!baseUrl) return { service_host: null, hosting_provider: null };
  try {
    const u = new URL(baseUrl);
    const host = u.host || null;
    const hostname = u.hostname.toLowerCase();
    let provider = "Remote PySCF Service";
    if (hostname.endsWith(".hf.space") || hostname === "huggingface.co") {
      provider = "Hugging Face Spaces";
    } else if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
      provider = "Localhost Python Runtime";
    }
    return { service_host: host, hosting_provider: provider };
  } catch {
    return { service_host: null, hosting_provider: null };
  }
}
async function probePyscfHealth(config = readPyscfConfig(), fetchImpl = fetch, bypassCache = false) {
  const now = Date.now();
  if (!bypassCache && cachedHealth && cachedHealth.url === config.baseUrl && now - cachedHealth.checkedAt < HEALTH_CACHE_TTL_MS) {
    return cachedHealth.value;
  }
  const hostInfo = describePyscfHost(config.baseUrl);
  if (!config.baseUrl) {
    const unconfigured = {
      configured: false,
      reachable: false,
      version: null,
      service_host: null,
      hosting_provider: null,
      methods: [],
      bases: [],
      ecp_bases: [],
      allow_fallback: config.allowFallback
    };
    cachedHealth = { url: null, checkedAt: now, value: unconfigured };
    return unconfigured;
  }
  try {
    const resp = await fetchImpl(`${config.baseUrl}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(3500)
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = await resp.json();
    const healthy = {
      configured: true,
      reachable: true,
      version: typeof data.version === "string" ? data.version : null,
      iodata_version: typeof data.iodata_version === "string" ? data.iodata_version : null,
      matplotlib_version: typeof data.matplotlib_version === "string" ? data.matplotlib_version : null,
      service_host: hostInfo.service_host,
      hosting_provider: hostInfo.hosting_provider,
      methods: Array.isArray(data.methods) ? data.methods.filter((v) => typeof v === "string") : [...PYSCF_SUPPORTED_METHODS],
      bases: Array.isArray(data.bases) ? data.bases.filter((v) => typeof v === "string") : [...PYSCF_SUPPORTED_BASES],
      ecp_bases: Array.isArray(data.ecp_bases) ? data.ecp_bases.filter((v) => typeof v === "string") : ["def2-svp", "def2-tzvp"],
      allow_fallback: config.allowFallback
    };
    cachedHealth = { url: config.baseUrl, checkedAt: now, value: healthy };
    return healthy;
  } catch {
    const down = {
      configured: true,
      reachable: false,
      version: null,
      service_host: hostInfo.service_host,
      hosting_provider: hostInfo.hosting_provider,
      methods: [],
      bases: [],
      ecp_bases: [],
      allow_fallback: config.allowFallback
    };
    cachedHealth = { url: config.baseUrl, checkedAt: now, value: down };
    return down;
  }
}
function tagBuiltinFallback(result) {
  return {
    ...result,
    engine: result.engine || "Built-in TS Solver",
    engine_mode: "builtin-ts"
  };
}

// src/server/mcpProtocol.ts
var MCP_PROTOCOL_VERSION = "2025-06-18";
var SUPPORTED_MCP_VERSIONS = /* @__PURE__ */ new Set(["2025-06-18", "2025-03-26", "2024-11-05"]);
var MCP_METHODS = ["HF", "B3LYP", "PBE", "PBE0"];
var MCP_BASES = ["sto-3g", "3-21g", "6-31g*", "def2-svp", "def2-tzvp", "cc-pvdz"];
var MCP_TOOLS = [
  {
    name: "get_quantum_capabilities",
    description: "Read-only discovery of \u0938\u0942\u0915\u094D\u0937\u094D\u092E \xB7 S\u016Bk\u1E63ma deterministic quantum chemistry capabilities, active solver engine (PySCF vs builtin-ts), supported molecules, methods, basis sets, and validation contract.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    },
    outputSchema: {
      type: "object",
      properties: {
        supported_methods: { type: "array" },
        supported_bases: { type: "array" },
        max_atoms: { type: "integer" }
      }
    }
  },
  {
    name: "list_supported_elements",
    description: "Read-only periodic table catalog across all 118 elements (Z=1..118). Returns atomic number, symbol, name, category, neutral ground-state spin (2S), and ECP basis guidance (def2-svp / def2-tzvp for Z=37..86). Supports optional filters by period, category, or ecp_only.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        period: {
          type: "integer",
          minimum: 1,
          maximum: 7,
          description: "Optional IUPAC period filter (1..7)."
        },
        category: {
          type: "string",
          description: 'Optional category filter (e.g. "transition-metal", "noble-gas", "halogen", "lanthanide", "actinide").'
        },
        ecp_only: {
          type: "boolean",
          description: "When true, returns only heavy elements (Z>36) using scalar/Stuttgart-Dresden valence ECPs."
        }
      }
    }
  },
  {
    name: "resolve_molecule_geometry",
    description: "Read-only lookup of verified 3D Cartesian XYZ coordinates (Angstroms), molecular formula, formal charge, and PubChem CID for any named compound (e.g. glycine, aspirin, caffeine) up to 25 atoms.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["name"],
      properties: {
        name: {
          type: "string",
          description: 'Compound name or PubChem CID (e.g. "glycine", "caffeine", "aspirin").'
        }
      }
    }
  },
  {
    name: "verify_molecule_properties",
    description: "Deterministic read-only quantum chemistry oracle. Computes verified SCF/DFT total energy (Hartree), HOMO/LUMO gap (eV), dipole moment (Debye), Mulliken charges, and validation checks for any preset molecule, periodic element (H..Og), PubChem compound name (<=25 atoms, auto-resolved), or custom XYZ geometry.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        molecule: {
          type: "string",
          description: "Preset molecule id (water, methane, ethylene, formaldehyde, benzene, ammonia, co2), periodic element symbol/name (H..Og), or named PubChem 3D compound (e.g. glycine, caffeine)."
        },
        element: {
          type: "string",
          description: "Optional periodic element symbol (H through Og, Z=1..118)."
        },
        xyz: {
          type: "string",
          description: 'Optional Cartesian XYZ lines ("Symbol x y z" in Angstroms, up to 25 atoms).'
        },
        charge: {
          type: "integer",
          minimum: -6,
          maximum: 6,
          description: "Optional net integer charge (-6 to +6, default 0)."
        },
        spin: {
          type: "integer",
          minimum: 0,
          maximum: 12,
          description: "Optional spin 2S (unpaired electrons; multiplicity = 2S + 1)."
        },
        method: {
          type: "string",
          enum: [...MCP_METHODS],
          description: "Electronic structure method (default B3LYP; PySCF supports HF, B3LYP, PBE, PBE0)."
        },
        basis: {
          type: "string",
          enum: [...MCP_BASES],
          description: "Gaussian basis set (default 6-31g*; use def2-svp/def2-tzvp for Z=37..86 ECPs on PySCF)."
        }
      }
    }
  },
  {
    name: "compare_molecules",
    description: "Strictly capped read-only comparison matrix (max 3 molecules \xD7 2 method/basis pairs = 6 runs total) computing deterministic energies (Ha), HOMO/LUMO gaps (eV), dipoles (D), and validation statuses side by side.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["molecules", "methods"],
      properties: {
        molecules: {
          type: "array",
          minItems: 1,
          maxItems: 3,
          items: { type: "string" },
          description: "1 to 3 preset molecule IDs, element symbols (H..Og), or PubChem 3D names (<=25 atoms)."
        },
        methods: {
          type: "array",
          minItems: 1,
          maxItems: 2,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["type", "basis"],
            properties: {
              type: { type: "string", enum: [...MCP_METHODS] },
              basis: { type: "string", enum: [...MCP_BASES] }
            }
          },
          description: "1 to 2 method/basis pairs (capped at 6 total calculations)."
        }
      }
    }
  },
  {
    name: "verify_receipt",
    description: "Read-only cryptographic verification of a S\u016Bk\u1E63ma calculation receipt (.suksma-receipt.json) using the active Ed25519 oracle public key published at /.well-known/suksma-oracle-key.json.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    outputSchema: {
      type: "object",
      properties: {
        valid: { type: "boolean" },
        signed: { type: "boolean" },
        reason: { type: "string" }
      }
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["receipt"],
      properties: {
        receipt: {
          type: "object",
          description: "The calculation receipt object returned by verify_molecule_properties or downloaded from the workbench."
        }
      }
    }
  }
];
function jsonRpcError(id, code, message) {
  return {
    httpStatus: 200,
    body: {
      jsonrpc: "2.0",
      id,
      error: { code, message }
    }
  };
}
function toolTextResult(id, payload, isError = false) {
  return {
    httpStatus: 200,
    body: {
      jsonrpc: "2.0",
      id,
      result: {
        content: [
          {
            type: "text",
            text: JSON.stringify(payload, null, 2)
          }
        ],
        structuredContent: payload && typeof payload === "object" && !Array.isArray(payload) ? payload : { value: payload },
        isError
      }
    }
  };
}
function isValidId(id) {
  return id === null || typeof id === "string" || typeof id === "number" && Number.isFinite(id);
}
function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
async function handleMcpJsonRpc(rawBody, deps) {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return jsonRpcError(null, -32600, "Invalid Request: expected a JSON-RPC 2.0 object.");
  }
  const msg = rawBody;
  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return jsonRpcError(isValidId(msg.id) ? msg.id : null, -32600, "Invalid Request.");
  }
  const isNotification = !Object.prototype.hasOwnProperty.call(msg, "id");
  const id = isNotification ? null : isValidId(msg.id) ? msg.id : null;
  if (!isNotification && !isValidId(msg.id)) {
    return jsonRpcError(null, -32600, "Invalid Request: invalid id.");
  }
  if (msg.method.startsWith("notifications/")) {
    if (!isNotification) {
      return jsonRpcError(id, -32600, "Invalid Request: notifications must not include an id.");
    }
    return { httpStatus: 202, body: null };
  }
  if (isNotification) {
    return { httpStatus: 202, body: null };
  }
  if (Object.prototype.hasOwnProperty.call(msg, "params") && msg.params !== void 0 && !isPlainObject(msg.params)) {
    return jsonRpcError(id, -32602, "Invalid params: expected an object.");
  }
  const params = isPlainObject(msg.params) ? msg.params : {};
  switch (msg.method) {
    case "initialize": {
      const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      const protocolVersion = SUPPORTED_MCP_VERSIONS.has(requested) ? requested : MCP_PROTOCOL_VERSION;
      return {
        httpStatus: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion,
            capabilities: {
              tools: { listChanged: false }
            },
            serverInfo: {
              name: "suksma-quantum-chem",
              version: "0.3.0"
            },
            instructions: "Read-only deterministic quantum chemistry MCP server for \u0938\u0942\u0915\u094D\u0937\u094D\u092E \xB7 S\u016Bk\u1E63ma. Supports HF, B3LYP, PBE, and PBE0 across all 118 elements (H..Og), curated molecules, PubChem 3D lookups (<=25 atoms), and custom XYZ geometries."
          }
        }
      };
    }
    case "ping":
      return {
        httpStatus: 200,
        body: { jsonrpc: "2.0", id, result: {} }
      };
    case "tools/list":
      return {
        httpStatus: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: { tools: MCP_TOOLS }
        }
      };
    case "tools/call": {
      const name = typeof params.name === "string" ? params.name.trim() : "";
      if (Object.prototype.hasOwnProperty.call(params, "arguments") && params.arguments !== void 0 && !isPlainObject(params.arguments)) {
        return jsonRpcError(id, -32602, 'Invalid params: "arguments" must be an object.');
      }
      const args = isPlainObject(params.arguments) ? params.arguments : {};
      if (!name) {
        return jsonRpcError(id, -32602, 'Invalid params: tool "name" is required.');
      }
      if (name === "get_quantum_capabilities") {
        try {
          const caps = await deps.getCapabilities();
          return toolTextResult(id, caps, false);
        } catch (err) {
          return toolTextResult(
            id,
            { error: "Capabilities lookup failed", detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }
      if (name === "list_supported_elements") {
        const periodRaw = args.period;
        const period = typeof periodRaw === "number" && Number.isInteger(periodRaw) && periodRaw >= 1 && periodRaw <= 7 ? periodRaw : void 0;
        if (periodRaw !== void 0 && period === void 0) {
          return jsonRpcError(id, -32602, 'Invalid params: "period" must be an integer between 1 and 7.');
        }
        const category = typeof args.category === "string" && args.category.trim() ? args.category.trim() : void 0;
        const ecpOnly = typeof args.ecp_only === "boolean" ? args.ecp_only : void 0;
        try {
          const listing = deps.listSupportedElements({ period, category, ecpOnly });
          return toolTextResult(id, listing, false);
        } catch (err) {
          return toolTextResult(
            id,
            { error: "Element catalog lookup failed", detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }
      if (name === "resolve_molecule_geometry") {
        const query = typeof args.name === "string" ? args.name.trim() : "";
        if (!query) {
          return jsonRpcError(id, -32602, 'Invalid params: "name" must be a non-empty string.');
        }
        try {
          const resolved = await deps.resolveMoleculeGeometry(query);
          return toolTextResult(id, resolved, !resolved.ok);
        } catch (err) {
          return toolTextResult(
            id,
            { error: "PubChem lookup failed", detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }
      if (name === "verify_molecule_properties") {
        const molecule = typeof args.molecule === "string" ? args.molecule.trim() : "";
        const element = typeof args.element === "string" ? args.element.trim() : "";
        const xyz = typeof args.xyz === "string" ? args.xyz.trim() : "";
        if (!molecule && !element && !xyz) {
          return jsonRpcError(
            id,
            -32602,
            'Invalid params: provide at least one of "molecule", "element", or "xyz".'
          );
        }
        try {
          const outcome = await deps.verifyMoleculeProperties({
            ...args,
            method: typeof args.method === "string" && args.method.trim() ? args.method : "B3LYP",
            basis: typeof args.basis === "string" && args.basis.trim() ? args.basis : "6-31g*"
          });
          if (!outcome.ok) {
            return toolTextResult(id, outcome.error ?? { error: "Calculation failed" }, true);
          }
          return toolTextResult(id, outcome.data, false);
        } catch (err) {
          return toolTextResult(
            id,
            { error: "Calculation failed", detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }
      if (name === "compare_molecules") {
        const mols = Array.isArray(args.molecules) ? args.molecules.filter((m) => typeof m === "string" && Boolean(m.trim())).map((m) => m.trim()) : [];
        const rawMethods = Array.isArray(args.methods) ? args.methods : [];
        const methods = [];
        for (const item of rawMethods) {
          if (isPlainObject(item) && typeof item.type === "string" && typeof item.basis === "string") {
            methods.push({ type: item.type.trim().toUpperCase(), basis: item.basis.trim().toLowerCase() });
          }
        }
        if (mols.length < 1 || mols.length > 3) {
          return jsonRpcError(id, -32602, 'Invalid params: "molecules" must contain 1 to 3 entries.');
        }
        if (methods.length < 1 || methods.length > 2) {
          return jsonRpcError(id, -32602, 'Invalid params: "methods" must contain 1 to 2 entries.');
        }
        for (const m of methods) {
          if (!MCP_METHODS.includes(m.type) || !MCP_BASES.includes(m.basis)) {
            return jsonRpcError(id, -32602, `Invalid params: unsupported method/basis pair "${m.type}/${m.basis}".`);
          }
        }
        try {
          const outcome = await deps.compareMolecules({ molecules: mols, methods });
          if (!outcome.ok) {
            return toolTextResult(id, outcome.error ?? { error: "Comparison failed" }, true);
          }
          return toolTextResult(id, outcome.data, false);
        } catch (err) {
          return toolTextResult(
            id,
            { error: "Comparison failed", detail: err instanceof Error ? err.message : String(err) },
            true
          );
        }
      }
      if (name === "verify_receipt") {
        if (!isPlainObject(args.receipt)) {
          return jsonRpcError(id, -32602, 'Invalid params: "receipt" must be a JSON object.');
        }
        return toolTextResult(id, deps.verifyReceipt(args.receipt), false);
      }
      return jsonRpcError(id, -32602, `Unknown tool: "${name}".`);
    }
    default:
      return jsonRpcError(id, -32601, `Method not found: "${msg.method}".`);
  }
}

// src/server/oracleSigner.ts
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign as cryptoSign,
  verify as cryptoVerify
} from "node:crypto";

// src/utils/oracleReceipt.ts
var ORACLE_KEY_ID = "suksma-ed25519-v1";
var ORACLE_KEY_URL = "/.well-known/suksma-oracle-key.json";
var PAYLOAD_KEYS = [
  "basis",
  "charge",
  "dipole_debye",
  "energy_hartree",
  "engine",
  "engine_mode",
  "formula",
  "gap_ev",
  "input_sha256",
  "iodata_auditor",
  "key_id",
  "method",
  "molden_digest_scope",
  "molden_sha256",
  "molecule",
  "receipt_id",
  "spin",
  "timestamp",
  "validation_status",
  "version",
  "xyz_sha256"
];
function canonicalizeReceiptPayload(payload) {
  const ordered = {};
  for (const key of PAYLOAD_KEYS) {
    ordered[key] = payload[key] ?? null;
  }
  return JSON.stringify(ordered);
}

// src/server/oracleSigner.ts
function sha256Hex(input) {
  return createHash("sha256").update(input, "utf8").digest("hex");
}
function decodeConfiguredPem(raw) {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  if (trimmed.includes("BEGIN PRIVATE KEY")) {
    return trimmed.replace(/\\n/g, "\n");
  }
  try {
    const decoded = Buffer.from(trimmed, "base64").toString("utf8");
    if (decoded.includes("BEGIN PRIVATE KEY")) {
      return decoded;
    }
  } catch {
  }
  return null;
}
var cachedRawEnv;
var cachedKeys = null;
function loadOracleKeys(env = process.env) {
  const raw = env.SUKSMA_ORACLE_PRIVATE_KEY;
  if (raw === cachedRawEnv) return cachedKeys;
  cachedRawEnv = raw;
  cachedKeys = null;
  const pem = decodeConfiguredPem(raw);
  if (!pem) return null;
  try {
    const privateKey = createPrivateKey({ key: pem, format: "pem" });
    if (privateKey.asymmetricKeyType !== "ed25519") {
      return null;
    }
    const publicKey = createPublicKey(privateKey);
    const publicKeyPem = publicKey.export({ format: "pem", type: "spki" }).toString();
    const publicKeyJwk = publicKey.export({ format: "jwk" });
    const spkiDer = publicKey.export({ format: "der", type: "spki" });
    const fingerprintSha256 = createHash("sha256").update(spkiDer).digest("hex");
    cachedKeys = {
      keyId: (env.SUKSMA_ORACLE_KEY_ID || ORACLE_KEY_ID).trim() || ORACLE_KEY_ID,
      privateKey,
      publicKey,
      publicKeyJwk,
      publicKeyPem,
      fingerprintSha256
    };
    return cachedKeys;
  } catch {
    return null;
  }
}
function getOraclePublicKeyDocument(env = process.env) {
  const keys = loadOracleKeys(env);
  if (!keys) {
    return {
      key_id: ORACLE_KEY_ID,
      algorithm: "Ed25519",
      configured: false,
      public_key_jwk: null,
      public_key_pem: null,
      fingerprint_sha256: null,
      note: "No Ed25519 signing key configured (SUKSMA_ORACLE_PRIVATE_KEY unset). Receipts include canonical SHA-256 digests without signature."
    };
  }
  return {
    key_id: keys.keyId,
    algorithm: "Ed25519",
    configured: true,
    public_key_jwk: keys.publicKeyJwk,
    public_key_pem: keys.publicKeyPem,
    fingerprint_sha256: keys.fingerprintSha256,
    note: "Verify receipts client-side using Web Crypto Ed25519 over canonical alphabetically-sorted payload fields."
  };
}
function buildCanonicalXyzString(atoms) {
  return atoms.map(
    (a) => `${a.element.trim()} ${a.coordsAng[0].toFixed(6)} ${a.coordsAng[1].toFixed(6)} ${a.coordsAng[2].toFixed(6)}`
  ).join("\n");
}
function computeCalcCacheKey(params) {
  const xyz = buildCanonicalXyzString(params.atoms);
  const molTag = (params.molecule || "").trim().toLowerCase();
  const symTag = params.isSymmetricNonpolar ? "1" : "0";
  const expTag = typeof params.experimentalDipoleD === "number" && Number.isFinite(params.experimentalDipoleD) ? params.experimentalDipoleD.toFixed(4) : "";
  return sha256Hex(
    `${params.engineTag}|mol=${molTag}|sym=${symTag}|exp=${expTag}|${params.method.toUpperCase()}|${params.basis.toLowerCase()}|q=${params.charge}|s=${params.spin}|${xyz}`
  );
}
function signCalculationReceipt(calc, env = process.env) {
  const atoms = Array.isArray(calc.atoms) ? calc.atoms : [];
  const xyzStr = buildCanonicalXyzString(atoms);
  const moldenStr = typeof calc.molden_preview === "string" ? calc.molden_preview : "";
  const serverFullHash = typeof calc.molden_sha256 === "string" && /^[a-f0-9]{64}$/i.test(calc.molden_sha256.trim()) ? calc.molden_sha256.trim().toLowerCase() : null;
  const method = String(calc.method ?? "");
  const basis = String(calc.basis ?? "");
  const charge = Number(calc.charge ?? 0);
  const spin = Number(calc.spin ?? 0);
  const energyHartree = Number(calc.energy_hartree ?? 0);
  const inputSha = sha256Hex(`${method}|${basis}|q=${charge}|s=${spin}|${xyzStr}`);
  const xyzSha = sha256Hex(xyzStr);
  const moldenSha = serverFullHash ?? sha256Hex(moldenStr);
  const moldenDigestScope = serverFullHash ? "full" : calc.molden_truncated === false ? "full" : "preview";
  const receiptId = `skm_${sha256Hex(`${inputSha}|${moldenSha}|${energyHartree.toFixed(10)}`).slice(0, 16)}`;
  const keys = loadOracleKeys(env);
  const valStatusRaw = calc.validation?.status;
  const validationStatus = valStatusRaw === "fail" ? "fail" : valStatusRaw === "warn" ? "warn" : "pass";
  const payload = {
    version: 1,
    receipt_id: receiptId,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    key_id: keys?.keyId ?? ORACLE_KEY_ID,
    input_sha256: inputSha,
    xyz_sha256: xyzSha,
    molden_sha256: moldenSha,
    molden_digest_scope: moldenDigestScope,
    molecule: String(calc.molecule ?? ""),
    formula: String(calc.formula ?? ""),
    engine: String(calc.engine ?? (calc.engine_mode === "pyscf" ? "PySCF" : "Built-in TS Solver")),
    engine_mode: calc.engine_mode === "pyscf" ? "pyscf" : "builtin-ts",
    iodata_auditor: typeof calc.iodata_auditor === "string" ? calc.iodata_auditor : null,
    method,
    basis,
    charge,
    spin,
    energy_hartree: energyHartree,
    gap_ev: Number(calc.gap_ev ?? 0),
    dipole_debye: Number(calc.dipole_debye ?? 0),
    validation_status: validationStatus
  };
  if (!keys) {
    return {
      ...payload,
      signature_alg: "Ed25519",
      signed: false,
      public_key_url: ORACLE_KEY_URL,
      signature_b64: null,
      unsigned_reason: "Server signing key (SUKSMA_ORACLE_PRIVATE_KEY) not configured on this deployment."
    };
  }
  const canonical = canonicalizeReceiptPayload(payload);
  const sig = cryptoSign(null, Buffer.from(canonical, "utf8"), keys.privateKey);
  return {
    ...payload,
    signature_alg: "Ed25519",
    signed: true,
    public_key_url: ORACLE_KEY_URL,
    signature_b64: sig.toString("base64")
  };
}
function verifyReceiptServerSide(receipt, env = process.env) {
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) {
    return { valid: false, signed: false, reason: "Invalid receipt payload: expected JSON object." };
  }
  const r = receipt;
  if (!r.signed || typeof r.signature_b64 !== "string" || !r.signature_b64.trim()) {
    return {
      valid: false,
      signed: false,
      receipt_id: typeof r.receipt_id === "string" ? r.receipt_id : void 0,
      key_id: typeof r.key_id === "string" ? r.key_id : void 0,
      reason: r.unsigned_reason || "Receipt is unsigned (SHA-256 digests only)."
    };
  }
  const keys = loadOracleKeys(env);
  if (!keys) {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: "Server has no Ed25519 key configured to verify this receipt."
    };
  }
  if (r.version !== 1) {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: `Unsupported receipt version "${String(r.version)}".`
    };
  }
  if (r.signature_alg !== "Ed25519") {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: `Unsupported signature algorithm "${String(r.signature_alg)}".`
    };
  }
  if (r.key_id !== keys.keyId) {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: `Key ID mismatch: receipt references "${String(r.key_id)}", active key is "${keys.keyId}".`
    };
  }
  try {
    const canonical = canonicalizeReceiptPayload(r);
    const sigBuf = Buffer.from(r.signature_b64.trim(), "base64");
    const ok = cryptoVerify(null, Buffer.from(canonical, "utf8"), keys.publicKey, sigBuf);
    return {
      valid: ok,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: ok ? "Ed25519 signature verified against active oracle public key." : "Signature mismatch \u2014 receipt payload was altered or signed with a different key."
    };
  } catch (err) {
    return {
      valid: false,
      signed: true,
      receipt_id: r.receipt_id,
      key_id: r.key_id,
      reason: `Verification error: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}

// src/server/geminiProxy.ts
import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  ThinkingLevel
} from "@google/genai";
var DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
var FALLBACK_GEMINI_MODEL = "gemini-4-hydrogen";
var ALLOWED_GEMINI_MODELS = /* @__PURE__ */ new Set([
  "gemini-3.5-flash-lite",
  "gemini-4-hydrogen"
]);
function extractTextContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((part) => typeof part?.text === "string" ? part.text : "").filter(Boolean).join("\n");
  }
  return "";
}
function safeJsonParse(raw) {
  if (!raw || typeof raw !== "string") return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
    return { value: parsed };
  } catch {
    return { raw };
  }
}
function parseToolResponsePayload(content) {
  const text = extractTextContent(content).trim();
  if (!text) return { result: "ok" };
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
    return { result: parsed };
  } catch {
    return { result: text };
  }
}
function sanitizeJsonSchema(schema) {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    return { type: "object", properties: {} };
  }
  return JSON.parse(JSON.stringify(schema));
}
function pushMergedContent(contents, role, parts) {
  if (parts.length === 0) return;
  const prev = contents[contents.length - 1];
  if (prev && prev.role === role && Array.isArray(prev.parts)) {
    prev.parts.push(...parts);
    return;
  }
  contents.push({ role, parts });
}
function buildGeminiRequestFromOpenAI(body) {
  const requested = typeof body.model === "string" ? body.model.trim() : "";
  const model = ALLOWED_GEMINI_MODELS.has(requested) ? requested : DEFAULT_GEMINI_MODEL;
  const systemParts = [];
  const contents = [];
  for (const msg of body.messages || []) {
    if (!msg || !msg.role) continue;
    if (msg.role === "system") {
      const sysText = extractTextContent(msg.content).trim();
      if (sysText) systemParts.push(sysText);
      continue;
    }
    if (msg.role === "user") {
      const text = extractTextContent(msg.content);
      pushMergedContent(contents, "user", [{ text: text || " " }]);
      continue;
    }
    if (msg.role === "assistant") {
      const parts = [];
      const text = extractTextContent(msg.content);
      if (text) {
        parts.push({ text });
      }
      if (Array.isArray(msg.tool_calls)) {
        for (const tc of msg.tool_calls) {
          const fnName = tc?.function?.name;
          if (!fnName) continue;
          const part = {
            functionCall: {
              id: tc.id,
              name: fnName,
              args: safeJsonParse(tc.function.arguments)
            }
          };
          const sig = tc.extra_content?.google?.thought_signature;
          if (sig) {
            part.thoughtSignature = sig;
          }
          parts.push(part);
        }
      }
      pushMergedContent(contents, "model", parts);
      continue;
    }
    if (msg.role === "tool") {
      const fnName = msg.name || "tool";
      const part = {
        functionResponse: {
          id: msg.tool_call_id,
          name: fnName,
          response: parseToolResponsePayload(msg.content)
        }
      };
      pushMergedContent(contents, "user", [part]);
    }
  }
  if (contents.length === 0) {
    contents.push({ role: "user", parts: [{ text: "Hello" }] });
  }
  let tools;
  if (Array.isArray(body.tools) && body.tools.length > 0) {
    const declarations = [];
    for (const entry of body.tools) {
      const fn = entry?.function;
      if (!fn?.name) continue;
      declarations.push({
        name: fn.name,
        description: fn.description || fn.name,
        parametersJsonSchema: sanitizeJsonSchema(fn.parameters)
      });
    }
    if (declarations.length > 0) {
      tools = [{ functionDeclarations: declarations }];
    }
  }
  let toolConfig;
  if (tools && body.tool_choice) {
    if (body.tool_choice === "none") {
      toolConfig = { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } };
    } else if (body.tool_choice === "required") {
      toolConfig = { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } };
    } else if (typeof body.tool_choice === "object" && body.tool_choice.function?.name) {
      toolConfig = {
        functionCallingConfig: {
          mode: FunctionCallingConfigMode.ANY,
          allowedFunctionNames: [body.tool_choice.function.name]
        }
      };
    }
  }
  const rawMaxTokens = Number(body.max_tokens);
  const maxOutputTokens = Number.isFinite(rawMaxTokens) && rawMaxTokens > 0 ? Math.min(Math.floor(rawMaxTokens), 2048) : 2048;
  return {
    model,
    contents,
    maxOutputTokens,
    ...systemParts.length > 0 ? { systemInstruction: systemParts.join("\n\n") } : {},
    ...tools ? { tools } : {},
    ...toolConfig ? { toolConfig } : {}
  };
}
function extractOpenAIDeltaFromParts(parts, toolIndexStart = 0, callCounterStart = 1) {
  let contentText = "";
  const toolCalls = [];
  let nextToolIndex = toolIndexStart;
  let nextCallCounter = callCounterStart;
  for (const part of parts || []) {
    if (!part) continue;
    if (typeof part.text === "string" && part.text.length > 0 && !part.thought) {
      contentText += part.text;
    }
    if (part.functionCall?.name) {
      const id = part.functionCall.id || `call_gemini_${nextCallCounter}`;
      nextCallCounter += 1;
      const tc = {
        index: nextToolIndex,
        id,
        type: "function",
        function: {
          name: part.functionCall.name,
          arguments: JSON.stringify(part.functionCall.args ?? {})
        }
      };
      if (part.thoughtSignature) {
        tc.extra_content = {
          google: { thought_signature: part.thoughtSignature }
        };
      }
      toolCalls.push(tc);
      nextToolIndex += 1;
    }
  }
  return {
    contentText,
    toolCalls,
    nextToolIndex,
    nextCallCounter
  };
}
function formatOpenAISseChunk(params) {
  const payload = {
    id: params.id,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1e3),
    model: params.model,
    choices: [
      {
        index: 0,
        delta: params.delta ?? {},
        finish_reason: params.finishReason ?? null
      }
    ]
  };
  if (params.usage) {
    payload.usage = params.usage;
  }
  return `data: ${JSON.stringify(payload)}

`;
}
function buildOpenAICompletionFromResponse(response, model, completionId) {
  const parts = response.candidates?.[0]?.content?.parts;
  const extracted = extractOpenAIDeltaFromParts(parts, 0, 1);
  const hasToolCalls = extracted.toolCalls.length > 0;
  const usageMeta = response.usageMetadata;
  return {
    id: completionId,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1e3),
    model,
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content: extracted.contentText || null,
          ...hasToolCalls ? { tool_calls: extracted.toolCalls } : {}
        },
        finish_reason: hasToolCalls ? "tool_calls" : "stop"
      }
    ],
    usage: usageMeta ? {
      prompt_tokens: usageMeta.promptTokenCount ?? 0,
      completion_tokens: usageMeta.candidatesTokenCount ?? 0,
      total_tokens: usageMeta.totalTokenCount ?? 0
    } : void 0
  };
}
function createGeminiClient(apiKey) {
  return new GoogleGenAI({
    apiKey
  });
}
function getHttpStatusFromError(err) {
  if (err && typeof err === "object" && "status" in err) {
    const code = Number(err.status);
    if (Number.isInteger(code) && code >= 400 && code < 600) return code;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("503") || msg.includes("UNAVAILABLE")) return 503;
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) return 429;
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED")) return 403;
  if (msg.includes("401") || msg.includes("API_KEY_INVALID")) return 401;
  if (msg.includes("400") || msg.includes("INVALID_ARGUMENT")) return 400;
  return 502;
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function getCandidateModels(primaryModel) {
  const candidates = [primaryModel];
  for (const model of [DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL]) {
    if (!candidates.includes(model)) {
      candidates.push(model);
    }
  }
  return candidates;
}
async function generateGeminiWithFallback(ai, mapped, stream) {
  const baseConfig = {
    ...mapped.systemInstruction ? { systemInstruction: mapped.systemInstruction } : {},
    ...mapped.maxOutputTokens ? { maxOutputTokens: mapped.maxOutputTokens } : {},
    ...mapped.tools ? { tools: mapped.tools } : {},
    ...mapped.toolConfig ? { toolConfig: mapped.toolConfig } : {}
  };
  const candidates = getCandidateModels(mapped.model);
  let lastError;
  for (let i = 0; i < candidates.length; i++) {
    const modelName = candidates[i];
    const config = modelName.startsWith("gemini-4-") ? { ...baseConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : baseConfig;
    const maxAttempts = candidates.length > 1 ? 1 : 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        if (stream) {
          const iterator = await ai.models.generateContentStream({
            model: modelName,
            contents: mapped.contents,
            config
          });
          return { stream: true, modelUsed: modelName, iterator };
        }
        const response = await ai.models.generateContent({
          model: modelName,
          contents: mapped.contents,
          config
        });
        return { stream: false, modelUsed: modelName, response };
      } catch (err) {
        lastError = err;
        const status = getHttpStatusFromError(err);
        const transient = status === 503 || status === 429;
        if (!transient) throw err;
        if (attempt + 1 < maxAttempts) {
          await sleep(380);
        }
      }
    }
  }
  throw lastError;
}
function formatGeminiErrorResponse(err) {
  const status = getHttpStatusFromError(err);
  const rawMsg = err instanceof Error ? err.message : String(err);
  if (status === 401 || status === 403 || rawMsg.includes("API_KEY_INVALID")) {
    return {
      status,
      message: "Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets."
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: "Gemini free-tier rate limit reached temporarily. Please wait a moment and try again."
    };
  }
  if (status === 503) {
    return {
      status: 503,
      message: "Gemini model is temporarily busy due to high demand. Please retry in a few seconds."
    };
  }
  return {
    status,
    message: rawMsg.slice(0, 320) || `Gemini upstream error (${status})`
  };
}

// src/server/manifestOrigin.ts
var LOOPBACK_HOST_RE = /^(localhost|127\.0\.0\.1|\[::1\]|::1)(:\d+)?$/i;
var SAFE_HOST_RE = /^(?:\[[0-9a-fA-F:]+\]|[a-zA-Z0-9.-]+)(?::\d{1,5})?$/;
var SAFE_PROTO_RE = /^(https?)$/i;
function firstHeaderValue(value) {
  if (!value) return "";
  return value.split(",")[0]?.trim() || "";
}
function sanitizeHostHeader(raw) {
  const candidate = firstHeaderValue(raw);
  if (!candidate || candidate.length > 253) return "";
  if (!SAFE_HOST_RE.test(candidate)) return "";
  if (candidate.includes("..")) return "";
  return candidate;
}
function sanitizeProtoHeader(raw, fallback) {
  const candidate = firstHeaderValue(raw);
  if (SAFE_PROTO_RE.test(candidate)) {
    return candidate.toLowerCase();
  }
  return SAFE_PROTO_RE.test(fallback) ? fallback.toLowerCase() : "https";
}
function parseHttpOrigin(raw) {
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
  }
  return "";
}
function isLoopbackHostOrOrigin(hostOrUrl) {
  if (!hostOrUrl) return true;
  if (LOOPBACK_HOST_RE.test(hostOrUrl)) return true;
  try {
    const parsed = new URL(hostOrUrl.includes("://") ? hostOrUrl : `http://${hostOrUrl}`);
    return LOOPBACK_HOST_RE.test(parsed.host) || LOOPBACK_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}
function resolveManifestRouterBaseUrl(headers) {
  const forwardedHost = sanitizeHostHeader(headers.forwardedHost);
  const host = sanitizeHostHeader(headers.host);
  const effectiveHost = forwardedHost || host;
  const proto = sanitizeProtoHeader(headers.forwardedProto, headers.protocol || "http");
  if (effectiveHost && !isLoopbackHostOrOrigin(effectiveHost)) {
    return `${proto}://${effectiveHost}/api/llm/v1`;
  }
  const callerOrigin = parseHttpOrigin(headers.origin) || parseHttpOrigin(headers.referer);
  if (callerOrigin && !isLoopbackHostOrOrigin(callerOrigin)) {
    return `${callerOrigin}/api/llm/v1`;
  }
  if (headers.secFetchSite === "same-origin" || headers.secFetchSite === "same-site") {
    return "/api/llm/v1";
  }
  if (effectiveHost) {
    return `${proto}://${effectiveHost}/api/llm/v1`;
  }
  return "/api/llm/v1";
}

// src/server/pubchemResolver.ts
var PUBCHEM_MAX_ATOMS = 25;
var PUBCHEM_TIMEOUT_MS = 1e4;
var SAFE_QUERY_RE = /^[a-zA-Z0-9\s\-.,()[\]+:]+$/;
var Z_TO_ELEMENT = new Map(ELEMENTS.map((el) => [el.z, el.symbol]));
function readProp(props, label, preferredName) {
  if (!Array.isArray(props)) return "";
  if (preferredName) {
    const exact = props.find((p) => p.urn?.label === label && p.urn?.name === preferredName && p.value?.sval);
    if (exact?.value?.sval) return exact.value.sval;
  }
  const anyMatch = props.find((p) => p.urn?.label === label && p.value?.sval);
  return anyMatch?.value?.sval || "";
}
function buildHillFormula(atomicNums) {
  const counts = /* @__PURE__ */ new Map();
  for (const z of atomicNums) {
    const sym = Z_TO_ELEMENT.get(z);
    if (!sym) continue;
    counts.set(sym, (counts.get(sym) ?? 0) + 1);
  }
  const ordered = [];
  if (counts.has("C")) ordered.push("C");
  if (counts.has("C") && counts.has("H")) ordered.push("H");
  for (const sym of Array.from(counts.keys()).sort()) {
    if (sym === "C" || counts.has("C") && sym === "H") continue;
    ordered.push(sym);
  }
  return ordered.map((sym) => `${sym}${counts.get(sym) > 1 ? counts.get(sym) : ""}`).join("");
}
function computeFormalCharge(compound) {
  if (typeof compound.charge === "number" && Number.isInteger(compound.charge)) {
    return compound.charge;
  }
  const atomCharges = compound.atoms?.charge;
  if (!Array.isArray(atomCharges)) return 0;
  let total = 0;
  for (const item of atomCharges) {
    if (typeof item?.value === "number" && Number.isFinite(item.value)) {
      total += item.value;
    }
  }
  return Math.trunc(total);
}
async function resolveMoleculeFromPubchem(rawQuery, fetchImpl = fetch, maxAtoms = PUBCHEM_MAX_ATOMS) {
  const query = String(rawQuery || "").trim();
  if (!query || query.length > 120 || !SAFE_QUERY_RE.test(query)) {
    return {
      ok: false,
      status: 422,
      error: "Invalid molecule query",
      detail: "Provide a compound name or PubChem CID (letters, numbers, spaces, -, (), [], +, :)."
    };
  }
  const cidMatch = query.match(/^(?:cid[:\s]*)?(\d{1,12})$/i);
  const endpoint = cidMatch ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cidMatch[1]}/record/JSON?record_type=3d` : `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(query)}/record/JSON?record_type=3d`;
  let resp;
  try {
    resp = await fetchImpl(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(PUBCHEM_TIMEOUT_MS)
    });
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: "PubChem 3D service unreachable",
      detail: err instanceof Error ? err.message : "Unable to reach PubChem PUG REST API."
    };
  }
  if (resp.status === 404) {
    return {
      ok: false,
      status: 422,
      error: "3D structure unavailable in PubChem",
      detail: `No 3D conformer was found in PubChem for "${query}". Paste Cartesian XYZ lines directly for custom/inorganic systems.`
    };
  }
  if (!resp.ok) {
    return {
      ok: false,
      status: 502,
      error: "PubChem lookup failed",
      detail: `PubChem returned HTTP ${resp.status} while looking up "${query}".`
    };
  }
  let body;
  try {
    body = await resp.json();
  } catch {
    return {
      ok: false,
      status: 502,
      error: "Invalid PubChem response",
      detail: "PubChem returned malformed JSON."
    };
  }
  const compound = body.PC_Compounds?.[0];
  if (!compound) {
    return {
      ok: false,
      status: 422,
      error: "Empty PubChem record",
      detail: `PubChem returned no compound record for "${query}".`
    };
  }
  const cid = typeof compound.id?.id?.cid === "number" ? compound.id.id.cid : null;
  const elements = compound.atoms?.element ?? [];
  const formula = readProp(compound.props, "Molecular Formula") || buildHillFormula(elements) || query;
  const iupacName = readProp(compound.props, "IUPAC Name", "Preferred") || query;
  const conformer = compound.coords?.[0]?.conformers?.[0];
  const xs = conformer?.x ?? [];
  const ys = conformer?.y ?? [];
  const zs = conformer?.z ?? [];
  if (elements.length === 0 || xs.length !== elements.length || ys.length !== elements.length || zs.length !== elements.length) {
    return {
      ok: false,
      status: 422,
      error: "Incomplete 3D coordinates",
      detail: `PubChem record for "${query}" lacks full 3D x/y/z coordinates.`,
      cid,
      formula
    };
  }
  if (elements.length > maxAtoms) {
    return {
      ok: false,
      status: 422,
      error: "Molecule exceeds atom limit",
      detail: `"${query}"${cid ? ` (PubChem CID ${cid}, ${formula})` : ""} has ${elements.length} atoms, exceeding the interactive ${maxAtoms}-atom limit.`,
      cid,
      formula,
      atom_count: elements.length
    };
  }
  const lines = [];
  for (let i = 0; i < elements.length; i++) {
    const symbol = Z_TO_ELEMENT.get(elements[i]);
    const x = Number(xs[i]);
    const y = Number(ys[i]);
    const z = Number(zs[i]);
    if (!symbol || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      return {
        ok: false,
        status: 422,
        error: "Invalid atomic data in PubChem 3D conformer",
        detail: `Encountered invalid atom Z=${String(elements[i])} or non-finite coordinates at index ${i + 1}.`
      };
    }
    lines.push(`${symbol.padEnd(2)} ${x.toFixed(6).padStart(11)} ${y.toFixed(6).padStart(11)} ${z.toFixed(6).padStart(11)}`);
  }
  const rawCharge = computeFormalCharge(compound);
  if (Math.abs(rawCharge) > 6) {
    return {
      ok: false,
      status: 422,
      error: "Charge exceeds supported range",
      detail: `PubChem compound charge ${rawCharge} is outside supported -6..+6 range.`
    };
  }
  return {
    ok: true,
    query,
    name: iupacName,
    cid,
    formula,
    atom_count: elements.length,
    charge: rawCharge,
    xyz: lines.join("\n"),
    source: "PubChem PUG REST 3D"
  };
}

// src/server/createApiApp.ts
var __dirname2 = path2.dirname(fileURLToPath2(import.meta.url));
var ALLOWED_METHODS = /* @__PURE__ */ new Set(["HF", "B3LYP"]);
var ALLOWED_BASES = /* @__PURE__ */ new Set(["sto-3g", "6-31g*"]);
var PYSCF_METHODS_SET = new Set(PYSCF_SUPPORTED_METHODS);
var PYSCF_BASES_SET = new Set(PYSCF_SUPPORTED_BASES);
var MAX_XYZ_LENGTH = 4096;
var ELEMENT_Z_MAP = new Map(
  ELEMENTS.map((el) => [el.symbol.toLowerCase(), el.z])
);
function isLlmProxyOriginAllowed(req) {
  const originHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (!originHeader) {
    return { allowed: true, echoOrigin: null };
  }
  let parsed;
  try {
    parsed = new URL(originHeader);
  } catch {
    return { allowed: false, echoOrigin: null };
  }
  const hostname = parsed.hostname.toLowerCase();
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  const reqHost = (req.headers.host || "").trim().toLowerCase().split(":")[0];
  const vercelHost = (process.env.VERCEL_URL || "").trim().toLowerCase().split(":")[0];
  const vercelProdHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim().toLowerCase().split(":")[0];
  const envAllowed = new Set(
    (process.env.ALLOWED_LLM_ORIGINS || "").split(",").map((s) => s.trim().toLowerCase().replace(/\/+$/, "")).filter(Boolean)
  );
  const normalizedOrigin = `${parsed.protocol}//${parsed.host}`.toLowerCase();
  if (isLocal || hostname === "suksma-alpha.vercel.app" || reqHost && hostname === reqHost || vercelHost && hostname === vercelHost || vercelProdHost && hostname === vercelProdHost || envAllowed.has(normalizedOrigin)) {
    return { allowed: true, echoOrigin: originHeader };
  }
  return { allowed: false, echoOrigin: null };
}
function annotateBuiltinFallback(result, reason) {
  const validation = result.validation ?? { status: "warn", checks: {}, notes: [] };
  const checks = { ...validation.checks ?? {}, fallback_used: true };
  const notes = Array.isArray(validation.notes) ? [...validation.notes] : [];
  if (!notes.some((n) => n.includes("Fallback notice:"))) {
    notes.push(`Fallback notice: ${reason}`);
  }
  return {
    ...result,
    fallback_used: true,
    fallback_reason: reason,
    validation: {
      ...validation,
      status: validation.status === "fail" ? "fail" : "warn",
      checks,
      notes
    }
  };
}
function getMaxAtomicNumber(spec) {
  let maxZ = 0;
  for (const atom of spec.atoms) {
    const z = ELEMENT_Z_MAP.get(atom.element.toLowerCase()) ?? 0;
    if (z > maxZ) maxZ = z;
  }
  return maxZ;
}
function shouldUseBuiltinForHeavyBasis(spec, method, basis, allowFallback) {
  if (!allowFallback) return false;
  if (!ALLOWED_METHODS.has(method) || !ALLOWED_BASES.has(basis)) return false;
  return getMaxAtomicNumber(spec) > 36;
}
function loadAgentManifestTemplate() {
  const candidates = [
    path2.join(__dirname2, "public", "agent-manifest.json"),
    path2.join(process.cwd(), "public", "agent-manifest.json"),
    path2.join(__dirname2, "..", "public", "agent-manifest.json"),
    path2.join(__dirname2, "..", "..", "public", "agent-manifest.json")
  ];
  for (const filePath of candidates) {
    try {
      if (fs2.existsSync(filePath)) {
        return JSON.parse(fs2.readFileSync(filePath, "utf8"));
      }
    } catch {
    }
  }
  return {
    version: 1,
    brand: "\u0938\u0942\u0915\u094D\u0937\u094D\u092E \xB7 S\u016Bk\u1E63ma Assistant",
    llm_router: {
      base_url: "/api/llm/v1",
      publisher_funded: true,
      mock: false
    }
  };
}
function toPyscfPayload(spec, method, basis) {
  return {
    molecule: spec.id,
    name: spec.name,
    formula: spec.formula,
    point_group: spec.pointGroup,
    is_symmetric_nonpolar: spec.isSymmetricNonpolar,
    experimental_dipole_d: spec.experimentalDipoleD,
    atoms: spec.atoms.map((a) => ({
      element: a.element,
      coordsAng: a.coordsAng
    })),
    charge: spec.charge,
    spin: spec.spin,
    method,
    basis
  };
}
var MAX_RATE_BUCKETS = 4096;
var rateBuckets = /* @__PURE__ */ new Map();
function rateLimit(maxRequests, windowMs, message, bucketName) {
  return (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${bucketName || req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      if (rateBuckets.size >= MAX_RATE_BUCKETS) {
        for (const [k, v] of rateBuckets) {
          if (now > v.resetAt) rateBuckets.delete(k);
        }
        if (rateBuckets.size >= MAX_RATE_BUCKETS) {
          const oldest = rateBuckets.keys().next().value;
          if (oldest !== void 0) rateBuckets.delete(oldest);
        }
      }
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      res.status(429).type("text/plain").send(message);
      return;
    }
    bucket.count += 1;
    next();
  };
}
function parseStrictIntParam(raw) {
  if (raw === void 0 || raw === null || raw === "") {
    return { ok: true, value: void 0 };
  }
  if (typeof raw === "number") {
    return Number.isInteger(raw) ? { ok: true, value: raw } : { ok: false };
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: void 0 };
    if (!/^[+-]?\d+$/.test(trimmed)) return { ok: false };
    const n = Number(trimmed);
    return Number.isInteger(n) ? { ok: true, value: n } : { ok: false };
  }
  return { ok: false };
}
function createApiApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  const PUBLIC_AGENTIC_FILES = /* @__PURE__ */ new Set([
    "/agent-manifest.json",
    "/quantum_chem.network.json",
    "/quantum_chem.hocon",
    "/links.json",
    "/agent-mcp.json",
    "/.well-known/nsdeploy.json",
    "/.well-known/nsdeploy-agent.json",
    "/.well-known/agent-card.json",
    "/.well-known/suksma-oracle-key.json",
    "/site-actions.js",
    "/bridge/agent-manifest.json",
    "/bridge/action-bridge.html",
    "/bridge/bridge-actions.js"
  ]);
  app.use((req, res, next) => {
    if (PUBLIC_AGENTIC_FILES.has(req.path) || req.path.startsWith("/runtime/")) {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
    }
    if (req.path.startsWith("/api/llm/")) {
      const originCheck = isLlmProxyOriginAllowed(req);
      res.setHeader("Vary", "Origin");
      if (!originCheck.allowed) {
        if (req.method === "OPTIONS") {
          res.status(403).end();
          return;
        }
        res.status(403).type("text/plain").send(
          "Cross-origin access to this publisher-funded LLM proxy is disabled. Use your own API key in AI model settings."
        );
        return;
      }
      if (originCheck.echoOrigin) {
        res.setHeader("Access-Control-Allow-Origin", originCheck.echoOrigin);
      }
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
    } else if (req.path.startsWith("/api/") || req.path === "/mcp") {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version"
      );
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
    }
    if (req.path === "/runtime/sandbox-worker.js") {
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"
      );
    }
    if (req.path.startsWith("/bridge/")) {
      res.removeHeader("X-Frame-Options");
      res.setHeader("Content-Security-Policy", "frame-ancestors *");
    }
    next();
  });
  app.use(express.json({ limit: "256kb" }));
  app.use((err, req, res, next) => {
    const parseErr = err;
    if (parseErr && (parseErr.type === "entity.parse.failed" || parseErr.status === 400)) {
      if (req.path === "/api/mcp" || req.path === "/mcp") {
        res.status(400).json({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error: malformed JSON request body." }
        });
        return;
      }
      res.status(400).json({
        error: "Invalid JSON",
        detail: "Request body must be valid JSON."
      });
      return;
    }
    if (parseErr && (parseErr.type === "entity.too.large" || parseErr.status === 413)) {
      res.status(413).json({
        error: "Payload too large",
        detail: "JSON request body must be 256 KB or smaller."
      });
      return;
    }
    next(err);
  });
  const manifestRaw = loadAgentManifestTemplate();
  const MAX_CALC_CACHE = 256;
  const CALC_CACHE_TTL_MS = 6 * 60 * 60 * 1e3;
  const calcCache2 = /* @__PURE__ */ new Map();
  app.get("/.well-known/suksma-oracle-key.json", (_req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "no-store");
    res.json(getOraclePublicKeyDocument());
  });
  app.get("/agent-manifest.json", (req, res) => {
    const resolvedBaseUrl = resolveManifestRouterBaseUrl({
      forwardedHost: req.get("x-forwarded-host"),
      forwardedProto: req.get("x-forwarded-proto"),
      host: req.get("host"),
      protocol: req.protocol,
      origin: req.get("origin"),
      referer: req.get("referer"),
      secFetchSite: req.get("sec-fetch-site")
    });
    const baseRouter = manifestRaw.llm_router && typeof manifestRaw.llm_router === "object" ? manifestRaw.llm_router : {};
    const dynamicManifest = {
      ...manifestRaw,
      llm_router: {
        ...baseRouter,
        base_url: resolvedBaseUrl
      }
    };
    res.setHeader("Cache-Control", "no-store");
    res.json(dynamicManifest);
  });
  app.get("/api/health", async (_req, res) => {
    const pyscf = await probePyscfHealth();
    const oracleDoc = getOraclePublicKeyDocument();
    res.json({
      status: "ok",
      engine: pyscf.reachable ? "pyscf" : "builtin-ts",
      pyscf,
      oracle_signed: Boolean(oracleDoc.configured),
      llm_provider: "gemini",
      default_model: DEFAULT_GEMINI_MODEL,
      gemini_proxy_ready: Boolean(process.env.GEMINI_API_KEY)
    });
  });
  const buildCapabilitiesPayload = async () => {
    const pyscf = await probePyscfHealth();
    const availableMethods = pyscf.reachable ? pyscf.methods : Array.from(ALLOWED_METHODS);
    const availableBases = pyscf.reachable ? pyscf.bases : Array.from(ALLOWED_BASES);
    return {
      name: "quantum_chem_agent",
      version: "0.3.0",
      spec_profile: "Open Agentic Web MVP Profile 0.3",
      description: "Deterministic ab-initio quantum chemistry engine supporting genuine PySCF (when PYSCF_SERVICE_URL is attached) with an automatic built-in RHF/UHF/RKS/UKS fallback, custom XYZ geometries, charge, spin multiplicity, and Molden round-trip validation.",
      solver_engine: {
        active: pyscf.reachable ? "pyscf" : "builtin-ts",
        label: pyscf.reachable ? `PySCF ${pyscf.version || ""}`.trim() : "Built-in TS Solver",
        pyscf_configured: pyscf.configured,
        pyscf_reachable: pyscf.reachable,
        pyscf_version: pyscf.version,
        pyscf_provider: pyscf.hosting_provider,
        pyscf_host: pyscf.service_host,
        execution_topology: pyscf.reachable ? `Frontend & /api/* proxy run on this site, dispatching PySCF computations server-side to \u0938\u0942\u0915\u094D\u0937\u094D\u092E \xB7 S\u016Bk\u1E63ma's dedicated compute backend on ${pyscf.hosting_provider || "remote Python service"}${pyscf.service_host ? ` (${pyscf.service_host})` : ""}; Built-in TS SCF/DFT fallback runs in Node.js.` : "Built-in TS SCF/DFT solver executes directly inside this site Node.js runtime (remote PySCF microservice not attached).",
        allow_fallback: pyscf.allow_fallback,
        available_methods: availableMethods,
        available_bases: availableBases
      },
      supported_elements_count: ELEMENTS.length,
      element_range: "Z=1 (H) through Z=118 (Og)",
      basis_models: pyscf.reachable ? {
        all_electron: "PySCF spherical-harmonic STO-3G, 3-21G, 6-31G*, cc-pVDZ",
        valence_ecp: "PySCF def2-SVP / def2-TZVP with Stuttgart-Dresden ECPs for Z=37..86 (Rb..Rn)"
      } : {
        all_electron: "Z=1..36 (H..Kr) full-electron STO-3G and 6-31G* (exact Gaussian library for H..Ne)",
        valence_ecp: "Z=37..118 (Rb..Og) approximate scalar valence ECP + core-repulsion projector"
      },
      custom_geometry: {
        format: "XYZ Cartesian coordinates (Symbol x y z in Angstroms)",
        max_atoms: 25,
        charge_range: [-6, 6],
        spin_2s_range: [0, 12]
      },
      supported_molecules: SUPPORTED_MOLECULES.map((id) => ({
        id,
        name: MOLECULES[id].name,
        formula: MOLECULES[id].formula,
        smiles: MOLECULES[id].smiles,
        point_group: MOLECULES[id].pointGroup,
        experimental_dipole_debye: MOLECULES[id].experimentalDipoleD
      })),
      benchmark_molecules: BENCHMARK_MOLECULES,
      supported_methods: pyscf.reachable ? [
        ...SUPPORTED_METHODS,
        {
          type: "PBE",
          basis: "def2-svp",
          label: "PBE / def2-SVP",
          description: "Pure GGA DFT via PySCF with Stuttgart-Dresden ECPs for Z=37..86"
        },
        {
          type: "PBE0",
          basis: "def2-tzvp",
          label: "PBE0 / def2-TZVP",
          description: "Hybrid GGA DFT via PySCF with triple-zeta valence + ECPs for Z=37..86"
        },
        {
          type: "B3LYP",
          basis: "def2-svp",
          label: "B3LYP / def2-SVP",
          description: "Hybrid DFT via PySCF with Stuttgart-Dresden ECPs for heavy elements (Rb..Rn)"
        },
        {
          type: "HF",
          basis: "cc-pvdz",
          label: "HF / cc-pVDZ",
          description: "Dunning correlation-consistent double-zeta Hartree-Fock via PySCF"
        }
      ] : SUPPORTED_METHODS,
      heavy_element_policy: {
        pyscf_ecp_range: "Z=1..86 (use def2-svp or def2-tzvp for Z=37..86 Stuttgart-Dresden ECPs)",
        builtin_fallback_range: 'Z=87..118 (Fr..Og) and Z>36 on sto-3g/6-31g* route to the qualitative non-relativistic built-in TS scalar ECP fallback with validation.status="warn" and fallback_reason.'
      },
      validation_checks: [
        "scf_converged (DIIS RHF/UHF energy + density matrix convergence)",
        "symmetry_zero_dipole (|mu| < 0.01 D for atomic, Td, D2h, D6h, D_inf_h systems)",
        "molden_roundtrip (Alpha/Beta Molden [GTO]/[MO] serialization & orbital/electron audit; also exposed as iodata_roundtrip)",
        "experimental_dipole_comparison (informational comparison vs NIST gas-phase values)"
      ],
      output_schema: {
        molecule: "string",
        formula: "string",
        engine: "string",
        engine_mode: "pyscf | builtin-ts",
        method: availableMethods.join(" | "),
        spin_treatment: "RHF | UHF | RKS | UKS",
        basis: availableBases.join(" | "),
        charge: "number",
        spin: "number (2S)",
        multiplicity: "number (2S + 1)",
        energy_hartree: "number",
        homo_ev: "number",
        lumo_ev: "number",
        gap_ev: "number",
        dipole_debye: "number",
        s2_expectation: "number | undefined",
        time_seconds: "number",
        converged: "boolean",
        validation: "{ status: pass|warn|fail, checks: object, notes: string[] }"
      },
      manifest_url: "/agent-manifest.json",
      network_url: "/quantum_chem.network.json",
      mcp_url: "/api/mcp"
    };
  };
  app.get("/api/capabilities", async (_req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.json(await buildCapabilitiesPayload());
  });
  const calculateRateLimit = rateLimit(
    100,
    10 * 60 * 1e3,
    "Compute rate limit reached. Please wait a moment."
  );
  const executeCalculation = async (rawInput) => {
    if (Array.isArray(rawInput.molecule) || Array.isArray(rawInput.element) || Array.isArray(rawInput.name) || Array.isArray(rawInput.xyz) || Array.isArray(rawInput.charge) || Array.isArray(rawInput.spin) || Array.isArray(rawInput.method) || Array.isArray(rawInput.basis)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "Duplicate parameter",
          detail: "Each calculation parameter must be provided at most once."
        }
      };
    }
    const readStr = (val) => typeof val === "string" ? val : "";
    const molecule = readStr(rawInput.molecule).trim();
    const element = readStr(rawInput.element).trim();
    const name = readStr(rawInput.name).trim();
    const xyz = typeof rawInput.xyz === "string" ? rawInput.xyz : void 0;
    const parsedCharge = parseStrictIntParam(rawInput.charge);
    if (!parsedCharge.ok) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "Invalid charge",
          detail: "Charge must be an integer between -6 and +6."
        }
      };
    }
    const parsedSpin = parseStrictIntParam(rawInput.spin);
    if (!parsedSpin.ok || parsedSpin.value !== void 0 && parsedSpin.value < 0) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "Invalid spin",
          detail: "Spin (2S) must be a non-negative integer between 0 and 12."
        }
      };
    }
    const charge = parsedCharge.value;
    const spin = parsedSpin.value;
    const method = (readStr(rawInput.method) || "B3LYP").toUpperCase().trim();
    const basis = (readStr(rawInput.basis) || "6-31g*").toLowerCase().trim();
    if (xyz && xyz.length > MAX_XYZ_LENGTH) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "XYZ input too large",
          detail: `XYZ geometry must be ${MAX_XYZ_LENGTH} characters or fewer.`
        }
      };
    }
    const pyscfConfig = readPyscfConfig();
    const methodSet = pyscfConfig.baseUrl ? PYSCF_METHODS_SET : ALLOWED_METHODS;
    const basisSet = pyscfConfig.baseUrl ? PYSCF_BASES_SET : ALLOWED_BASES;
    if (!methodSet.has(method)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "Unsupported method",
          detail: `Method "${readStr(rawInput.method)}" is not supported. Supported: ${Array.from(methodSet).join(", ")}.`
        }
      };
    }
    if (!basisSet.has(basis)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "Unsupported basis set",
          detail: `Basis "${readStr(rawInput.basis)}" is not supported. Supported: ${Array.from(basisSet).join(", ")}.`
        }
      };
    }
    if (charge !== void 0 && !Number.isInteger(charge)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "Invalid charge",
          detail: "Charge must be an integer between -6 and +6."
        }
      };
    }
    if (spin !== void 0 && (!Number.isInteger(spin) || spin < 0)) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "Invalid spin",
          detail: "Spin (2S) must be a non-negative integer between 0 and 12."
        }
      };
    }
    let resolvedSpec;
    try {
      resolvedSpec = resolveSystemSpec({
        molecule: molecule || void 0,
        element: element || void 0,
        name: name || void 0,
        xyz,
        charge,
        spin
      });
    } catch (err) {
      return {
        ok: false,
        status: 422,
        error: {
          error: "Unsupported or invalid chemical system",
          detail: err instanceof Error ? err.message : String(err)
        }
      };
    }
    const cacheKey = computeCalcCacheKey({
      molecule: resolvedSpec.id,
      isSymmetricNonpolar: resolvedSpec.isSymmetricNonpolar,
      experimentalDipoleD: resolvedSpec.experimentalDipoleD,
      atoms: resolvedSpec.atoms.map((a) => ({ element: a.element, coordsAng: a.coordsAng })),
      charge: resolvedSpec.charge,
      spin: resolvedSpec.spin,
      method,
      basis,
      engineTag: pyscfConfig.baseUrl ? shouldUseBuiltinForHeavyBasis(resolvedSpec, method, basis, pyscfConfig.allowFallback) ? "builtin-heavy" : `pyscf:${pyscfConfig.baseUrl}` : "builtin-ts"
    });
    const nowMs = Date.now();
    const cachedEntry = calcCache2.get(cacheKey);
    if (cachedEntry && cachedEntry.expiresAt > nowMs) {
      calcCache2.delete(cacheKey);
      calcCache2.set(cacheKey, cachedEntry);
      return { ok: true, data: { ...cachedEntry.data, cache_hit: true } };
    }
    const storeAndReceipt = (rawData) => {
      const receipt = signCalculationReceipt(rawData);
      const finalized = { ...rawData, cache_hit: false, receipt };
      if (calcCache2.size >= MAX_CALC_CACHE) {
        const oldest = calcCache2.keys().next().value;
        if (oldest !== void 0) calcCache2.delete(oldest);
      }
      calcCache2.set(cacheKey, { data: finalized, expiresAt: Date.now() + CALC_CACHE_TTL_MS });
      return finalized;
    };
    let fallbackReason = null;
    if (pyscfConfig.baseUrl) {
      const useBuiltinHeavy = shouldUseBuiltinForHeavyBasis(
        resolvedSpec,
        method,
        basis,
        pyscfConfig.allowFallback
      );
      if (useBuiltinHeavy) {
        const maxZ = getMaxAtomicNumber(resolvedSpec);
        fallbackReason = maxZ > 86 ? `Element Z=${maxZ} exceeds PySCF def2-ECP coverage (Z=1..86); used qualitative non-relativistic built-in TS scalar ECP.` : `PySCF ${basis} lacks all-electron parameters for Z=${maxZ} (>36); used built-in TS scalar valence ECP. Choose def2-svp or def2-tzvp for PySCF Stuttgart-Dresden ECPs.`;
      } else {
        const pyscfRes = await requestPyscfCalculation(
          toPyscfPayload(resolvedSpec, method, basis),
          pyscfConfig
        );
        if (pyscfRes.ok) {
          return {
            ok: true,
            data: storeAndReceipt(pyscfRes.data)
          };
        }
        const builtinCompatible = ALLOWED_METHODS.has(method) && ALLOWED_BASES.has(basis);
        if (!pyscfRes.fallbackAllowed || !builtinCompatible) {
          return {
            ok: false,
            status: pyscfRes.status,
            error: {
              error: pyscfRes.error,
              detail: builtinCompatible ? pyscfRes.detail : `${pyscfRes.detail} (${method}/${basis} requires the connected PySCF service.)`
            }
          };
        }
        fallbackReason = `PySCF backend unavailable (${pyscfRes.error}); used built-in TS fallback solver.`;
      }
    }
    try {
      const result = await calculateAsync({
        molecule: molecule || void 0,
        element: element || void 0,
        name: name || void 0,
        xyz,
        charge,
        spin,
        method,
        basis
      });
      const tagged = tagBuiltinFallback(result);
      const finalRaw = fallbackReason ? annotateBuiltinFallback(tagged, fallbackReason) : tagged;
      return { ok: true, data: storeAndReceipt(finalRaw) };
    } catch (err) {
      return {
        ok: false,
        status: 500,
        error: {
          error: "Calculation failed",
          detail: err instanceof Error ? err.message : String(err)
        }
      };
    }
  };
  const handleCalculate = async (rawInput, res) => {
    const outcome = await executeCalculation(rawInput);
    if (!outcome.ok) {
      res.status(outcome.status).json(outcome.error);
      return;
    }
    res.json(outcome.data);
  };
  app.get(
    "/api/calculate",
    calculateRateLimit,
    (req, res) => handleCalculate(req.query ?? {}, res)
  );
  app.post(
    "/api/calculate",
    calculateRateLimit,
    (req, res) => handleCalculate(req.body ?? {}, res)
  );
  app.post(
    "/api/figures/pdf",
    rateLimit(20, 10 * 60 * 1e3, "PDF figure rate limit reached. Please wait a moment."),
    async (req, res) => {
      const rawInput = req.body ?? {};
      const readStr = (val) => typeof val === "string" ? val : "";
      const molecule = readStr(rawInput.molecule).trim();
      const element = readStr(rawInput.element).trim();
      const name = readStr(rawInput.name).trim();
      const xyz = typeof rawInput.xyz === "string" ? rawInput.xyz : void 0;
      const parsedCharge = parseStrictIntParam(rawInput.charge);
      const parsedSpin = parseStrictIntParam(rawInput.spin);
      if (!parsedCharge.ok) {
        res.status(422).json({ error: "Invalid charge", detail: "Charge must be an integer between -6 and +6." });
        return;
      }
      if (!parsedSpin.ok || parsedSpin.value !== void 0 && parsedSpin.value < 0) {
        res.status(422).json({ error: "Invalid spin", detail: "Spin (2S) must be an integer between 0 and 12." });
        return;
      }
      const method = (readStr(rawInput.method) || "B3LYP").toUpperCase().trim();
      const basis = (readStr(rawInput.basis) || "6-31g*").toLowerCase().trim();
      if (!PYSCF_METHODS_SET.has(method) || !PYSCF_BASES_SET.has(basis)) {
        res.status(422).json({ error: "Unsupported method or basis", detail: "Provide a supported PySCF method and basis." });
        return;
      }
      if (xyz && xyz.length > MAX_XYZ_LENGTH) {
        res.status(422).json({ error: "XYZ input too large", detail: `XYZ geometry must be ${MAX_XYZ_LENGTH} characters or fewer.` });
        return;
      }
      const pyscfConfig = readPyscfConfig();
      if (!pyscfConfig.baseUrl) {
        res.status(503).json({
          error: "PySCF service not configured",
          detail: "Client vector PDF fallback should be used when PYSCF_SERVICE_URL is unset."
        });
        return;
      }
      let resolvedSpec;
      try {
        resolvedSpec = resolveSystemSpec({
          molecule: molecule || void 0,
          element: element || void 0,
          name: name || void 0,
          xyz,
          charge: parsedCharge.value,
          spin: parsedSpin.value
        });
      } catch (err) {
        res.status(422).json({
          error: "Unsupported or invalid chemical system",
          detail: err instanceof Error ? err.message : String(err)
        });
        return;
      }
      const rawPng = typeof rawInput.structure_png_b64 === "string" && rawInput.structure_png_b64.length <= 22e4 && rawInput.structure_png_b64.startsWith("data:image/png;base64,") ? rawInput.structure_png_b64 : void 0;
      const pdfRes = await requestPyscfFiguresPdf(
        {
          ...toPyscfPayload(resolvedSpec, method, basis),
          ...rawPng ? { structure_png_b64: rawPng } : {}
        },
        pyscfConfig
      );
      if (!pdfRes.ok) {
        res.status(pdfRes.status).json({ error: pdfRes.error, detail: pdfRes.detail });
        return;
      }
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${pdfRes.filename}"`);
      res.setHeader("X-Suksma-Pdf-Engine", "matplotlib");
      res.status(200).send(pdfRes.pdfBuffer);
    }
  );
  app.post(
    "/api/benchmark",
    rateLimit(20, 10 * 60 * 1e3, "Benchmark rate limit reached. Please wait a moment."),
    async (req, res) => {
      const body = req.body ?? {};
      const rawMolecules = Array.isArray(body.molecules) ? body.molecules : BENCHMARK_MOLECULES;
      const rawMethods = Array.isArray(body.methods) ? body.methods : [
        { type: "HF", basis: "sto-3g" },
        { type: "B3LYP", basis: "6-31g*" }
      ];
      if (rawMolecules.length < 1 || rawMolecules.length > 7) {
        res.status(422).json({
          error: "Invalid molecules list",
          detail: "Provide between 1 and 7 supported molecules or element symbols."
        });
        return;
      }
      if (rawMethods.length < 1 || rawMethods.length > 4) {
        res.status(422).json({
          error: "Invalid methods list",
          detail: "Provide between 1 and 4 method/basis specifications."
        });
        return;
      }
      const pyscfConfig = readPyscfConfig();
      const methodSet = pyscfConfig.baseUrl ? PYSCF_METHODS_SET : ALLOWED_METHODS;
      const basisSet = pyscfConfig.baseUrl ? PYSCF_BASES_SET : ALLOWED_BASES;
      const resolvedSpecs = [];
      const fallbackTargets = [];
      for (const m of rawMolecules) {
        if (m && typeof m === "object" && !Array.isArray(m)) {
          const obj = m;
          const objCharge = parseStrictIntParam(obj.charge);
          const objSpin = parseStrictIntParam(obj.spin);
          if (!objCharge.ok) {
            res.status(422).json({
              error: "Invalid charge in benchmark",
              detail: "Charge must be an integer between -6 and +6."
            });
            return;
          }
          if (!objSpin.ok || objSpin.value !== void 0 && objSpin.value < 0) {
            res.status(422).json({
              error: "Invalid spin in benchmark",
              detail: "Spin (2S) must be a non-negative integer between 0 and 12."
            });
            return;
          }
          const xyzStr = typeof obj.xyz === "string" ? obj.xyz : void 0;
          if (xyzStr && xyzStr.length > MAX_XYZ_LENGTH) {
            res.status(422).json({
              error: "XYZ input too large",
              detail: `XYZ geometry must be ${MAX_XYZ_LENGTH} characters or fewer.`
            });
            return;
          }
          const reqObj = {
            molecule: typeof obj.molecule === "string" ? obj.molecule.trim() : void 0,
            name: typeof obj.name === "string" ? obj.name.trim() : void 0,
            xyz: xyzStr,
            charge: objCharge.value,
            spin: objSpin.value
          };
          try {
            resolvedSpecs.push(resolveSystemSpec(reqObj));
            fallbackTargets.push(reqObj);
            continue;
          } catch (err) {
            if (!reqObj.xyz && reqObj.molecule) {
              const pub = await resolveMoleculeFromPubchem(reqObj.molecule);
              if (pub.ok) {
                try {
                  const pubReq = {
                    molecule: reqObj.molecule,
                    name: pub.name || reqObj.molecule,
                    xyz: pub.xyz,
                    charge: reqObj.charge ?? pub.charge,
                    spin: reqObj.spin
                  };
                  resolvedSpecs.push(resolveSystemSpec(pubReq));
                  fallbackTargets.push(pubReq);
                  continue;
                } catch (pubErr) {
                  res.status(422).json({
                    error: "Unsupported molecule or element in benchmark",
                    detail: pubErr instanceof Error ? pubErr.message : String(pubErr)
                  });
                  return;
                }
              }
            }
            res.status(422).json({
              error: "Unsupported molecule or element in benchmark",
              detail: err instanceof Error ? err.message : `Unsupported target: ${JSON.stringify(m)}`
            });
            return;
          }
        }
        const id = typeof m === "string" ? m.trim() : "";
        try {
          const spec = resolveSystemSpec({ molecule: id });
          resolvedSpecs.push(spec);
          fallbackTargets.push({ molecule: spec.id });
        } catch (err) {
          if (id) {
            const pub = await resolveMoleculeFromPubchem(id);
            if (pub.ok) {
              try {
                const pubReq = {
                  molecule: id,
                  name: pub.name || id,
                  xyz: pub.xyz,
                  charge: pub.charge
                };
                resolvedSpecs.push(resolveSystemSpec(pubReq));
                fallbackTargets.push(pubReq);
                continue;
              } catch (xyzErr) {
                res.status(422).json({
                  error: "Unsupported molecule or element in benchmark",
                  detail: xyzErr instanceof Error ? xyzErr.message : String(xyzErr)
                });
                return;
              }
            }
          }
          res.status(422).json({
            error: "Unsupported molecule or element in benchmark",
            detail: err instanceof Error ? err.message : `Unsupported target: ${String(m)}`
          });
          return;
        }
      }
      const requestedMethods = [];
      for (const spec of rawMethods) {
        const type = typeof spec?.type === "string" ? spec.type.toUpperCase().trim() : "";
        const basis = typeof spec?.basis === "string" ? spec.basis.toLowerCase().trim() : "";
        if (!methodSet.has(type) || !basisSet.has(basis)) {
          res.status(422).json({
            error: "Unsupported method/basis in benchmark",
            detail: `Unsupported spec: ${JSON.stringify(spec)}`
          });
          return;
        }
        requestedMethods.push({ type, basis });
      }
      if (pyscfConfig.baseUrl) {
        const pairs = [];
        for (let si = 0; si < resolvedSpecs.length; si++) {
          const sys = resolvedSpecs[si];
          const target = fallbackTargets[si];
          for (const m of requestedMethods) {
            const forceBuiltin = shouldUseBuiltinForHeavyBasis(
              sys,
              m.type,
              m.basis,
              pyscfConfig.allowFallback
            );
            const maxZ = getMaxAtomicNumber(sys);
            const builtinReason = maxZ > 86 ? `Element Z=${maxZ} exceeds PySCF def2-ECP coverage (Z=1..86); used qualitative non-relativistic built-in TS scalar ECP.` : `PySCF ${m.basis} lacks all-electron parameters for Z=${maxZ} (>36); used built-in TS scalar valence ECP. Choose def2-svp or def2-tzvp for PySCF Stuttgart-Dresden ECPs.`;
            pairs.push({ idx: pairs.length, sys, target, m, forceBuiltin, builtinReason });
          }
        }
        const pyscfPairs = pairs.filter((p) => !p.forceBuiltin);
        const heavyPairs = pairs.filter((p) => p.forceBuiltin);
        const orderedResults = new Array(pairs.length).fill(null);
        let totalTime = 0;
        let pyscfCount = 0;
        let fallbackCount = 0;
        if (pyscfPairs.length > 0) {
          const pyscfItems = pyscfPairs.map((p) => toPyscfPayload(p.sys, p.m.type, p.m.basis));
          const pyscfRes = await requestPyscfBenchmark(pyscfItems, pyscfConfig);
          if (pyscfRes.ok) {
            totalTime += pyscfRes.data.summary.total_time_seconds ?? 0;
            for (let i = 0; i < pyscfPairs.length; i++) {
              orderedResults[pyscfPairs[i].idx] = pyscfRes.data.results[i];
              pyscfCount += 1;
            }
          } else {
            const allBuiltinCompatible = pyscfPairs.every(
              (p) => ALLOWED_METHODS.has(p.m.type) && ALLOWED_BASES.has(p.m.basis)
            );
            if (!pyscfRes.fallbackAllowed || !allBuiltinCompatible) {
              res.status(pyscfRes.status).json({
                error: pyscfRes.error,
                detail: pyscfRes.detail
              });
              return;
            }
            const reason = `PySCF backend unavailable (${pyscfRes.error}); used built-in TS fallback solver.`;
            for (const p of pyscfPairs) {
              const fb = await benchmarkAsync([p.target], [{ type: p.m.type, basis: p.m.basis }]);
              totalTime += fb.summary.total_time_seconds ?? 0;
              orderedResults[p.idx] = annotateBuiltinFallback(
                tagBuiltinFallback(fb.results[0]),
                reason
              );
              fallbackCount += 1;
            }
          }
        }
        for (const p of heavyPairs) {
          const fb = await benchmarkAsync([p.target], [{ type: p.m.type, basis: p.m.basis }]);
          totalTime += fb.summary.total_time_seconds ?? 0;
          orderedResults[p.idx] = annotateBuiltinFallback(
            tagBuiltinFallback(fb.results[0]),
            p.builtinReason
          );
          fallbackCount += 1;
        }
        const merged = orderedResults.filter((r) => r !== null);
        res.json({
          results: merged,
          csv_url: "/api/results/csv",
          json_url: "/api/results/json",
          summary: {
            total_calculations: merged.length,
            passed: merged.filter((r) => r.validation?.status === "pass").length,
            warned: merged.filter((r) => r.validation?.status === "warn").length,
            failed: merged.filter((r) => r.validation?.status === "fail").length,
            total_time_seconds: Number(totalTime.toFixed(4)),
            pyscf_count: pyscfCount,
            fallback_count: fallbackCount
          }
        });
        return;
      }
      try {
        const result = await benchmarkAsync(
          fallbackTargets,
          requestedMethods
        );
        res.json({
          ...result,
          results: result.results.map(tagBuiltinFallback)
        });
      } catch (err) {
        res.status(500).json({
          error: "Benchmark failed",
          detail: err instanceof Error ? err.message : String(err)
        });
      }
    }
  );
  let canonicalPresetBenchmark = null;
  const getCanonicalPresetBenchmark = async () => {
    if (!canonicalPresetBenchmark) {
      const bench = await benchmarkAsync(BENCHMARK_MOLECULES, [
        { type: "HF", basis: "sto-3g" },
        { type: "B3LYP", basis: "6-31g*" }
      ]);
      canonicalPresetBenchmark = bench.results.map(tagBuiltinFallback);
    }
    return canonicalPresetBenchmark;
  };
  app.get("/api/results/csv", async (_req, res) => {
    const results = await getCanonicalPresetBenchmark();
    const csv = formatBenchmarkCsv(results);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="quantum_chem_benchmark.csv"');
    res.send(csv);
  });
  app.get("/api/results/json", async (_req, res) => {
    const results = await getCanonicalPresetBenchmark();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="quantum_chem_benchmark.json"');
    res.send(JSON.stringify(results, null, 2));
  });
  app.post("/api/validate-molden", (req, res) => {
    const text = typeof req.body?.molden === "string" ? req.body.molden : "";
    if (!text.includes("[Molden Format]")) {
      res.status(422).json({ error: "Invalid Molden payload: missing [Molden Format] header" });
      return;
    }
    const parsed = parseMolden(text);
    res.json({ valid: true, parsed });
  });
  app.get(
    "/api/resolve-molecule",
    rateLimit(60, 10 * 60 * 1e3, "Molecule lookup rate limit reached. Please wait a moment."),
    async (req, res) => {
      const rawQuery = typeof req.query.name === "string" ? req.query.name : typeof req.query.query === "string" ? req.query.query : "";
      const resolved = await resolveMoleculeFromPubchem(rawQuery);
      if (!resolved.ok) {
        res.status(resolved.status).json({
          error: resolved.error,
          detail: resolved.detail,
          ...resolved.cid !== void 0 ? { cid: resolved.cid } : {},
          ...resolved.formula !== void 0 ? { formula: resolved.formula } : {},
          ...resolved.atom_count !== void 0 ? { atom_count: resolved.atom_count } : {}
        });
        return;
      }
      res.json(resolved);
    }
  );
  const mcpRateLimit = rateLimit(
    60,
    10 * 60 * 1e3,
    "MCP rate limit reached. Please wait a moment.",
    "/mcp"
  );
  const mcpPostHandler = async (req, res) => {
    const protoHeaderRaw = req.headers["mcp-protocol-version"];
    const protoHeader = typeof protoHeaderRaw === "string" ? protoHeaderRaw.trim() : "";
    if (protoHeader && !SUPPORTED_MCP_VERSIONS.has(protoHeader)) {
      res.status(400).json({
        error: "Unsupported MCP-Protocol-Version",
        received: protoHeader,
        supported: Array.from(SUPPORTED_MCP_VERSIONS)
      });
      return;
    }
    res.setHeader("MCP-Protocol-Version", protoHeader || MCP_PROTOCOL_VERSION);
    const resolveAndCalculate = async (args) => {
      let calcInput = { ...args };
      let pubchemMeta = null;
      let outcome = await executeCalculation(calcInput);
      if (!outcome.ok && outcome.error.error === "Unsupported or invalid chemical system" && !calcInput.xyz && typeof calcInput.molecule === "string" && calcInput.molecule.trim()) {
        const resolved = await resolveMoleculeFromPubchem(calcInput.molecule);
        if (!resolved.ok) {
          return {
            ok: false,
            status: resolved.status,
            error: { error: resolved.error, detail: resolved.detail }
          };
        }
        pubchemMeta = {
          pubchem_cid: resolved.cid,
          pubchem_formula: resolved.formula,
          pubchem_source: resolved.source
        };
        calcInput = {
          ...calcInput,
          xyz: resolved.xyz,
          charge: calcInput.charge !== void 0 && calcInput.charge !== null ? calcInput.charge : resolved.charge
        };
        outcome = await executeCalculation(calcInput);
      }
      if (!outcome.ok) {
        return outcome;
      }
      return {
        ok: true,
        data: pubchemMeta ? { ...outcome.data, ...pubchemMeta } : outcome.data
      };
    };
    const dispatch = await handleMcpJsonRpc(req.body, {
      getCapabilities: buildCapabilitiesPayload,
      listSupportedElements: ({ period, category, ecpOnly }) => {
        const catNorm = category?.toLowerCase();
        const filtered = ELEMENTS.filter((el) => {
          if (period !== void 0 && el.period !== period) return false;
          if (catNorm && el.category.toLowerCase() !== catNorm) return false;
          if (ecpOnly && el.ecpCoreElectrons <= 0) return false;
          return true;
        });
        return {
          count: filtered.length,
          ecp_note: "Elements Z=37..86 (Rb..Rn) use Stuttgart-Dresden ECPs with def2-svp / def2-tzvp on PySCF; Z<=36 are all-electron.",
          elements: filtered.map((el) => ({
            z: el.z,
            symbol: el.symbol,
            name: el.name,
            period: el.period,
            category: el.category,
            default_two_s: el.twoS,
            ecp_core_electrons: el.ecpCoreElectrons,
            recommended_basis: el.z >= 37 && el.z <= 86 ? "def2-svp" : "6-31g*"
          }))
        };
      },
      resolveMoleculeGeometry: async (query) => await resolveMoleculeFromPubchem(query),
      verifyMoleculeProperties: resolveAndCalculate,
      compareMolecules: async ({ molecules, methods }) => {
        const results = [];
        for (const mol of molecules.slice(0, 3)) {
          for (const mb of methods.slice(0, 2)) {
            const out = await resolveAndCalculate({
              molecule: mol,
              method: mb.type,
              basis: mb.basis
            });
            if (!out.ok) {
              results.push({
                molecule: mol,
                method: mb.type,
                basis: mb.basis,
                ok: false,
                error: out.error
              });
            } else {
              const d = out.data;
              const valObj = d.validation && typeof d.validation === "object" ? d.validation : void 0;
              results.push({
                molecule: d.molecule ?? mol,
                formula: d.formula,
                engine_mode: d.engine_mode,
                method: d.method ?? mb.type,
                basis: d.basis ?? mb.basis,
                energy_hartree: d.energy_hartree,
                homo_ev: d.homo_ev,
                lumo_ev: d.lumo_ev,
                gap_ev: d.gap_ev,
                dipole_debye: d.dipole_debye,
                validation_status: valObj?.status ?? "unknown",
                validation: valObj ?? { status: "unknown", checks: {}, notes: [] },
                receipt: d.receipt ?? null,
                ok: true
              });
            }
          }
        }
        return {
          ok: true,
          data: {
            count: results.length,
            cap: "max 3 molecules x 2 methods (6 runs)",
            results
          }
        };
      },
      verifyReceipt: (receipt) => verifyReceiptServerSide(receipt)
    });
    if (dispatch.body === null) {
      res.status(dispatch.httpStatus).end();
      return;
    }
    res.status(dispatch.httpStatus).json(dispatch.body);
  };
  const mcpGetHandler = (_req, res) => {
    res.setHeader("Allow", "POST, OPTIONS");
    res.status(405).json({
      error: "Method Not Allowed",
      detail: "Use HTTP POST with JSON-RPC 2.0 (Streamable HTTP MCP) against /api/mcp or /mcp.",
      protocol: "2025-06-18",
      manifest_url: "/agent-mcp.json"
    });
  };
  app.post("/api/mcp", mcpRateLimit, mcpPostHandler);
  app.post("/mcp", mcpRateLimit, mcpPostHandler);
  app.get("/api/mcp", mcpGetHandler);
  app.get("/mcp", mcpGetHandler);
  app.delete("/api/mcp", mcpGetHandler);
  app.delete("/mcp", mcpGetHandler);
  app.get("/api/llm/v1/models", (_req, res) => {
    res.json({
      object: "list",
      data: Array.from(ALLOWED_GEMINI_MODELS).map((id) => ({
        id,
        object: "model",
        owned_by: "Google Gemini"
      }))
    });
  });
  app.post(
    "/api/llm/v1/chat/completions",
    rateLimit(
      60,
      10 * 60 * 1e3,
      "Today's free site allowance is temporarily busy. Wait a moment or add your own key in AI model settings."
    ),
    async (req, res) => {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).type("text/plain").send(
          "Site default Gemini proxy is not configured (GEMINI_API_KEY missing). Check Settings > Secrets."
        );
        return;
      }
      const body = req.body ?? {};
      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        res.status(400).type("text/plain").send("Request must include a non-empty messages array.");
        return;
      }
      if (body.messages.length > 48) {
        res.status(400).type("text/plain").send("Too many messages in one request (max 48). Start a new chat or use your own API key in Settings.");
        return;
      }
      const totalChars = JSON.stringify(body.messages).length;
      if (totalChars > 12e4) {
        res.status(413).type("text/plain").send("Prompt exceeds the site free-proxy size limit (120 KB). Start a new chat or switch to BYOK in Settings.");
        return;
      }
      const streamRequested = Boolean(body.stream);
      const mapped = buildGeminiRequestFromOpenAI(body);
      const completionId = `chatcmpl_${Date.now().toString(36)}`;
      const ai = createGeminiClient(apiKey);
      try {
        const result = await generateGeminiWithFallback(ai, mapped, streamRequested);
        if (result.stream) {
          res.status(200);
          res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache, no-transform");
          res.setHeader("Connection", "keep-alive");
          res.setHeader("X-Nsdeploy-LLM-Route", `gemini:${result.modelUsed}`);
          let toolIndex = 0;
          let callCounter = 1;
          let sawToolCalls = false;
          let lastUsage;
          try {
            for await (const chunk of result.iterator) {
              if (chunk.usageMetadata) {
                lastUsage = chunk.usageMetadata;
              }
              const parts = chunk.candidates?.[0]?.content?.parts;
              const extracted = extractOpenAIDeltaFromParts(parts, toolIndex, callCounter);
              toolIndex = extracted.nextToolIndex;
              callCounter = extracted.nextCallCounter;
              if (extracted.contentText) {
                res.write(
                  formatOpenAISseChunk({
                    id: completionId,
                    model: result.modelUsed,
                    delta: { content: extracted.contentText }
                  })
                );
              }
              if (extracted.toolCalls.length > 0) {
                sawToolCalls = true;
                res.write(
                  formatOpenAISseChunk({
                    id: completionId,
                    model: result.modelUsed,
                    delta: { tool_calls: extracted.toolCalls }
                  })
                );
              }
            }
            res.write(
              formatOpenAISseChunk({
                id: completionId,
                model: result.modelUsed,
                delta: {},
                finishReason: sawToolCalls ? "tool_calls" : "stop",
                ...lastUsage ? {
                  usage: {
                    prompt_tokens: lastUsage.promptTokenCount ?? 0,
                    completion_tokens: lastUsage.candidatesTokenCount ?? 0,
                    total_tokens: lastUsage.totalTokenCount ?? 0
                  }
                } : {}
              })
            );
            res.write("data: [DONE]\n\n");
          } finally {
            res.end();
          }
          return;
        }
        res.setHeader("X-Nsdeploy-LLM-Route", `gemini:${result.modelUsed}`);
        const payload = buildOpenAICompletionFromResponse(
          result.response,
          result.modelUsed,
          completionId
        );
        res.json(payload);
      } catch (err) {
        const formatted = formatGeminiErrorResponse(err);
        if (!res.headersSent) {
          res.status(formatted.status).type("text/plain").send(formatted.message);
        } else {
          res.end();
        }
      }
    }
  );
  app.use("/api", (req, res) => {
    res.status(404).json({
      error: "Not Found",
      detail: `Unknown API route: ${req.method} ${req.originalUrl}`
    });
  });
  return app;
}

// src/server/vercelHandler.ts
var vercelHandler_default = createApiApp();
export {
  vercelHandler_default as default
};
