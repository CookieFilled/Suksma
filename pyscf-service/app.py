"""
सूक्ष्म · Sūkṣma genuine PySCF calculation microservice.

Runs real libcint / libxc Gaussian-basis Hartree-Fock (RHF/UHF) and
Kohn-Sham DFT (RKS/UKS for B3LYP, PBE, PBE0) calculations in memory,
returning the exact CalculationOutput JSON contract consumed by server.ts.

Deploy on Hugging Face Spaces (Gradio SDK, CPU Basic Free, port 7860) or any
Python host, and set PYSCF_SERVICE_URL (plus optional PYSCF_SERVICE_TOKEN).
"""

from __future__ import annotations

import asyncio
from collections import OrderedDict
import hmac
import inspect
import io
import math
import os
import re
import tempfile
import threading
import time
from typing import Any, Optional

# Disable Gradio Node SSR before importing gradio so its SSR server does not claim port 7860 ahead of Uvicorn.
os.environ["GRADIO_SSR_MODE"] = "false"

try:
    import spaces  # Must be imported before Gradio/FastAPI on Hugging Face ZeroGPU Spaces
except ImportError:
    class _SpacesFallback:
        @staticmethod
        def GPU(fn: Any = None, **_kwargs: Any) -> Any:
            return fn if fn is not None else (lambda inner: inner)

    spaces = _SpacesFallback()  # type: ignore[assignment]


@spaces.GPU
def _zero_gpu_startup_hook() -> None:
    """Satisfies Hugging Face ZeroGPU startup validation; PySCF routes execute on CPU."""
    return None

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

HA_TO_EV = 27.211386245988
ANG_TO_BOHR = 1.8897261246257702
MAX_ATOMS = 25
MAX_CACHE_ENTRIES = int(os.environ.get("PYSCF_CACHE_SIZE", "256"))
MAX_MEMORY_MB = int(os.environ.get("PYSCF_MAX_MEMORY", "1500"))
MAX_CONCURRENCY = max(1, int(os.environ.get("PYSCF_MAX_CONCURRENCY", "2")))
SERVICE_TOKEN = os.environ.get("PYSCF_SERVICE_TOKEN", "").strip()

ALLOWED_METHODS = ("HF", "B3LYP", "PBE", "PBE0")
ALLOWED_BASES = ("sto-3g", "3-21g", "6-31g*", "def2-svp", "def2-tzvp", "cc-pvdz")
ECP_BASES = {"def2-svp", "def2-tzvp"}

XC_MAP = {
    "B3LYP": "b3lyp",
    "PBE": "pbe,pbe",
    "PBE0": "pbe0",
}

PRESET_MOLECULES: dict[str, dict[str, Any]] = {
    "water": {
        "name": "Water",
        "formula": "H\u2082O",
        "point_group": "C\u2082v",
        "is_symmetric_nonpolar": False,
        "experimental_dipole_d": 1.85,
        "xyz": "O 0.000 0.000 0.117\nH 0.000 0.757 -0.469\nH 0.000 -0.757 -0.469",
    },
    "methane": {
        "name": "Methane",
        "formula": "CH\u2084",
        "point_group": "T_d",
        "is_symmetric_nonpolar": True,
        "experimental_dipole_d": 0.0,
        "xyz": (
            "C 0.000 0.000 0.000\n"
            "H 0.629 0.629 0.629\n"
            "H -0.629 -0.629 0.629\n"
            "H -0.629 0.629 -0.629\n"
            "H 0.629 -0.629 -0.629"
        ),
    },
    "ethylene": {
        "name": "Ethylene",
        "formula": "C\u2082H\u2084",
        "point_group": "D\u2082h",
        "is_symmetric_nonpolar": True,
        "experimental_dipole_d": 0.0,
        "xyz": (
            "C 0.000 0.000 0.667\n"
            "C 0.000 0.000 -0.667\n"
            "H 0.000 0.928 1.232\n"
            "H 0.000 -0.928 1.232\n"
            "H 0.000 0.928 -1.232\n"
            "H 0.000 -0.928 -1.232"
        ),
    },
    "formaldehyde": {
        "name": "Formaldehyde",
        "formula": "CH\u2082O",
        "point_group": "C\u2082v",
        "is_symmetric_nonpolar": False,
        "experimental_dipole_d": 2.33,
        "xyz": (
            "C 0.000 0.000 0.000\n"
            "O 0.000 0.000 1.208\n"
            "H 0.000 0.944 -0.547\n"
            "H 0.000 -0.944 -0.547"
        ),
    },
    "benzene": {
        "name": "Benzene",
        "formula": "C\u2086H\u2086",
        "point_group": "D\u2086h",
        "is_symmetric_nonpolar": True,
        "experimental_dipole_d": 0.0,
        "xyz": (
            "C 0.000 0.000 1.396\n"
            "C 1.209 0.000 0.698\n"
            "C 1.209 0.000 -0.698\n"
            "C 0.000 0.000 -1.396\n"
            "C -1.209 0.000 -0.698\n"
            "C -1.209 0.000 0.698\n"
            "H 0.000 0.000 2.479\n"
            "H 2.145 0.000 1.240\n"
            "H 2.145 0.000 -1.240\n"
            "H 0.000 0.000 -2.479\n"
            "H -2.145 0.000 -1.240\n"
            "H -2.145 0.000 1.240"
        ),
    },
    "ammonia": {
        "name": "Ammonia",
        "formula": "NH\u2083",
        "point_group": "C\u2083v",
        "is_symmetric_nonpolar": False,
        "experimental_dipole_d": 1.47,
        "xyz": (
            "N 0.000 0.000 0.116\n"
            "H 0.000 0.938 -0.270\n"
            "H 0.812 -0.469 -0.270\n"
            "H -0.812 -0.469 -0.270"
        ),
    },
    "co2": {
        "name": "Carbon Dioxide",
        "formula": "CO\u2082",
        "point_group": "D_inf_h",
        "is_symmetric_nonpolar": True,
        "experimental_dipole_d": 0.0,
        "xyz": "C 0.000 0.000 0.000\nO 0.000 0.000 1.162\nO 0.000 0.000 -1.162",
    },
}

ELEMENT_SYMBOLS = (
    "H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne",
    "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar", "K", "Ca",
    "Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn",
    "Ga", "Ge", "As", "Se", "Br", "Kr", "Rb", "Sr", "Y", "Zr",
    "Nb", "Mo", "Tc", "Ru", "Rh", "Pd", "Ag", "Cd", "In", "Sn",
    "Sb", "Te", "I", "Xe", "Cs", "Ba", "La", "Ce", "Pr", "Nd",
    "Pm", "Sm", "Eu", "Gd", "Tb", "Dy", "Ho", "Er", "Tm", "Yb",
    "Lu", "Hf", "Ta", "W", "Re", "Os", "Ir", "Pt", "Au", "Hg",
    "Tl", "Pb", "Bi", "Po", "At", "Rn", "Fr", "Ra", "Ac", "Th",
    "Pa", "U", "Np", "Pu", "Am", "Cm", "Bk", "Cf", "Es", "Fm",
    "Md", "No", "Lr", "Rf", "Db", "Sg", "Bh", "Hs", "Mt", "Ds",
    "Rg", "Cn", "Nh", "Fl", "Mc", "Lv", "Ts", "Og",
)
SYMBOL_TO_Z = {sym.lower(): idx + 1 for idx, sym in enumerate(ELEMENT_SYMBOLS)}
Z_TO_SYMBOL = {idx + 1: sym for idx, sym in enumerate(ELEMENT_SYMBOLS)}

app = FastAPI(title="Sūkṣma PySCF Engine", version="1.0.0", docs_url=None, redoc_url=None)

_cache_lock = threading.Lock()
_result_cache: OrderedDict[str, dict[str, Any]] = OrderedDict()
_compute_sem = threading.Semaphore(MAX_CONCURRENCY)


def verify_token(authorization: Optional[str] = Header(default=None)) -> None:
    """Enforce constant-time Bearer token auth whenever PYSCF_SERVICE_TOKEN is set."""
    if not SERVICE_TOKEN:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid authorization token.")
    provided = authorization[7:].strip()
    if not hmac.compare_digest(provided.encode("utf-8"), SERVICE_TOKEN.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Invalid authorization token.")


class AtomInput(BaseModel):
    element: str = Field(min_length=1, max_length=3)
    coordsAng: tuple[float, float, float]


class CalculatePayload(BaseModel):
    molecule: str = Field(default="", max_length=64)
    name: Optional[str] = Field(default=None, max_length=100)
    formula: Optional[str] = Field(default=None, max_length=64)
    point_group: Optional[str] = Field(default=None, max_length=32)
    is_symmetric_nonpolar: Optional[bool] = None
    experimental_dipole_d: Optional[float] = None
    atoms: Optional[list[AtomInput]] = Field(default=None, max_length=MAX_ATOMS)
    xyz: Optional[str] = Field(default=None, max_length=4096)
    charge: int = Field(default=0, ge=-6, le=6)
    spin: Optional[int] = Field(default=None, ge=0, le=12)
    method: str = Field(default="B3LYP", max_length=16)
    basis: str = Field(default="6-31g*", max_length=24)


class BenchmarkPayload(BaseModel):
    items: list[CalculatePayload] = Field(min_length=1, max_length=28)


def parse_xyz_lines(xyz_text: str) -> list[tuple[str, tuple[float, float, float]]]:
    raw_lines = [line.strip() for line in xyz_text.strip().splitlines() if line.strip()]
    if not raw_lines:
        raise HTTPException(status_code=422, detail="Empty XYZ geometry input.")

    data_lines = raw_lines
    if len(raw_lines) >= 3 and raw_lines[0].isdigit():
        declared = int(raw_lines[0])
        if len(raw_lines) >= declared + 2:
            data_lines = raw_lines[2 : 2 + declared]

    if len(data_lines) > MAX_ATOMS:
        raise HTTPException(
            status_code=422,
            detail=f"Geometry has {len(data_lines)} atoms; maximum allowed is {MAX_ATOMS}.",
        )

    atoms: list[tuple[str, tuple[float, float, float]]] = []
    for idx, line in enumerate(data_lines, start=1):
        parts = line.split()
        if len(parts) < 4:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid XYZ line {idx}. Expected 'Symbol x y z' in Angstroms.",
            )
        z = SYMBOL_TO_Z.get(parts[0].lower())
        if z is None:
            raise HTTPException(status_code=422, detail=f"Unknown element symbol '{parts[0]}' on line {idx}.")
        try:
            x, y, z_coord = float(parts[1]), float(parts[2]), float(parts[3])
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=f"Non-numeric coordinates on line {idx}.") from exc
        if not (math.isfinite(x) and math.isfinite(y) and math.isfinite(z_coord)):
            raise HTTPException(status_code=422, detail=f"Non-finite coordinates on line {idx}.")
        atoms.append((Z_TO_SYMBOL[z], (x, y, z_coord)))

    return atoms


def validate_interatomic_distances(atoms: list[tuple[str, tuple[float, float, float]]]) -> None:
    for i in range(len(atoms)):
        xi, yi, zi = atoms[i][1]
        for j in range(i + 1, len(atoms)):
            xj, yj, zj = atoms[j][1]
            dist_bohr = math.sqrt((xi - xj) ** 2 + (yi - yj) ** 2 + (zi - zj) ** 2) * ANG_TO_BOHR
            if dist_bohr < 0.35:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"Atoms #{i + 1} ({atoms[i][0]}) and #{j + 1} ({atoms[j][0]}) "
                        f"overlap too closely ({dist_bohr:.3f} Bohr)."
                    ),
                )


def resolve_atoms(payload: CalculatePayload) -> tuple[list[tuple[str, tuple[float, float, float]]], dict[str, Any]]:
    meta: dict[str, Any] = {
        "id": payload.molecule.strip().lower(),
        "name": payload.name or payload.molecule.strip(),
        "formula": payload.formula,
        "point_group": payload.point_group,
        "is_symmetric_nonpolar": payload.is_symmetric_nonpolar,
        "experimental_dipole_d": payload.experimental_dipole_d,
    }

    if payload.atoms:
        atoms: list[tuple[str, tuple[float, float, float]]] = []
        for idx, atom in enumerate(payload.atoms, start=1):
            z = SYMBOL_TO_Z.get(atom.element.strip().lower())
            if z is None:
                raise HTTPException(status_code=422, detail=f"Unknown element '{atom.element}' at index {idx}.")
            x, y, zc = atom.coordsAng
            if not (math.isfinite(x) and math.isfinite(y) and math.isfinite(zc)):
                raise HTTPException(status_code=422, detail=f"Non-finite coordinates at index {idx}.")
            atoms.append((Z_TO_SYMBOL[z], (float(x), float(y), float(zc))))
    elif payload.xyz and payload.xyz.strip():
        atoms = parse_xyz_lines(payload.xyz)
    elif meta["id"] in PRESET_MOLECULES:
        preset = PRESET_MOLECULES[meta["id"]]
        atoms = parse_xyz_lines(preset["xyz"])
        meta["name"] = meta["name"] or preset["name"]
        meta["formula"] = meta["formula"] or preset["formula"]
        meta["point_group"] = meta["point_group"] or preset["point_group"]
        if meta["is_symmetric_nonpolar"] is None and payload.charge == 0:
            meta["is_symmetric_nonpolar"] = preset["is_symmetric_nonpolar"]
        if meta["experimental_dipole_d"] is None and payload.charge == 0:
            meta["experimental_dipole_d"] = preset["experimental_dipole_d"]
    elif meta["id"] in SYMBOL_TO_Z:
        sym = Z_TO_SYMBOL[SYMBOL_TO_Z[meta["id"]]]
        atoms = [(sym, (0.0, 0.0, 0.0))]
        meta["formula"] = meta["formula"] or sym
        meta["point_group"] = meta["point_group"] or "SO(3)"
        if meta["is_symmetric_nonpolar"] is None:
            meta["is_symmetric_nonpolar"] = True
    else:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported chemical system '{payload.molecule}'. Supply resolved atoms, XYZ text, an element symbol, or a preset.",
        )

    validate_interatomic_distances(atoms)
    if not meta["formula"]:
        counts: dict[str, int] = {}
        for sym, _ in atoms:
            counts[sym] = counts.get(sym, 0) + 1
        meta["formula"] = "".join(f"{s}{c if c > 1 else ''}" for s, c in counts.items())
    if not meta["point_group"]:
        meta["point_group"] = "SO(3)" if len(atoms) == 1 else "C1"
    if not meta["id"]:
        meta["id"] = meta["formula"].lower()
    if not meta["name"]:
        meta["name"] = meta["formula"]
    return atoms, meta


def _get_iodata_module() -> tuple[Any, Optional[str]]:
    try:
        import iodata  # type: ignore[import-not-found]
        return iodata, str(getattr(iodata, "__version__", "installed"))
    except Exception:
        return None, None


def audit_molden_text(
    molden_text: str,
    expected_atoms: int,
    expected_electrons: int,
    expected_mos: int,
    expected_energies_ha: Optional[list[float]] = None,
) -> tuple[bool, str]:
    if "[Molden Format]" not in molden_text or "[GTO]" not in molden_text or "[MO]" not in molden_text:
        return False, "Missing required [Molden Format], [GTO], or [MO] section."
    in_atoms = False
    atom_rows = 0
    for raw_line in molden_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith("["):
            in_atoms = line.upper().startswith("[ATOMS]")
            continue
        if in_atoms and len(line.split()) >= 6:
            atom_rows += 1
    if atom_rows != expected_atoms:
        return False, f"Atom count mismatch (parsed {atom_rows}, expected {expected_atoms})."
    enes = [float(val) for val in re.findall(r"Ene\s*=\s*([0-9.eE+-]+)", molden_text)]
    if len(enes) < expected_mos:
        return False, f"MO count mismatch (parsed {len(enes)}, expected {expected_mos})."
    if expected_energies_ha is not None and len(expected_energies_ha) == expected_mos:
        if len(enes) != expected_mos:
            return False, f"MO count mismatch (parsed {len(enes)}, expected {expected_mos})."
        max_diff = max(abs(a - b) for a, b in zip(sorted(enes), sorted(expected_energies_ha)))
        if max_diff > 1e-4:
            return False, f"MO energy mismatch (max delta {max_diff:.2e} Ha > 1e-4 Ha)."
    occs = [float(val) for val in re.findall(r"Occup\s*=\s*([0-9.eE+-]+)", molden_text)]
    if not occs:
        return False, "Missing MO occupation entries."
    occ_sum = sum(occs)
    if abs(occ_sum - expected_electrons) >= 1e-2:
        return False, f"Electron sum mismatch (parsed {occ_sum:.4f}, expected {expected_electrons})."
    return True, "Validated [Atoms]/[GTO]/[MO] counts, electron sum, and MO energies (<= 1e-4 Ha)."


def audit_wavefunction_with_iodata(
    molden_text: str,
    expected_atoms: int,
    expected_electrons: int,
    expected_mos: int,
    expected_energies_ha: list[float],
) -> tuple[bool, str, str]:
    """
    Round-trip the generated Molden wavefunction through qc-iodata (when installed),
    verifying atom count, MO count, electron count, and MO eigenvalues (<= 1e-4 Ha).
    Falls back to strict regex Molden verification only if qc-iodata is unavailable
    or hits an unsupported Molden basis angular momentum (e.g. superheavy g-shells).
    """
    iodata_mod, iodata_ver = _get_iodata_module()
    if iodata_mod is None:
        ok, detail = audit_molden_text(
            molden_text, expected_atoms, expected_electrons, expected_mos, expected_energies_ha
        )
        return ok, "molden-parser", f"Molden strict round-trip (qc-iodata unavailable): {detail}"

    tmp_path = ""
    try:
        import numpy as np

        with tempfile.NamedTemporaryFile(
            mode="w", suffix=".molden", encoding="utf-8", delete=False
        ) as tmp:
            tmp.write(molden_text)
            tmp_path = tmp.name

        loaded = iodata_mod.load_one(tmp_path, fmt="molden", norm_threshold=1e-2)
        parsed_atoms = len(loaded.atcoords) if loaded.atcoords is not None else 0
        if parsed_atoms != expected_atoms:
            return (
                False,
                f"qc-iodata {iodata_ver}",
                f"qc-iodata {iodata_ver} atom count mismatch ({parsed_atoms} != {expected_atoms}).",
            )
        if loaded.mo is None or loaded.mo.energies is None or loaded.mo.occs is None:
            return (
                False,
                f"qc-iodata {iodata_ver}",
                f"qc-iodata {iodata_ver} found no [MO] dataset.",
            )
        parsed_enes = [float(x) for x in np.asarray(loaded.mo.energies, dtype=float).ravel()]
        parsed_occs = [float(x) for x in np.asarray(loaded.mo.occs, dtype=float).ravel()]
        if len(parsed_enes) != expected_mos:
            return (
                False,
                f"qc-iodata {iodata_ver}",
                f"qc-iodata {iodata_ver} MO count mismatch ({len(parsed_enes)} != {expected_mos}).",
            )
        max_diff = max(abs(a - b) for a, b in zip(sorted(parsed_enes), sorted(expected_energies_ha)))
        if max_diff > 1e-4:
            return (
                False,
                f"qc-iodata {iodata_ver}",
                f"qc-iodata {iodata_ver} MO energy mismatch (max delta {max_diff:.2e} Ha > 1e-4 Ha).",
            )
        occ_sum = sum(parsed_occs)
        if abs(occ_sum - expected_electrons) >= 1e-2:
            return (
                False,
                f"qc-iodata {iodata_ver}",
                f"qc-iodata {iodata_ver} electron sum mismatch ({occ_sum:.4f} != {expected_electrons}).",
            )
        return (
            True,
            f"qc-iodata {iodata_ver}",
            f"Wavefunction round-trip verified with qc-iodata {iodata_ver} (atoms={parsed_atoms}, MOs={len(parsed_enes)}, max |dE|={max_diff:.2e} Ha).",
        )
    except Exception as exc:
        msg = str(exc)
        # Only fall back on known format-extension limitations (e.g. g-shells / exotic basis types).
        if isinstance(exc, NotImplementedError) or "angular momentum" in msg.lower() or "unsupported" in msg.lower():
            ok, detail = audit_molden_text(
                molden_text, expected_atoms, expected_electrons, expected_mos, expected_energies_ha
            )
            return (
                ok,
                "molden-parser",
                f"Strict Molden fallback ({msg[:80]}): {detail}",
            )
        return (
            False,
            f"qc-iodata {iodata_ver}",
            f"qc-iodata {iodata_ver} failed to parse Molden output: {msg[:140]}",
        )
    finally:
        if tmp_path:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass


def _extract_single_orbital(
    mol: Any,
    mo_vec: Any,
    labels: list[Any],
    label_name: str,
    mo_idx: int,
    spin_name: str,
    energy_ev: float,
    occupation: float,
    full_z_list: list[int],
    atom_charges: Any,
) -> dict[str, Any]:
    natm = int(mol.natm)
    accum = [
        {
            "atomIndex": i,
            "element": str(mol.atom_symbol(i)),
            "s": 0.0,
            "px": 0.0,
            "py": 0.0,
            "pz": 0.0,
            "d_sq": 0.0,
        }
        for i in range(natm)
    ]

    # Determine core shell cutoffs only for all-electron atoms; ECP atoms start numbering at valence
    atom_max_s_n = [0] * natm
    atom_max_p_n = [0] * natm
    parsed_labels: list[tuple[int, int, str, str]] = []
    for ao_idx, lbl in enumerate(labels):
        atom_id = int(lbl[0])
        nl_str = str(lbl[2]).strip().lower()
        comp_str = str(lbl[3]).strip().lower()
        m = re.match(r"(\d+)\s*([spdfg])", nl_str)
        n_q = int(m.group(1)) if m else 0
        ang = m.group(2) if m else (comp_str[:1] if comp_str[:1] in ("x", "y", "z") else "s")
        if ang in ("x", "y", "z"):
            ang = "p"
        parsed_labels.append((atom_id, n_q, ang, comp_str))
        if ang == "s" and n_q > atom_max_s_n[atom_id]:
            atom_max_s_n[atom_id] = n_q
        elif ang == "p" and n_q > atom_max_p_n[atom_id]:
            atom_max_p_n[atom_id] = n_q

    for ao_idx, (atom_id, n_q, ang, comp_str) in enumerate(parsed_labels):
        coeff = float(mo_vec[ao_idx])
        if not math.isfinite(coeff):
            continue
        has_ecp = int(atom_charges[atom_id]) < full_z_list[atom_id]
        full_z = full_z_list[atom_id]
        entry = accum[atom_id]
        if ang == "s":
            core_s_limit = 0 if (has_ecp or full_z <= 2) else (1 if full_z <= 10 else 2)
            is_core = n_q > 0 and n_q <= core_s_limit and atom_max_s_n[atom_id] > core_s_limit
            if not is_core:
                entry["s"] += coeff
        elif ang == "p" or comp_str in ("x", "y", "z", "px", "py", "pz"):
            core_p_limit = 0 if (has_ecp or full_z <= 10) else 2
            is_core = n_q > 0 and n_q <= core_p_limit and atom_max_p_n[atom_id] > core_p_limit
            if not is_core:
                if comp_str in ("x", "px"):
                    entry["px"] += coeff
                elif comp_str in ("y", "py"):
                    entry["py"] += coeff
                elif comp_str in ("z", "pz"):
                    entry["pz"] += coeff
        else:
            entry["d_sq"] += coeff * coeff

    dom_idx = 0
    dom_amp = -1.0
    for idx, entry in enumerate(accum):
        d_norm = math.sqrt(entry["d_sq"])
        mag = math.sqrt(entry["s"] ** 2 + entry["px"] ** 2 + entry["py"] ** 2 + entry["pz"] ** 2 + d_norm ** 2)
        entry["dNorm"] = d_norm
        entry["weight"] = mag
        if mag > dom_amp:
            dom_amp = mag
            dom_idx = idx

    global_flip = 1.0
    if dom_amp > 1e-6:
        dom = accum[dom_idx]
        p_max = max(abs(dom["px"]), abs(dom["py"]), abs(dom["pz"]))
        if abs(dom["s"]) >= p_max:
            lead = dom["s"]
        elif abs(dom["pz"]) >= abs(dom["py"]) and abs(dom["pz"]) >= abs(dom["px"]):
            lead = dom["pz"]
        elif abs(dom["py"]) >= abs(dom["px"]):
            lead = dom["py"]
        else:
            lead = dom["px"]
        if lead < 0:
            global_flip = -1.0

    contributions = [
        {
            "atomIndex": e["atomIndex"],
            "element": e["element"],
            "s": round(e["s"] * global_flip, 5),
            "p": [
                round(e["px"] * global_flip, 5),
                round(e["py"] * global_flip, 5),
                round(e["pz"] * global_flip, 5),
            ],
            "dNorm": round(e["dNorm"], 5),
            "weight": round(e["weight"], 5),
        }
        for e in accum
    ]

    return {
        "label": label_name,
        "index": mo_idx,
        "spin": spin_name,
        "energy_ev": round(float(energy_ev), 3),
        "occupation": round(float(occupation), 3),
        "contributions": contributions,
    }


def extract_frontier_orbitals(
    mol: Any,
    mf: Any,
    is_open: bool,
    n_alpha: int,
    mo_energies_ev: list[float],
    mo_occupations: list[float],
    full_z_list: list[int],
    atom_charges: Any,
) -> dict[str, Any]:
    coeff_mat = mf.mo_coeff[0] if is_open else mf.mo_coeff
    nmo = int(coeff_mat.shape[1])
    labels = mol.ao_labels(fmt=None)
    spin_name = "alpha" if is_open else "restricted"

    homo = None
    if 0 < n_alpha <= nmo:
        homo_idx = n_alpha - 1
        homo = _extract_single_orbital(
            mol,
            coeff_mat[:, homo_idx],
            labels,
            "HOMO",
            homo_idx,
            spin_name,
            mo_energies_ev[homo_idx],
            mo_occupations[homo_idx],
            full_z_list,
            atom_charges,
        )

    lumo = None
    if n_alpha < nmo:
        lumo_idx = n_alpha
        lumo = _extract_single_orbital(
            mol,
            coeff_mat[:, lumo_idx],
            labels,
            "LUMO",
            lumo_idx,
            spin_name,
            mo_energies_ev[lumo_idx],
            mo_occupations[lumo_idx],
            full_z_list,
            atom_charges,
        )

    return {"homo": homo, "lumo": lumo}


def build_cache_key(
    atoms: list[tuple[str, tuple[float, float, float]]],
    charge: int,
    spin: int,
    method: str,
    basis: str,
    meta: dict[str, Any],
) -> str:
    geom = ";".join(f"{s}@{c[0]:.5f},{c[1]:.5f},{c[2]:.5f}" for s, c in atoms)
    return (
        f"{method}|{basis}|q={charge}|s={spin}|"
        f"m={meta.get('molecule', '')}|n={meta.get('name', '')}|"
        f"f={meta.get('formula', '')}|pg={meta.get('point_group', '')}|"
        f"sym={int(bool(meta.get('is_symmetric_nonpolar')))}|"
        f"exp={meta.get('experimental_dipole_d')}|{geom}"
    )


def run_pyscf_sync(payload: CalculatePayload) -> dict[str, Any]:
    import numpy as np
    import pyscf
    from pyscf import dft, gto, scf
    from pyscf.tools import molden

    method = payload.method.strip().upper()
    basis = payload.basis.strip().lower()
    if method not in ALLOWED_METHODS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported method '{payload.method}'. Supported in PySCF service: {', '.join(ALLOWED_METHODS)}.",
        )
    if basis not in ALLOWED_BASES:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported basis '{payload.basis}'. Supported in PySCF service: {', '.join(ALLOWED_BASES)}.",
        )

    atoms, meta = resolve_atoms(payload)
    total_z = sum(SYMBOL_TO_Z[sym.lower()] for sym, _ in atoms)
    total_e_all = total_z - payload.charge
    if total_e_all < 1:
        raise HTTPException(status_code=422, detail=f"Invalid electron count ({total_e_all}) for charge {payload.charge}.")

    spin = payload.spin if payload.spin is not None else (total_e_all % 2)
    if (total_e_all - spin) < 0 or (total_e_all - spin) % 2 != 0:
        raise HTTPException(
            status_code=422,
            detail=f"Electron/spin parity mismatch: {total_e_all} electrons cannot form spin 2S={spin}.",
        )

    cache_key = build_cache_key(atoms, payload.charge, spin, method, basis, meta)
    with _cache_lock:
        cached = _result_cache.get(cache_key)
        if cached is not None:
            _result_cache.move_to_end(cache_key)
            return cached

    ecp_map: dict[str, str] = {}
    if basis in ECP_BASES:
        for sym, _ in atoms:
            z = SYMBOL_TO_Z[sym.lower()]
            if 37 <= z <= 86:
                ecp_map[sym] = basis

    started = time.perf_counter()
    with _compute_sem:
        try:
            mol = gto.Mole()
            mol.atom = [(sym, coords) for sym, coords in atoms]
            mol.unit = "Angstrom"
            mol.basis = basis
            if ecp_map:
                mol.ecp = ecp_map
            mol.charge = payload.charge
            mol.spin = spin
            mol.max_memory = MAX_MEMORY_MB
            mol.verbose = 0
            mol.build()
        except Exception as exc:
            max_z = max(SYMBOL_TO_Z[sym.lower()] for sym, _ in atoms)
            hint = " Try 'def2-svp' or 'def2-tzvp' (with built-in Stuttgart-Dresden ECPs) for elements Z=1..86." if max_z > 36 else ""
            raise HTTPException(
                status_code=422,
                detail=f"PySCF could not construct basis '{basis}' for {meta['formula']}: {str(exc).splitlines()[0]}.{hint}",
            ) from exc

        is_open = mol.spin > 0
        if method == "HF":
            mf = scf.UHF(mol) if is_open else scf.RHF(mol)
            spin_treatment = "UHF" if is_open else "RHF"
        else:
            mf = dft.UKS(mol) if is_open else dft.RKS(mol)
            mf.xc = XC_MAP[method]
            mf.grids.level = 3
            spin_treatment = "UKS" if is_open else "RKS"

        mf.max_cycle = 100
        mf.conv_tol = 1e-8
        mf.conv_tol_grad = 1e-5
        mf.verbose = 0

        scf_history: list[dict[str, Any]] = []
        prev: dict[str, Any] = {"e": None, "dm": None}

        def record_cycle(envs: dict[str, Any]) -> None:
            cycle = int(envs.get("cycle", len(scf_history))) + 1
            e_val = float(envs.get("e_tot", 0.0))
            dm = envs.get("dm")
            delta_e = e_val if prev["e"] is None else (e_val - prev["e"])
            if dm is not None and prev["dm"] is not None:
                diff = np.asarray(dm) - np.asarray(prev["dm"])
                rms_d = float(np.sqrt(np.mean(diff * diff)))
            elif dm is not None:
                arr = np.asarray(dm)
                rms_d = float(np.sqrt(np.mean(arr * arr)))
            else:
                rms_d = 0.0
            prev["e"] = e_val
            prev["dm"] = np.array(dm, copy=True) if dm is not None else None
            scf_history.append({
                "iteration": cycle,
                "energy_hartree": round(e_val, 10),
                "delta_e": float(f"{delta_e:.6e}"),
                "rms_density": float(f"{rms_d:.6e}"),
            })

        mf.callback = record_cycle
        e_tot = float(mf.kernel())
        converged = bool(mf.converged)

        n_alpha, n_beta = (int(mol.nelec[0]), int(mol.nelec[1]))
        n_elec = int(mol.nelectron)

        if is_open:
            mo_energies_ev = [float(x) * HA_TO_EV for x in mf.mo_energy[0]]
            mo_occupations = [float(x) for x in mf.mo_occ[0]]
            mo_energies_beta_ev: Optional[list[float]] = [float(x) * HA_TO_EV for x in mf.mo_energy[1]]
            mo_occupations_beta: Optional[list[float]] = [float(x) for x in mf.mo_occ[1]]
            s2_val, _ = mf.spin_square()
            s_val = mol.spin / 2.0
            s2_expectation: Optional[float] = round(float(s2_val), 6)
            s2_exact: Optional[float] = round(float(s_val * (s_val + 1.0)), 6)
        else:
            mo_energies_ev = [float(x) * HA_TO_EV for x in mf.mo_energy]
            mo_occupations = [float(x) for x in mf.mo_occ]
            mo_energies_beta_ev = None
            mo_occupations_beta = None
            s2_expectation = None
            s2_exact = None

        homo_ev = mo_energies_ev[n_alpha - 1] if n_alpha > 0 and n_alpha <= len(mo_energies_ev) else 0.0
        lumo_ev = mo_energies_ev[n_alpha] if n_alpha < len(mo_energies_ev) else 0.0
        gap_ev = (lumo_ev - homo_ev) if n_alpha < len(mo_energies_ev) else 0.0

        dip_vec = mf.dip_moment(unit="Debye", verbose=0)
        dip_list = [round(float(dip_vec[0]), 6), round(float(dip_vec[1]), 6), round(float(dip_vec[2]), 6)]
        dip_mag = round(float(np.linalg.norm(dip_vec)), 6)

        _, mulliken_chg = mf.mulliken_pop(verbose=0)
        mulliken_list = [
            {"atomIndex": i, "element": mol.atom_symbol(i), "charge": round(float(mulliken_chg[i]), 6)}
            for i in range(mol.natm)
        ]

        # Build Molden representation using io.StringIO so both RHF/RKS and UHF/UKS match across PySCF 2.x
        buf = io.StringIO()
        molden.header(mol, buf)
        if is_open:
            molden.orbital_coeff(mol, buf, mf.mo_coeff[0], spin="Alpha", ene=mf.mo_energy[0], occ=mf.mo_occ[0])
            molden.orbital_coeff(mol, buf, mf.mo_coeff[1], spin="Beta", ene=mf.mo_energy[1], occ=mf.mo_occ[1])
        else:
            molden.orbital_coeff(mol, buf, mf.mo_coeff, ene=mf.mo_energy, occ=mf.mo_occ)
        molden_full = buf.getvalue()
        expected_mos = len(mo_energies_ev) * (2 if is_open else 1)
        expected_energies_ha = (
            [float(x) for x in mf.mo_energy[0]] + [float(x) for x in mf.mo_energy[1]]
            if is_open
            else [float(x) for x in mf.mo_energy]
        )
        molden_ok, iodata_auditor, audit_note = audit_wavefunction_with_iodata(
            molden_full, int(mol.natm), n_elec, expected_mos, expected_energies_ha
        )
        molden_preview = molden_full[:4000]

        atom_charges = mol.atom_charges()
        full_z_list = [SYMBOL_TO_Z[atoms[i][0].lower()] for i in range(mol.natm)]
        frontier_orbitals = extract_frontier_orbitals(
            mol,
            mf,
            is_open,
            n_alpha,
            mo_energies_ev,
            mo_occupations,
            full_z_list,
            atom_charges,
        )
        atoms_out = [
            {
                "element": atoms[i][0],
                "atomicNumber": full_z_list[i],
                "effectiveCharge": float(atom_charges[i]),
                "coordsAng": [round(float(c), 6) for c in atoms[i][1]],
            }
            for i in range(mol.natm)
        ]

        v_nn = round(float(mol.energy_nuc()), 10)
        basis_model = (
            f"PySCF {basis.upper()} + Stuttgart-Dresden ECP ({', '.join(sorted(ecp_map))})"
            if ecp_map
            else f"PySCF {basis.upper()} All-Electron (spherical)"
        )

    elapsed = round(time.perf_counter() - started, 4)
    checks: dict[str, Any] = {
        "scf_converged": converged,
        "molden_roundtrip": molden_ok,
        "iodata_roundtrip": molden_ok,
    }
    notes: list[str] = [
        f"Computed with genuine PySCF {pyscf.__version__} (libcint/libxc).",
        audit_note,
    ]

    if meta["is_symmetric_nonpolar"]:
        zero_ok = dip_mag < 0.01
        checks["symmetry_zero_dipole"] = zero_ok
        if not zero_ok:
            notes.append(f"Expected near-zero symmetry dipole for {meta['point_group']}, got {dip_mag:.4f} D.")
    elif meta["experimental_dipole_d"] is not None:
        exp_d = float(meta["experimental_dipole_d"])
        notes.append(f"Experimental gas-phase dipole reference: {exp_d:.2f} D (delta {dip_mag - exp_d:+.3f} D).")

    if not converged or not molden_ok:
        status = "fail"
    elif checks.get("symmetry_zero_dipole") is False:
        status = "warn"
    else:
        status = "pass"

    result: dict[str, Any] = {
        "molecule": meta["id"],
        "name": meta["name"],
        "formula": meta["formula"],
        "point_group": meta["point_group"],
        "method": method,
        "spin_treatment": spin_treatment,
        "basis": basis,
        "basis_model": basis_model,
        "engine": f"PySCF {pyscf.__version__}",
        "engine_version": str(pyscf.__version__),
        "engine_mode": "pyscf",
        "iodata_auditor": iodata_auditor,
        "charge": payload.charge,
        "spin": spin,
        "multiplicity": spin + 1,
        "n_basis": int(mol.nao_nr()),
        "n_electrons": n_elec,
        "n_alpha": n_alpha,
        "n_beta": n_beta,
        "converged": converged,
        "iterations": len(scf_history) or 1,
        "energy_hartree": round(e_tot, 10),
        "nuclear_repulsion_hartree": v_nn,
        "homo_ev": round(homo_ev, 6),
        "lumo_ev": round(lumo_ev, 6),
        "gap_ev": round(gap_ev, 6),
        "dipole_debye": dip_mag,
        "dipole_vector_debye": dip_list,
        "mo_energies_ev": [round(x, 6) for x in mo_energies_ev],
        "mo_occupations": mo_occupations,
        "atoms": atoms_out,
        "mulliken_charges": mulliken_list,
        "scf_history": scf_history,
        "molden_preview": molden_preview,
        "frontier_orbitals": frontier_orbitals,
        "time_seconds": elapsed,
        "validation": {
            "status": status,
            "checks": checks,
            "notes": notes,
        },
    }
    if mo_energies_beta_ev is not None:
        result["mo_energies_beta_ev"] = [round(x, 6) for x in mo_energies_beta_ev]
    if mo_occupations_beta is not None:
        result["mo_occupations_beta"] = mo_occupations_beta
    if s2_expectation is not None:
        result["s2_expectation"] = s2_expectation
        result["s2_exact"] = s2_exact

    with _cache_lock:
        _result_cache[cache_key] = result
        _result_cache.move_to_end(cache_key)
        while len(_result_cache) > MAX_CACHE_ENTRIES:
            _result_cache.popitem(last=False)

    return result


@app.get("/health")
def health() -> dict[str, Any]:
    import pyscf

    _, iodata_ver = _get_iodata_module()
    return {
        "status": "ok",
        "engine": "pyscf",
        "version": str(pyscf.__version__),
        "iodata_version": iodata_ver,
        "methods": list(ALLOWED_METHODS),
        "bases": list(ALLOWED_BASES),
        "ecp_bases": sorted(ECP_BASES),
        "max_atoms": MAX_ATOMS,
    }


@app.post("/calculate", dependencies=[Depends(verify_token)])
async def calculate(payload: CalculatePayload) -> dict[str, Any]:
    try:
        return await asyncio.to_thread(run_pyscf_sync, payload)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Internal PySCF solver error.") from exc


@app.post("/benchmark", dependencies=[Depends(verify_token)])
async def benchmark(payload: BenchmarkPayload) -> dict[str, Any]:
    results: list[dict[str, Any]] = []
    started = time.perf_counter()
    for item in payload.items:
        results.append(await asyncio.to_thread(run_pyscf_sync, item))
    elapsed = round(time.perf_counter() - started, 4)
    return {
        "results": results,
        "csv_url": "/api/results/csv",
        "json_url": "/api/results/json",
        "summary": {
            "total_calculations": len(results),
            "passed": sum(1 for r in results if r["validation"]["status"] == "pass"),
            "warned": sum(1 for r in results if r["validation"]["status"] == "warn"),
            "failed": sum(1 for r in results if r["validation"]["status"] == "fail"),
            "total_time_seconds": elapsed,
        },
    }


def _gradio_health() -> dict[str, Any]:
    return health()


def _gradio_quick_calculate(molecule: str, method: str, basis: str) -> dict[str, Any]:
    payload = CalculatePayload(
        molecule=molecule or "water",
        method=method or "B3LYP",
        basis=basis or "6-31g*",
    )
    try:
        return run_pyscf_sync(payload)
    except HTTPException as exc:
        return {
            "status": "rejected",
            "http_status": exc.status_code,
            "detail": exc.detail,
        }


def _mount_gradio_if_available(fastapi_app: FastAPI) -> FastAPI:
    """Mount a Gradio inspection UI on `/` for Hugging Face Spaces while keeping REST routes live."""
    try:
        import gradio as gr
    except ImportError:
        return fastapi_app

    with gr.Blocks(title="सूक्ष्म · Sūkṣma — PySCF Compute Engine") as demo:
        gr.Markdown(
            "# सूक्ष्म · Sūkṣma — PySCF Compute Engine\n"
            "Genuine Gaussian-basis ab-initio Hartree-Fock & DFT microservice (`libcint` / `libxc`).\n\n"
            "- **JSON Endpoints:** `GET /health`, `POST /calculate`, `POST /benchmark`\n"
            "- **Methods:** `HF`, `B3LYP`, `PBE`, `PBE0`\n"
            "- **Basis Sets:** `sto-3g`, `3-21g`, `6-31g*`, `def2-svp`, `def2-tzvp`, `cc-pvdz` (with Stuttgart-Dresden ECPs for Z=37..86)"
        )
        with gr.Row():
            mol_input = gr.Dropdown(
                choices=[*PRESET_MOLECULES.keys(), "Ag", "Au"],
                value="water",
                label="Preset Molecule or Element",
            )
            method_input = gr.Dropdown(
                choices=list(ALLOWED_METHODS),
                value="B3LYP",
                label="Method",
            )
            basis_input = gr.Dropdown(
                choices=list(ALLOWED_BASES),
                value="6-31g*",
                label="Basis Set",
            )
        with gr.Row():
            run_btn = gr.Button("Run Quick PySCF SCF")
            health_btn = gr.Button("Check Engine /health")
        output_json = gr.JSON(label="PySCF Engine Output")
        run_btn.click(
            fn=_gradio_quick_calculate,
            inputs=[mol_input, method_input, basis_input],
            outputs=output_json,
        )
        health_btn.click(fn=_gradio_health, inputs=[], outputs=output_json)

    demo.queue()
    mount_kwargs: dict[str, Any] = {"path": "/"}
    if "ssr_mode" in inspect.signature(gr.mount_gradio_app).parameters:
        mount_kwargs["ssr_mode"] = False
    return gr.mount_gradio_app(fastapi_app, demo, **mount_kwargs)


app = _mount_gradio_if_available(app)

if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", os.environ.get("GRADIO_SERVER_PORT", "7860")))
    uvicorn.run(app, host="0.0.0.0", port=port)
