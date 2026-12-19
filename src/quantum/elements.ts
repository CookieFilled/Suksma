const ANG_TO_BOHR = 1.8897261246257702;

export type ElementCategory =
  | 'reactive-nonmetal'
  | 'noble-gas'
  | 'alkali-metal'
  | 'alkaline-earth'
  | 'metalloid'
  | 'halogen'
  | 'transition-metal'
  | 'post-transition'
  | 'lanthanide'
  | 'actinide';

export interface ElementRecord {
  z: number;
  symbol: string;
  name: string;
  mass: number;
  period: number;
  group: number;
  /** Visual grid row (1..7, plus 9 for lanthanides, 10 for actinides) */
  gridRow: number;
  /** Visual grid col (1..18) */
  gridCol: number;
  category: ElementCategory;
  covalentRadiusAng: number;
  braggSlaterBohr: number;
  cpkColor: string;
  /** Neutral atom ground-state 2S (number of unpaired electrons; multiplicity = twoS + 1) */
  twoS: number;
  valenceConfig: string;
  /** Number of frozen core electrons for Z > 36 valence-ECP mode (0 for all-electron Z <= 36) */
  ecpCoreElectrons: number;
}

type CompactElementRow = [
  z: number,
  symbol: string,
  name: string,
  mass: number,
  period: number,
  group: number,
  gridRow: number,
  gridCol: number,
  category: ElementCategory,
  covalentRadiusAng: number,
  twoS: number,
  valenceConfig: string,
];

const CATEGORY_CPK: Record<ElementCategory, string> = {
  'reactive-nonmetal': '#0284c7',
  'noble-gas': '#06b6d4',
  'alkali-metal': '#7c3aed',
  'alkaline-earth': '#16a34a',
  metalloid: '#0d9488',
  halogen: '#65a30d',
  'transition-metal': '#d97706',
  'post-transition': '#64748b',
  lanthanide: '#db2777',
  actinide: '#dc2626',
};

const SYMBOL_CPK_OVERRIDE: Record<string, string> = {
  H: '#e2e8f0',
  C: '#334155',
  N: '#2563eb',
  O: '#dc2626',
  F: '#16a34a',
  P: '#ea580c',
  S: '#eab308',
  Cl: '#16a34a',
  Br: '#991b1b',
  I: '#6d28d9',
  Fe: '#c2410c',
  Cu: '#b45309',
  Ag: '#94a3b8',
  Au: '#ca8a04',
};

// Complete IUPAC Periodic Table Z = 1..118
const RAW_ELEMENTS: CompactElementRow[] = [
  [1, 'H', 'Hydrogen', 1.008, 1, 1, 1, 1, 'reactive-nonmetal', 0.31, 1, '1s1'],
  [2, 'He', 'Helium', 4.0026, 1, 18, 1, 18, 'noble-gas', 0.28, 0, '1s2'],
  [3, 'Li', 'Lithium', 6.94, 2, 1, 2, 1, 'alkali-metal', 1.28, 1, '[He] 2s1'],
  [4, 'Be', 'Beryllium', 9.0122, 2, 2, 2, 2, 'alkaline-earth', 0.96, 0, '[He] 2s2'],
  [5, 'B', 'Boron', 10.81, 2, 13, 2, 13, 'metalloid', 0.84, 1, '[He] 2s2 2p1'],
  [6, 'C', 'Carbon', 12.011, 2, 14, 2, 14, 'reactive-nonmetal', 0.76, 2, '[He] 2s2 2p2'],
  [7, 'N', 'Nitrogen', 14.007, 2, 15, 2, 15, 'reactive-nonmetal', 0.71, 3, '[He] 2s2 2p3'],
  [8, 'O', 'Oxygen', 15.999, 2, 16, 2, 16, 'reactive-nonmetal', 0.66, 2, '[He] 2s2 2p4'],
  [9, 'F', 'Fluorine', 18.998, 2, 17, 2, 17, 'halogen', 0.57, 1, '[He] 2s2 2p5'],
  [10, 'Ne', 'Neon', 20.180, 2, 18, 2, 18, 'noble-gas', 0.58, 0, '[He] 2s2 2p6'],
  [11, 'Na', 'Sodium', 22.990, 3, 1, 3, 1, 'alkali-metal', 1.66, 1, '[Ne] 3s1'],
  [12, 'Mg', 'Magnesium', 24.305, 3, 2, 3, 2, 'alkaline-earth', 1.41, 0, '[Ne] 3s2'],
  [13, 'Al', 'Aluminium', 26.982, 3, 13, 3, 13, 'post-transition', 1.21, 1, '[Ne] 3s2 3p1'],
  [14, 'Si', 'Silicon', 28.085, 3, 14, 3, 14, 'metalloid', 1.11, 2, '[Ne] 3s2 3p2'],
  [15, 'P', 'Phosphorus', 30.974, 3, 15, 3, 15, 'reactive-nonmetal', 1.07, 3, '[Ne] 3s2 3p3'],
  [16, 'S', 'Sulfur', 32.06, 3, 16, 3, 16, 'reactive-nonmetal', 1.05, 2, '[Ne] 3s2 3p4'],
  [17, 'Cl', 'Chlorine', 35.45, 3, 17, 3, 17, 'halogen', 1.02, 1, '[Ne] 3s2 3p5'],
  [18, 'Ar', 'Argon', 39.948, 3, 18, 3, 18, 'noble-gas', 1.06, 0, '[Ne] 3s2 3p6'],
  [19, 'K', 'Potassium', 39.098, 4, 1, 4, 1, 'alkali-metal', 2.03, 1, '[Ar] 4s1'],
  [20, 'Ca', 'Calcium', 40.078, 4, 2, 4, 2, 'alkaline-earth', 1.76, 0, '[Ar] 4s2'],
  [21, 'Sc', 'Scandium', 44.956, 4, 3, 4, 3, 'transition-metal', 1.70, 1, '[Ar] 3d1 4s2'],
  [22, 'Ti', 'Titanium', 47.867, 4, 4, 4, 4, 'transition-metal', 1.60, 2, '[Ar] 3d2 4s2'],
  [23, 'V', 'Vanadium', 50.942, 4, 5, 4, 5, 'transition-metal', 1.53, 3, '[Ar] 3d3 4s2'],
  [24, 'Cr', 'Chromium', 51.996, 4, 6, 4, 6, 'transition-metal', 1.39, 6, '[Ar] 3d5 4s1'],
  [25, 'Mn', 'Manganese', 54.938, 4, 7, 4, 7, 'transition-metal', 1.39, 5, '[Ar] 3d5 4s2'],
  [26, 'Fe', 'Iron', 55.845, 4, 8, 4, 8, 'transition-metal', 1.32, 4, '[Ar] 3d6 4s2'],
  [27, 'Co', 'Cobalt', 58.933, 4, 9, 4, 9, 'transition-metal', 1.26, 3, '[Ar] 3d7 4s2'],
  [28, 'Ni', 'Nickel', 58.693, 4, 10, 4, 10, 'transition-metal', 1.24, 2, '[Ar] 3d8 4s2'],
  [29, 'Cu', 'Copper', 63.546, 4, 11, 4, 11, 'transition-metal', 1.32, 1, '[Ar] 3d10 4s1'],
  [30, 'Zn', 'Zinc', 65.38, 4, 12, 4, 12, 'transition-metal', 1.22, 0, '[Ar] 3d10 4s2'],
  [31, 'Ga', 'Gallium', 69.723, 4, 13, 4, 13, 'post-transition', 1.22, 1, '[Ar] 3d10 4s2 4p1'],
  [32, 'Ge', 'Germanium', 72.630, 4, 14, 4, 14, 'metalloid', 1.20, 2, '[Ar] 3d10 4s2 4p2'],
  [33, 'As', 'Arsenic', 74.922, 4, 15, 4, 15, 'metalloid', 1.19, 3, '[Ar] 3d10 4s2 4p3'],
  [34, 'Se', 'Selenium', 78.971, 4, 16, 4, 16, 'reactive-nonmetal', 1.20, 2, '[Ar] 3d10 4s2 4p4'],
  [35, 'Br', 'Bromine', 79.904, 4, 17, 4, 17, 'halogen', 1.20, 1, '[Ar] 3d10 4s2 4p5'],
  [36, 'Kr', 'Krypton', 83.798, 4, 18, 4, 18, 'noble-gas', 1.16, 0, '[Ar] 3d10 4s2 4p6'],
  [37, 'Rb', 'Rubidium', 85.468, 5, 1, 5, 1, 'alkali-metal', 2.20, 1, '[Kr] 5s1'],
  [38, 'Sr', 'Strontium', 87.62, 5, 2, 5, 2, 'alkaline-earth', 1.95, 0, '[Kr] 5s2'],
  [39, 'Y', 'Yttrium', 88.906, 5, 3, 5, 3, 'transition-metal', 1.90, 1, '[Kr] 4d1 5s2'],
  [40, 'Zr', 'Zirconium', 91.224, 5, 4, 5, 4, 'transition-metal', 1.75, 2, '[Kr] 4d2 5s2'],
  [41, 'Nb', 'Niobium', 92.906, 5, 5, 5, 5, 'transition-metal', 1.64, 5, '[Kr] 4d4 5s1'],
  [42, 'Mo', 'Molybdenum', 95.95, 5, 6, 5, 6, 'transition-metal', 1.54, 6, '[Kr] 4d5 5s1'],
  [43, 'Tc', 'Technetium', 98.0, 5, 7, 5, 7, 'transition-metal', 1.47, 5, '[Kr] 4d5 5s2'],
  [44, 'Ru', 'Ruthenium', 101.07, 5, 8, 5, 8, 'transition-metal', 1.46, 4, '[Kr] 4d7 5s1'],
  [45, 'Rh', 'Rhodium', 102.91, 5, 9, 5, 9, 'transition-metal', 1.42, 3, '[Kr] 4d8 5s1'],
  [46, 'Pd', 'Palladium', 106.42, 5, 10, 5, 10, 'transition-metal', 1.39, 0, '[Kr] 4d10'],
  [47, 'Ag', 'Silver', 107.87, 5, 11, 5, 11, 'transition-metal', 1.45, 1, '[Kr] 4d10 5s1'],
  [48, 'Cd', 'Cadmium', 112.41, 5, 12, 5, 12, 'transition-metal', 1.44, 0, '[Kr] 4d10 5s2'],
  [49, 'In', 'Indium', 114.82, 5, 13, 5, 13, 'post-transition', 1.42, 1, '[Kr] 4d10 5s2 5p1'],
  [50, 'Sn', 'Tin', 118.71, 5, 14, 5, 14, 'post-transition', 1.39, 2, '[Kr] 4d10 5s2 5p2'],
  [51, 'Sb', 'Antimony', 121.76, 5, 15, 5, 15, 'metalloid', 1.39, 3, '[Kr] 4d10 5s2 5p3'],
  [52, 'Te', 'Tellurium', 127.60, 5, 16, 5, 16, 'metalloid', 1.38, 2, '[Kr] 4d10 5s2 5p4'],
  [53, 'I', 'Iodine', 126.90, 5, 17, 5, 17, 'halogen', 1.39, 1, '[Kr] 4d10 5s2 5p5'],
  [54, 'Xe', 'Xenon', 131.29, 5, 18, 5, 18, 'noble-gas', 1.40, 0, '[Kr] 4d10 5s2 5p6'],
  [55, 'Cs', 'Cesium', 132.91, 6, 1, 6, 1, 'alkali-metal', 2.44, 1, '[Xe] 6s1'],
  [56, 'Ba', 'Barium', 137.33, 6, 2, 6, 2, 'alkaline-earth', 2.15, 0, '[Xe] 6s2'],
  [57, 'La', 'Lanthanum', 138.91, 6, 3, 9, 4, 'lanthanide', 2.07, 1, '[Xe] 5d1 6s2'],
  [58, 'Ce', 'Cerium', 140.12, 6, 3, 9, 5, 'lanthanide', 2.04, 2, '[Xe] 4f1 5d1 6s2'],
  [59, 'Pr', 'Praseodymium', 140.91, 6, 3, 9, 6, 'lanthanide', 2.03, 3, '[Xe] 4f3 6s2'],
  [60, 'Nd', 'Neodymium', 144.24, 6, 3, 9, 7, 'lanthanide', 2.01, 4, '[Xe] 4f4 6s2'],
  [61, 'Pm', 'Promethium', 145.0, 6, 3, 9, 8, 'lanthanide', 1.99, 5, '[Xe] 4f5 6s2'],
  [62, 'Sm', 'Samarium', 150.36, 6, 3, 9, 9, 'lanthanide', 1.98, 6, '[Xe] 4f6 6s2'],
  [63, 'Eu', 'Europium', 151.96, 6, 3, 9, 10, 'lanthanide', 1.98, 7, '[Xe] 4f7 6s2'],
  [64, 'Gd', 'Gadolinium', 157.25, 6, 3, 9, 11, 'lanthanide', 1.96, 8, '[Xe] 4f7 5d1 6s2'],
  [65, 'Tb', 'Terbium', 158.93, 6, 3, 9, 12, 'lanthanide', 1.94, 5, '[Xe] 4f9 6s2'],
  [66, 'Dy', 'Dysprosium', 162.50, 6, 3, 9, 13, 'lanthanide', 1.92, 4, '[Xe] 4f10 6s2'],
  [67, 'Ho', 'Holmium', 164.93, 6, 3, 9, 14, 'lanthanide', 1.92, 3, '[Xe] 4f11 6s2'],
  [68, 'Er', 'Erbium', 167.26, 6, 3, 9, 15, 'lanthanide', 1.89, 2, '[Xe] 4f12 6s2'],
  [69, 'Tm', 'Thulium', 168.93, 6, 3, 9, 16, 'lanthanide', 1.90, 1, '[Xe] 4f13 6s2'],
  [70, 'Yb', 'Ytterbium', 173.05, 6, 3, 9, 17, 'lanthanide', 1.87, 0, '[Xe] 4f14 6s2'],
  [71, 'Lu', 'Lutetium', 174.97, 6, 3, 9, 18, 'lanthanide', 1.87, 1, '[Xe] 4f14 5d1 6s2'],
  [72, 'Hf', 'Hafnium', 178.49, 6, 4, 6, 4, 'transition-metal', 1.75, 2, '[Xe] 4f14 5d2 6s2'],
  [73, 'Ta', 'Tantalum', 180.95, 6, 5, 6, 5, 'transition-metal', 1.70, 3, '[Xe] 4f14 5d3 6s2'],
  [74, 'W', 'Tungsten', 183.84, 6, 6, 6, 6, 'transition-metal', 1.62, 4, '[Xe] 4f14 5d4 6s2'],
  [75, 'Re', 'Rhenium', 186.21, 6, 7, 6, 7, 'transition-metal', 1.51, 5, '[Xe] 4f14 5d5 6s2'],
  [76, 'Os', 'Osmium', 190.23, 6, 8, 6, 8, 'transition-metal', 1.44, 4, '[Xe] 4f14 5d6 6s2'],
  [77, 'Ir', 'Iridium', 192.22, 6, 9, 6, 9, 'transition-metal', 1.41, 3, '[Xe] 4f14 5d7 6s2'],
  [78, 'Pt', 'Platinum', 195.08, 6, 10, 6, 10, 'transition-metal', 1.36, 2, '[Xe] 4f14 5d9 6s1'],
  [79, 'Au', 'Gold', 196.97, 6, 11, 6, 11, 'transition-metal', 1.36, 1, '[Xe] 4f14 5d10 6s1'],
  [80, 'Hg', 'Mercury', 200.59, 6, 12, 6, 12, 'transition-metal', 1.32, 0, '[Xe] 4f14 5d10 6s2'],
  [81, 'Tl', 'Thallium', 204.38, 6, 13, 6, 13, 'post-transition', 1.45, 1, '[Xe] 4f14 5d10 6s2 6p1'],
  [82, 'Pb', 'Lead', 207.2, 6, 14, 6, 14, 'post-transition', 1.46, 2, '[Xe] 4f14 5d10 6s2 6p2'],
  [83, 'Bi', 'Bismuth', 208.98, 6, 15, 6, 15, 'post-transition', 1.48, 3, '[Xe] 4f14 5d10 6s2 6p3'],
  [84, 'Po', 'Polonium', 209.0, 6, 16, 6, 16, 'post-transition', 1.40, 2, '[Xe] 4f14 5d10 6s2 6p4'],
  [85, 'At', 'Astatine', 210.0, 6, 17, 6, 17, 'halogen', 1.50, 1, '[Xe] 4f14 5d10 6s2 6p5'],
  [86, 'Rn', 'Radon', 222.0, 6, 18, 6, 18, 'noble-gas', 1.50, 0, '[Xe] 4f14 5d10 6s2 6p6'],
  [87, 'Fr', 'Francium', 223.0, 7, 1, 7, 1, 'alkali-metal', 2.60, 1, '[Rn] 7s1'],
  [88, 'Ra', 'Radium', 226.0, 7, 2, 7, 2, 'alkaline-earth', 2.21, 0, '[Rn] 7s2'],
  [89, 'Ac', 'Actinium', 227.0, 7, 3, 10, 4, 'actinide', 2.15, 1, '[Rn] 6d1 7s2'],
  [90, 'Th', 'Thorium', 232.04, 7, 3, 10, 5, 'actinide', 2.06, 2, '[Rn] 6d2 7s2'],
  [91, 'Pa', 'Protactinium', 231.04, 7, 3, 10, 6, 'actinide', 2.00, 3, '[Rn] 5f2 6d1 7s2'],
  [92, 'U', 'Uranium', 238.03, 7, 3, 10, 7, 'actinide', 1.96, 4, '[Rn] 5f3 6d1 7s2'],
  [93, 'Np', 'Neptunium', 237.0, 7, 3, 10, 8, 'actinide', 1.90, 5, '[Rn] 5f4 6d1 7s2'],
  [94, 'Pu', 'Plutonium', 244.0, 7, 3, 10, 9, 'actinide', 1.87, 6, '[Rn] 5f6 7s2'],
  [95, 'Am', 'Americium', 243.0, 7, 3, 10, 10, 'actinide', 1.80, 7, '[Rn] 5f7 7s2'],
  [96, 'Cm', 'Curium', 247.0, 7, 3, 10, 11, 'actinide', 1.69, 8, '[Rn] 5f7 6d1 7s2'],
  [97, 'Bk', 'Berkelium', 247.0, 7, 3, 10, 12, 'actinide', 1.66, 5, '[Rn] 5f9 7s2'],
  [98, 'Cf', 'Californium', 251.0, 7, 3, 10, 13, 'actinide', 1.68, 4, '[Rn] 5f10 7s2'],
  [99, 'Es', 'Einsteinium', 252.0, 7, 3, 10, 14, 'actinide', 1.65, 3, '[Rn] 5f11 7s2'],
  [100, 'Fm', 'Fermium', 257.0, 7, 3, 10, 15, 'actinide', 1.67, 2, '[Rn] 5f12 7s2'],
  [101, 'Md', 'Mendelevium', 258.0, 7, 3, 10, 16, 'actinide', 1.73, 1, '[Rn] 5f13 7s2'],
  [102, 'No', 'Nobelium', 259.0, 7, 3, 10, 17, 'actinide', 1.76, 0, '[Rn] 5f14 7s2'],
  [103, 'Lr', 'Lawrencium', 266.0, 7, 3, 10, 18, 'actinide', 1.61, 1, '[Rn] 5f14 7s2 7p1'],
  [104, 'Rf', 'Rutherfordium', 267.0, 7, 4, 7, 4, 'transition-metal', 1.57, 2, '[Rn] 5f14 6d2 7s2'],
  [105, 'Db', 'Dubnium', 268.0, 7, 5, 7, 5, 'transition-metal', 1.49, 3, '[Rn] 5f14 6d3 7s2'],
  [106, 'Sg', 'Seaborgium', 269.0, 7, 6, 7, 6, 'transition-metal', 1.43, 4, '[Rn] 5f14 6d4 7s2'],
  [107, 'Bh', 'Bohrium', 270.0, 7, 7, 7, 7, 'transition-metal', 1.41, 5, '[Rn] 5f14 6d5 7s2'],
  [108, 'Hs', 'Hassium', 277.0, 7, 8, 7, 8, 'transition-metal', 1.34, 4, '[Rn] 5f14 6d6 7s2'],
  [109, 'Mt', 'Meitnerium', 278.0, 7, 9, 7, 9, 'transition-metal', 1.29, 3, '[Rn] 5f14 6d7 7s2'],
  [110, 'Ds', 'Darmstadtium', 281.0, 7, 10, 7, 10, 'transition-metal', 1.28, 2, '[Rn] 5f14 6d8 7s2'],
  [111, 'Rg', 'Roentgenium', 282.0, 7, 11, 7, 11, 'transition-metal', 1.21, 1, '[Rn] 5f14 6d9 7s2'],
  [112, 'Cn', 'Copernicium', 285.0, 7, 12, 7, 12, 'transition-metal', 1.22, 0, '[Rn] 5f14 6d10 7s2'],
  [113, 'Nh', 'Nihonium', 286.0, 7, 13, 7, 13, 'post-transition', 1.36, 1, '[Rn] 5f14 6d10 7s2 7p1'],
  [114, 'Fl', 'Flerovium', 289.0, 7, 14, 7, 14, 'post-transition', 1.43, 2, '[Rn] 5f14 6d10 7s2 7p2'],
  [115, 'Mc', 'Moscovium', 290.0, 7, 15, 7, 15, 'post-transition', 1.62, 3, '[Rn] 5f14 6d10 7s2 7p3'],
  [116, 'Lv', 'Livermorium', 293.0, 7, 16, 7, 16, 'post-transition', 1.75, 2, '[Rn] 5f14 6d10 7s2 7p4'],
  [117, 'Ts', 'Tennessine', 294.0, 7, 17, 7, 17, 'halogen', 1.65, 1, '[Rn] 5f14 6d10 7s2 7p5'],
  [118, 'Og', 'Oganesson', 294.0, 7, 18, 7, 18, 'noble-gas', 1.57, 0, '[Rn] 5f14 6d10 7s2 7p6'],
];

function computeEcpCore(z: number, period: number, group: number): number {
  if (z <= 36) return 0; // Full all-electron H..Kr
  if (period === 5) return 36; // [Kr] core -> 1..18 valence electrons (Rb=1..Xe=18)
  if (period === 6) {
    if (z <= 71) return z <= 56 ? 54 : 54 + (z - 57); // [Xe] core + 4f core shells frozen -> 1..3 valence + 5d/6s
    return 68; // [Xe] 4f14 -> 5d + 6s + 6p valence (4..18 valence electrons)
  }
  // period === 7
  if (z <= 103) return z <= 88 ? 86 : 86 + (z - 89); // [Rn] + 5f core
  return 100; // [Rn] 5f14 -> 6d + 7s + 7p valence (4..18 valence electrons)
}

export const ELEMENTS: ElementRecord[] = RAW_ELEMENTS.map((row) => {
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
    ecpCoreElectrons: computeEcpCore(z, period, group),
  };
});

const BY_SYMBOL = new Map<string, ElementRecord>();
const BY_Z = new Map<number, ElementRecord>();
const BY_NAME = new Map<string, ElementRecord>();

for (const el of ELEMENTS) {
  BY_SYMBOL.set(el.symbol, el);
  BY_SYMBOL.set(el.symbol.toLowerCase(), el);
  BY_Z.set(el.z, el);
  BY_NAME.set(el.name.toLowerCase(), el);
}

export function getElementBySymbol(symbol: string): ElementRecord | null {
  const clean = symbol.trim();
  if (!clean) return null;
  return BY_SYMBOL.get(clean) || BY_SYMBOL.get(clean.toLowerCase()) || BY_NAME.get(clean.toLowerCase()) || null;
}

export function getElementByZ(z: number): ElementRecord | null {
  return BY_Z.get(z) || null;
}

/**
 * Default spin multiplicity helper: returns valid spin = 2S >= 0 matching electron parity.
 */
export function defaultSpinForSystem(
  symbols: string[],
  totalElectrons: number,
  explicitSpin?: number
): number {
  if (typeof explicitSpin === 'number' && Number.isInteger(explicitSpin) && explicitSpin >= 0) {
    return explicitSpin;
  }
  if (symbols.length === 1) {
    const rec = getElementBySymbol(symbols[0]);
    if (rec && (totalElectrons - rec.twoS) % 2 === 0 && totalElectrons >= rec.twoS) {
      return rec.twoS;
    }
  }
  if (
    symbols.length === 2 &&
    symbols[0].toUpperCase() === 'O' &&
    symbols[1].toUpperCase() === 'O' &&
    totalElectrons % 2 === 0 &&
    totalElectrons >= 2
  ) {
    // Ground-state dioxygen (O2) is a triplet diradical (3Σg-, 2S = 2)
    return 2;
  }
  // Odd-electron molecules/radicals default to doublet (2S = 1), even to closed-shell singlet (2S = 0)
  return totalElectrons % 2 === 0 ? 0 : 1;
}

export function buildElementFormula(elements: string[], charge = 0): string {
  const counts = new Map<string, number>();
  for (const el of elements) {
    counts.set(el, (counts.get(el) || 0) + 1);
  }
  // Hill system: C first, then H (if C present), then alphabetical
  const keys = Array.from(counts.keys()).sort((a, b) => {
    if (a === 'C') return -1;
    if (b === 'C') return 1;
    if (a === 'H' && counts.has('C')) return -1;
    if (b === 'H' && counts.has('C')) return 1;
    return a.localeCompare(b);
  });
  const SUB = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
  const toSub = (n: number) =>
    n <= 1
      ? ''
      : String(n)
          .split('')
          .map((d) => SUB[Number(d)])
          .join('');
  let f = keys.map((k) => `${k}${toSub(counts.get(k) || 1)}`).join('');
  if (charge > 0) f += charge === 1 ? '⁺' : `${charge}⁺`;
  else if (charge < 0) f += charge === -1 ? '⁻' : `${Math.abs(charge)}⁻`;
  return f;
}
