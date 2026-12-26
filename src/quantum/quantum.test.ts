import test from 'node:test';
import assert from 'node:assert/strict';
import { runSingleCalculation } from './validator';
import { benchmarkAsync } from './worker-pool';
import { runBenchmarkSuite, formatBenchmarkCsv } from './benchmark';
import { BENCHMARK_MOLECULES } from './constants';
import { ELEMENTS } from './elements';

test('Water HF/STO-3G matches Szabo & Ostlund and PySCF reference energy (-74.962947 Ha)', () => {
  const res = runSingleCalculation('water', 'HF', 'sto-3g');
  assert.equal(res.converged, true);
  assert.ok(Math.abs(res.energy_hartree - -74.962947) < 0.005, `Expected ~ -74.963, got ${res.energy_hartree}`);
  assert.equal(res.validation.checks.scf_converged, true);
  assert.equal(res.validation.checks.iodata_roundtrip, true);
  assert.ok(res.gap_ev > 0);
});

test('Methane HF/STO-3G has zero dipole by Td symmetry', () => {
  const res = runSingleCalculation('methane', 'HF', 'sto-3g');
  assert.equal(res.converged, true);
  assert.ok(res.dipole_debye < 0.01);
  assert.equal(res.validation.status, 'pass');
  assert.equal(res.validation.checks.symmetry_zero_dipole, true);
});

test('Water B3LYP/6-31G* converges with smaller gap than HF/STO-3G and matches PySCF cart=True', () => {
  const hf = runSingleCalculation('water', 'HF', 'sto-3g');
  const dft = runSingleCalculation('water', 'B3LYP', '6-31g*');
  assert.equal(dft.converged, true);
  // PySCF 2.15.1 b3lyp (VWN_RPA) cart=True: -76.408711 Ha, dipole 2.078 D
  assert.ok(Math.abs(dft.energy_hartree - -76.408711) < 0.002, `Expected ~ -76.4087 Ha, got ${dft.energy_hartree}`);
  assert.ok(Math.abs(dft.dipole_debye - 2.078) < 0.02, `Expected ~ 2.078 D, got ${dft.dipole_debye}`);
  assert.ok(dft.gap_ev < hf.gap_ev, 'B3LYP/6-31G* gap should be smaller than HF/STO-3G');
});

test('Ammonia B3LYP/6-31G* and Formaldehyde B3LYP/6-31G* match PySCF cart=True within 2 mHa', () => {
  const nh3 = runSingleCalculation('ammonia', 'B3LYP', '6-31g*');
  assert.equal(nh3.converged, true);
  assert.ok(Math.abs(nh3.energy_hartree - -56.547877) < 0.002, `NH3 got ${nh3.energy_hartree}`);
  assert.ok(Math.abs(nh3.dipole_debye - 1.879) < 0.02, `NH3 dipole got ${nh3.dipole_debye}`);

  const ch2o = runSingleCalculation('formaldehyde', 'B3LYP', '6-31g*');
  assert.equal(ch2o.converged, true);
  assert.ok(Math.abs(ch2o.energy_hartree - -114.499491) < 0.002, `CH2O got ${ch2o.energy_hartree}`);
  assert.ok(Math.abs(ch2o.dipole_debye - 2.215) < 0.02, `CH2O dipole got ${ch2o.dipole_debye}`);
});

test('HCl Period-3 exact EMSL basis matches PySCF HF/STO-3G and B3LYP/6-31G*', () => {
  const hclHf = runSingleCalculation({
    name: 'Hydrogen Chloride',
    xyz: 'H 0 0 0\nCl 0 0 1.275',
    method: 'HF',
    basis: 'sto-3g',
  });
  assert.equal(hclHf.converged, true);
  // PySCF 2.15.1 HF/sto-3g: -455.134835 Ha, dipole 1.734 D
  assert.ok(Math.abs(hclHf.energy_hartree - -455.134835) < 0.002, `HCl HF got ${hclHf.energy_hartree}`);
  assert.ok(Math.abs(hclHf.dipole_debye - 1.734) < 0.02, `HCl HF dipole got ${hclHf.dipole_debye}`);

  const hclDft = runSingleCalculation({
    name: 'Hydrogen Chloride',
    xyz: 'H 0 0 0\nCl 0 0 1.275',
    method: 'B3LYP',
    basis: '6-31g*',
  });
  assert.equal(hclDft.converged, true);
  // PySCF 2.15.1 B3LYP/6-31g* cart=True: -460.795572 Ha, dipole 1.461 D
  assert.ok(Math.abs(hclDft.energy_hartree - -460.795572) < 0.01, `HCl DFT got ${hclDft.energy_hartree}`);
  assert.ok(Math.abs(hclDft.dipole_debye - 1.461) < 0.06, `HCl DFT dipole got ${hclDft.dipole_debye}`);
});

test('Open-shell UHF Hydrogen atom matches analytical STO-3G (-0.46658 Ha)', () => {
  const res = runSingleCalculation({ molecule: 'H', method: 'HF', basis: 'sto-3g' });
  assert.equal(res.converged, true);
  assert.equal(res.spin_treatment, 'UHF');
  assert.equal(res.multiplicity, 2);
  assert.ok(Math.abs(res.energy_hartree - -0.466582) < 0.002, `Got ${res.energy_hartree}`);
  assert.equal(res.validation.checks.iodata_roundtrip, true);
});

test('Open-shell transition metal Fe (Z=26) and heavy Au (Z=79) converge cleanly', () => {
  const fe = runSingleCalculation({ molecule: 'Fe', method: 'HF', basis: 'sto-3g' });
  console.log('Fe HF/STO-3G:', {
    E: fe.energy_hartree,
    mult: fe.multiplicity,
    s2: fe.s2_expectation,
    basis_model: fe.basis_model,
    t: fe.time_seconds,
  });
  assert.equal(fe.converged, true);
  assert.equal(fe.n_electrons, 26);
  assert.equal(fe.multiplicity, 5);
  assert.equal(fe.validation.checks.iodata_roundtrip, true);

  const au = runSingleCalculation({ molecule: 'Au', method: 'B3LYP', basis: '6-31g*' });
  console.log('Au B3LYP/6-31G*:', {
    E: au.energy_hartree,
    mult: au.multiplicity,
    basis_model: au.basis_model,
    gap: au.gap_ev,
    t: au.time_seconds,
  });
  assert.equal(au.converged, true);
  assert.equal(au.validation.checks.iodata_roundtrip, true);
  assert.ok(Number.isFinite(au.energy_hartree));
});

test('Sample elements across all 7 periods (1..118 including Og) compute and pass Molden round-trip', () => {
  const sampleSymbols = ['He', 'Li', 'N', 'O', 'Ne', 'Na', 'Cl', 'Ar', 'Ti', 'Cu', 'Br', 'Kr', 'Ag', 'Xe', 'Pt', 'U', 'Og'];
  assert.equal(ELEMENTS.length, 118);
  for (const sym of sampleSymbols) {
    const res = runSingleCalculation({ molecule: sym, method: 'HF', basis: 'sto-3g' });
    assert.equal(res.converged, true, `${sym} failed to converge`);
    assert.equal(res.validation.checks.iodata_roundtrip, true, `${sym} Molden round-trip failed`);
    assert.ok(Number.isFinite(res.energy_hartree), `${sym} energy non-finite`);
  }
});

test('Custom XYZ (HCl polar diatomic) and fail-closed validation behave accurately', () => {
  const hcl = runSingleCalculation({
    name: 'Hydrogen Chloride',
    xyz: 'H 0 0 0\nCl 0 0 1.275',
    method: 'B3LYP',
    basis: '6-31g*',
  });
  assert.equal(hcl.converged, true);
  assert.equal(hcl.n_electrons, 18);
  assert.ok(hcl.dipole_debye > 0.5, `Expected polar HCl dipole > 0.5 D, got ${hcl.dipole_debye}`);

  assert.throws(
    () => runSingleCalculation({ molecule: 'aspirin', method: 'HF', basis: 'sto-3g' }),
    /Unsupported complex system/i
  );
  assert.throws(
    () => runSingleCalculation({ molecule: 'H', spin: 0, method: 'HF', basis: 'sto-3g' }),
    /parity mismatch/i
  );
});

test('Full 5x2 benchmark runs and formats valid CSV', () => {
  const bench = runBenchmarkSuite(BENCHMARK_MOLECULES, [
    { type: 'HF', basis: 'sto-3g' },
    { type: 'B3LYP', basis: '6-31g*' },
  ]);
  assert.equal(bench.results.length, 10);
  assert.equal(bench.summary.failed, 0);
  const csv = formatBenchmarkCsv(bench.results);
  assert.equal(csv.trim().split('\n').length, 11);
});

test('Frontier orbitals capture real HOMO bonding / LUMO antibonding phase and molden_roundtrip flag', () => {
  const water = runSingleCalculation('water', 'HF', 'sto-3g');
  assert.equal(water.validation.checks.molden_roundtrip, true);
  assert.equal(water.validation.checks.iodata_roundtrip, true);
  assert.ok(water.frontier_orbitals?.homo);
  assert.ok(water.frontier_orbitals?.lumo);
  assert.equal(water.frontier_orbitals.homo.contributions.length, water.atoms.length);

  // Oxygen (index 0) carries the dominant non-bonding p lone pair in Water HOMO
  const oxygenWeight = water.frontier_orbitals.homo.contributions[0].weight;
  const hWeight = water.frontier_orbitals.homo.contributions[1].weight;
  assert.ok(oxygenWeight > hWeight * 4, `Expected O HOMO lone pair dominance (${oxygenWeight} vs ${hWeight})`);

  // Ethylene C=C pi HOMO is in-phase (dot > 0) while pi* LUMO is out-of-phase (dot < 0)
  const eth = runSingleCalculation('ethylene', 'HF', 'sto-3g');
  const homoC = eth.frontier_orbitals?.homo?.contributions.filter((c) => c.element === 'C') ?? [];
  const lumoC = eth.frontier_orbitals?.lumo?.contributions.filter((c) => c.element === 'C') ?? [];
  assert.equal(homoC.length, 2);
  assert.equal(lumoC.length, 2);
  const dot = (a: [number, number, number], b: [number, number, number]) =>
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  assert.ok(dot(homoC[0].p, homoC[1].p) > 0.1, 'Expected in-phase pi C-C overlap in ethylene HOMO');
  assert.ok(dot(lumoC[0].p, lumoC[1].p) < -0.1, 'Expected out-of-phase pi* C-C node in ethylene LUMO');
});

test('benchmarkAsync supports mixed preset molecules, elements, and explicit XYZ systems', async () => {
  const res = await benchmarkAsync(
    [
      { molecule: 'water' },
      { molecule: 'He' },
      { name: 'Hydrogen Chloride', xyz: 'H 0 0 0\nCl 0 0 1.275' },
    ],
    [{ type: 'HF', basis: 'sto-3g' }]
  );
  assert.equal(res.results.length, 3);
  assert.equal(res.summary.failed, 0);
  assert.equal(res.results[0].formula, 'H₂O');
  assert.equal(res.results[1].formula, 'He');
  assert.equal(res.results[2].n_electrons, 18);
});

test('HCl/HF binary halide shorthands resolve cleanly and O2 defaults to triplet ground state', () => {
  const hcl = runSingleCalculation({ molecule: 'HCl', method: 'HF', basis: 'sto-3g' });
  assert.equal(hcl.formula, 'HCl');
  assert.equal(hcl.n_electrons, 18);
  assert.equal(hcl.point_group, 'C_inf_v');

  const hf = runSingleCalculation({ molecule: 'HF', method: 'HF', basis: 'sto-3g' });
  assert.equal(hf.formula, 'HF');
  assert.equal(hf.n_electrons, 10);

  const hafnium = runSingleCalculation({ molecule: 'Hf', method: 'HF', basis: 'sto-3g' });
  assert.equal(hafnium.formula, 'Hf');
  assert.equal(hafnium.point_group, 'SO(3)');

  const o2 = runSingleCalculation({ molecule: 'O2', method: 'HF', basis: 'sto-3g' });
  assert.equal(o2.spin, 2);
  assert.equal(o2.multiplicity, 3);
  assert.equal(o2.spin_treatment, 'UHF');
});
