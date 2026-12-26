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
import base64
from collections import OrderedDict
import hashlib
import hmac
import inspect
import io
import math
import os
import re
import struct
import tempfile
import threading
import time
from typing import Any, Optional

# Ensure Matplotlib uses a writable config cache directory on read-only containers.
os.environ.setdefault("MPLCONFIGDIR", os.path.join(tempfile.gettempdir(), "matplotlib"))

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
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

HA_TO_EV = 27.211386245988
ANG_TO_BOHR = 1.8897261246257702
MAX_ATOMS = 25
MAX_CACHE_ENTRIES = int(os.environ.get("PYSCF_CACHE_SIZE", "256"))
MAX_PDF_CACHE_ENTRIES = int(os.environ.get("PYSCF_PDF_CACHE_SIZE", "24"))
MAX_MEMORY_MB = int(os.environ.get("PYSCF_MAX_MEMORY", "1500"))
MAX_CONCURRENCY = max(1, int(os.environ.get("PYSCF_MAX_CONCURRENCY", "2")))
SERVICE_TOKEN = os.environ.get("PYSCF_SERVICE_TOKEN", "").strip()
REQUIRE_SERVICE_TOKEN = os.environ.get("PYSCF_REQUIRE_TOKEN", "").strip().lower() in {"1", "true", "yes"}
ALLOW_PUBLIC_GRADIO_CALC = os.environ.get("ALLOW_PUBLIC_GRADIO_CALC", "").strip().lower() in {"1", "true", "yes"}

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

# Allow direct browser BYO-Compute calls from Sūkṣma or loopback without wildcard credentials.
_CORS_REGEX = os.environ.get(
    "PYSCF_CORS_ORIGIN_REGEX",
    r"^https://suksma-alpha\.vercel\.app$|^http://(localhost|127\.0\.0\.1)(:\d+)?$",
).strip()
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=_CORS_REGEX,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["Content-Disposition", "X-Suksma-Pdf-Engine"],
)


class _PrivateNetworkAccessMiddleware:
    """Echo Access-Control-Allow-Private-Network only on approved CORS preflights."""

    def __init__(self, wrapped_app: Any) -> None:
        self._app = wrapped_app

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") != "http" or scope.get("method") != "OPTIONS":
            await self._app(scope, receive, send)
            return

        req_headers = {k.lower(): v for k, v in scope.get("headers", [])}
        wants_pna = req_headers.get(b"access-control-request-private-network", b"").lower() == b"true"
        if not wants_pna:
            await self._app(scope, receive, send)
            return

        async def send_with_pna(message: dict[str, Any]) -> None:
            if message.get("type") == "http.response.start":
                headers = list(message.get("headers", []))
                has_acao = any(k.lower() == b"access-control-allow-origin" for k, _ in headers)
                if has_acao:
                    headers.append((b"access-control-allow-private-network", b"true"))
                    message = {**message, "headers": headers}
            await send(message)

        await self._app(scope, receive, send_with_pna)


app.add_middleware(_PrivateNetworkAccessMiddleware)

_cache_lock = threading.Lock()
_result_cache: OrderedDict[str, dict[str, Any]] = OrderedDict()
_pdf_cache: OrderedDict[str, bytes] = OrderedDict()
_compute_sem = threading.Semaphore(MAX_CONCURRENCY)


def verify_token(authorization: Optional[str] = Header(default=None)) -> None:
    """Enforce constant-time Bearer token auth whenever PYSCF_SERVICE_TOKEN is set or required."""
    if not SERVICE_TOKEN:
        if REQUIRE_SERVICE_TOKEN:
            raise HTTPException(
                status_code=503,
                detail="Server misconfigured: PYSCF_REQUIRE_TOKEN is enabled but PYSCF_SERVICE_TOKEN is unset.",
            )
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


class FiguresPdfPayload(CalculatePayload):
    structure_png_b64: Optional[str] = Field(default=None, max_length=260_000)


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


def _get_matplotlib_version() -> Optional[str]:
    try:
        import matplotlib  # type: ignore[import-not-found]
        return str(getattr(matplotlib, "__version__", "installed"))
    except Exception:
        return None


def _sanitize_pdf_filename(label: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", label).strip("_").lower()
    return cleaned or "molecule"


_PNG_SIG = b"\x89PNG\r\n\x1a\n"
_CPK_COLORS: dict[str, str] = {
    "H": "#e2e8f0",
    "C": "#475569",
    "N": "#2563eb",
    "O": "#dc2626",
    "F": "#16a34a",
    "Cl": "#15803d",
    "Br": "#991b1b",
    "I": "#6b21a8",
    "S": "#ca8a04",
    "P": "#ea580c",
    "B": "#f97316",
    "Si": "#b45309",
    "Fe": "#c2410c",
    "Cu": "#b45309",
    "Ag": "#94a3b8",
    "Au": "#d97706",
}


def _decode_structure_png(b64_raw: Optional[str]) -> Optional[bytes]:
    if not b64_raw or not isinstance(b64_raw, str):
        return None
    stripped = b64_raw.strip()
    if stripped.startswith("data:image/png;base64,"):
        stripped = stripped.split(",", 1)[1]
    if not stripped or len(stripped) > 260_000:
        return None
    try:
        raw = base64.b64decode(stripped, validate=True)
    except Exception:
        return None
    if len(raw) < 24 or raw[:8] != _PNG_SIG or raw[12:16] != b"IHDR":
        return None
    width, height = struct.unpack(">II", raw[16:24])
    if width < 1 or height < 1 or width > 1600 or height > 1200:
        return None
    return raw


def _draw_fallback_structure_2d(ax_obj: Any, result: dict[str, Any]) -> None:
    import numpy as np

    atom_list = result.get("atoms", [])
    if not atom_list:
        ax_obj.axis("off")
        return

    coords = np.array([a["coordsAng"] for a in atom_list], dtype=float)
    center = coords.mean(axis=0)
    rel = coords - center

    # Three-quarter yaw/pitch rotation matching the workbench viewer framing.
    yaw, pitch = 0.58, 0.34
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    rot_y = np.array([[cy, 0.0, sy], [0.0, 1.0, 0.0], [-sy, 0.0, cy]])
    rot_x = np.array([[1.0, 0.0, 0.0], [0.0, cp, -sp], [0.0, sp, cp]])
    proj = (rot_x @ (rot_y @ rel.T)).T

    # Distance-based bond inference
    bonds: list[tuple[int, int, float]] = []
    for i in range(len(atom_list)):
        for j in range(i + 1, len(atom_list)):
            dist = float(np.linalg.norm(coords[i] - coords[j]))
            el_i, el_j = atom_list[i]["element"], atom_list[j]["element"]
            max_bond = 1.35 if (el_i == "H" or el_j == "H") else 2.15
            if 0.4 < dist <= max_bond:
                bonds.append((i, j, 0.5 * (proj[i, 2] + proj[j, 2])))

    span = max(float(np.max(np.abs(proj[:, :2]))) * 1.45, 1.35)
    ax_obj.set_xlim(-span, span)
    ax_obj.set_ylim(-span * 0.78, span * 0.78)
    ax_obj.set_aspect("equal", adjustable="box")
    ax_obj.axis("off")

    for i, j, _z in sorted(bonds, key=lambda b: b[2]):
        ax_obj.plot(
            [proj[i, 0], proj[j, 0]],
            [proj[i, 1], proj[j, 1]],
            color="#64748b",
            lw=3.2,
            solid_capstyle="round",
            zorder=1,
        )

    for idx in sorted(range(len(atom_list)), key=lambda k: proj[k, 2]):
        sym = atom_list[idx]["element"]
        col = _CPK_COLORS.get(sym, "#64748b")
        sz = 190 if sym == "H" else (540 if atom_list[idx].get("atomicNumber", 6) > 20 else 390)
        px, py = float(proj[idx, 0]), float(proj[idx, 1])
        ax_obj.scatter([px], [py], s=sz, color=col, edgecolor="#0f172a", linewidth=0.9, zorder=3 + idx * 0.01)
        ink = "#0f172a" if sym in ("H", "Ag", "S") else "#ffffff"
        ax_obj.text(px, py, sym, ha="center", va="center", fontsize=6.6 if sym == "H" else 7.6, fontweight="bold", color=ink, zorder=4 + idx * 0.01)


def _compute_plane_basis(atoms: list[tuple[str, tuple[float, float, float]]]) -> tuple[Any, Any, Any, Any]:
    import numpy as np

    coords = np.array([c for _, c in atoms], dtype=float)
    center = coords.mean(axis=0)
    if len(atoms) < 3:
        return (
            center,
            np.array([1.0, 0.0, 0.0]),
            np.array([0.0, 1.0, 0.0]),
            np.array([0.0, 0.0, 1.0]),
        )
    centered = coords - center
    _, svals, vt = np.linalg.svd(centered, full_matrices=True)
    if len(svals) < 2 or svals[1] < 1e-3:
        # Linear molecule: orient along bond axis (u) with arbitrary perpendicular axes (v, n).
        u = vt[0] / max(np.linalg.norm(vt[0]), 1e-12)
        ref = np.array([0.0, 0.0, 1.0]) if abs(u[2]) < 0.9 else np.array([0.0, 1.0, 0.0])
        v = np.cross(ref, u)
        v = v / max(np.linalg.norm(v), 1e-12)
        n = np.cross(u, v)
        return center, u, v, n
    u = vt[0]
    v = vt[1]
    n = np.cross(u, v)
    n = n / max(np.linalg.norm(n), 1e-12)
    return center, u, v, n


def _eval_orbital_grid(
    mol: Any,
    mo_coeff_col: Any,
    atoms: list[tuple[str, tuple[float, float, float]]],
    grid_n: int = 64,
) -> tuple[Any, Any, Any, list[tuple[str, float, float]], float]:
    import numpy as np
    from pyscf import dft

    center, u, v, n = _compute_plane_basis(atoms)
    coords = np.array([c for _, c in atoms], dtype=float)
    rel = coords - center
    proj_u = rel @ u
    proj_v = rel @ v
    span_u = max(2.8, float(np.max(np.abs(proj_u))) + 2.1)
    span_v = max(2.8, float(np.max(np.abs(proj_v))) + 2.1)
    half_span = min(7.5, max(span_u, span_v))

    xs = np.linspace(-half_span, half_span, grid_n)
    ys = np.linspace(-half_span, half_span, grid_n)
    xx, yy = np.meshgrid(xs, ys)
    base_pts = (
        center[None, :]
        + xx.ravel()[:, None] * u[None, :]
        + yy.ravel()[:, None] * v[None, :]
    )

    # Probe in-plane (0.0 A) vs out-of-plane (+0.55 A) so pi orbitals (e.g. benzene/ethylene) show lobes.
    best_offset = 0.0
    best_grid = None
    best_peak = -1.0
    for offset in (0.0, 0.55):
        pts_bohr = (base_pts + offset * n[None, :]) * ANG_TO_BOHR
        ao_vals = dft.numint.eval_ao(mol, pts_bohr)
        psi = (ao_vals @ mo_coeff_col).reshape(grid_n, grid_n)
        peak = float(np.max(np.abs(psi)))
        if offset == 0.0:
            best_grid = psi
            best_peak = peak
            best_offset = 0.0
        elif peak > max(best_peak * 1.6, 1e-4):
            best_grid = psi
            best_peak = peak
            best_offset = offset

    atom_2d = [(sym, float(pu), float(pv)) for (sym, _), pu, pv in zip(atoms, proj_u, proj_v)]
    return xx, yy, best_grid, atom_2d, best_offset


def _ascii_safe(text: str) -> str:
    return (
        str(text)
        .replace("₂", "2")
        .replace("₃", "3")
        .replace("₄", "4")
        .replace("₆", "6")
        .replace("₀", "0")
        .replace("₁", "1")
        .replace("₅", "5")
        .replace("₇", "7")
        .replace("₈", "8")
        .replace("₉", "9")
        .replace("ū", "u")
        .replace("ṣ", "s")
        .replace("Δ", "Delta ")
        .replace("μ", "mu")
        .replace("·", "-")
        .replace("Å", "A")
        .replace("⟨", "<")
        .replace("⟩", ">")
        .replace("−", "-")
        .encode("ascii", "replace")
        .decode("ascii")
    )


def _render_figures_pdf_bytes(
    result: dict[str, Any],
    mol: Any = None,
    mf: Any = None,
    atoms: Optional[list[tuple[str, tuple[float, float, float]]]] = None,
    is_open: bool = False,
    structure_png_bytes: Optional[bytes] = None,
) -> bytes:
    import textwrap
    import numpy as np
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages

    buf = io.BytesIO()
    rc = {
        "font.family": "DejaVu Sans",
        "axes.edgecolor": "#cbd5e1",
        "axes.linewidth": 0.9,
        "xtick.color": "#475569",
        "ytick.color": "#475569",
        "text.color": "#0f172a",
        "figure.facecolor": "#ffffff",
        "axes.facecolor": "#ffffff",
        "savefig.facecolor": "#ffffff",
    }

    raw_name = str(result.get("name") or result.get("molecule") or "Molecule")
    raw_formula = str(result.get("formula") or "")
    label_raw = raw_name if (not raw_formula or _ascii_safe(raw_formula) in _ascii_safe(raw_name)) else f"{raw_name} ({raw_formula})"
    label = _ascii_safe(label_raw)
    theory = _ascii_safe(f"{result.get('spin_treatment') or result.get('method')} / {result.get('basis')}")
    engine = _ascii_safe(result.get("engine") or "PySCF")
    auditor = _ascii_safe(result.get("iodata_auditor") or "molden-roundtrip")
    status = str(result.get("validation", {}).get("status", "pass")).upper()

    with plt.rc_context(rc):
        with PdfPages(buf) as pdf:
            # --- Page 1: Executive Summary & Geometry / Mulliken Table ---
            fig1 = plt.figure(figsize=(8.27, 11.69))
            try:
                fig1.subplots_adjust(left=0.07, right=0.93, top=0.95, bottom=0.05)
                ax = fig1.add_axes([0, 0, 1, 1])
                ax.axis("off")
                ax.set_xlim(0, 1)
                ax.set_ylim(0, 1)

                # Accent top bar
                ax.add_patch(plt.Rectangle((0, 0.968), 1, 0.032, color="#0f172a", lw=0))
                ax.add_patch(plt.Rectangle((0, 0.964), 0.25, 0.004, color="#4285F4", lw=0))
                ax.add_patch(plt.Rectangle((0.25, 0.964), 0.25, 0.004, color="#EA4335", lw=0))
                ax.add_patch(plt.Rectangle((0.50, 0.964), 0.25, 0.004, color="#FBBC05", lw=0))
                ax.add_patch(plt.Rectangle((0.75, 0.964), 0.25, 0.004, color="#34A853", lw=0))
                ax.text(0.06, 0.980, "Suksma Scientific Report  |  Matplotlib Figures & Audit", color="#ffffff", fontsize=10.5, fontweight="bold", va="center")
                ax.text(0.94, 0.980, f"STATUS: {status}", color="#34d399" if status == "PASS" else ("#fbbf24" if status == "WARN" else "#f87171"), fontsize=9, fontweight="bold", ha="right", va="center")

                ax.text(0.06, 0.922, label, fontsize=20, fontweight="bold", color="#0f172a")
                ax.text(0.06, 0.896, f"Level of Theory: {theory}   |   Point Group: {_ascii_safe(result.get('point_group', ''))}   |   Engine: {engine}   |   Audit: {auditor}", fontsize=8.8, color="#475569")
                ax.plot([0.06, 0.94], [0.880, 0.880], color="#e2e8f0", lw=1.0)

                # Left column: 4x2 KPI Grid | Right column: 3D Molecular Structure Card
                kpis = [
                    ("Total SCF Energy", f"{result['energy_hartree']:.7f} Ha"),
                    ("Nuclear Repulsion", f"{result['nuclear_repulsion_hartree']:.5f} Ha"),
                    ("HOMO / LUMO", f"{result['homo_ev']:.2f} / {result['lumo_ev']:.2f} eV"),
                    ("HOMO-LUMO Gap", f"{result['gap_ev']:.3f} eV"),
                    ("Dipole Moment", f"{result['dipole_debye']:.4f} D"),
                    ("Charge / Mult", f"{result['charge']:+d} / {result['multiplicity']}"),
                    ("Basis / Active e-", f"{result['n_basis']} AOs / {result['n_electrons']} e-"),
                    ("SCF Cycles / Time", f"{result['iterations']} cyc / {result['time_seconds']:.3f} s"),
                ]
                card_w, card_h = 0.215, 0.056
                for idx, (k_lbl, k_val) in enumerate(kpis):
                    row, col = divmod(idx, 2)
                    cx = 0.06 + col * 0.228
                    cy = 0.806 - row * 0.064
                    ax.add_patch(plt.Rectangle((cx, cy), card_w, card_h, facecolor="#f8fafc", edgecolor="#e2e8f0", lw=0.8))
                    ax.text(cx + 0.011, cy + 0.039, k_lbl, fontsize=6.7, color="#64748b", fontweight="bold")
                    ax.text(cx + 0.011, cy + 0.014, k_val, fontsize=7.8, color="#0f172a", fontweight="bold", family="DejaVu Sans Mono")

                # Molecular Structure Card (WebGL PNG snapshot or Matplotlib 3D ball-and-stick fallback)
                ax.add_patch(plt.Rectangle((0.525, 0.614), 0.415, 0.248, facecolor="#ffffff", edgecolor="#cbd5e1", lw=0.9))
                ax.text(0.538, 0.844, "Molecular Structure", fontsize=7.4, fontweight="bold", color="#0f172a")
                struct_ax = fig1.add_axes([0.533, 0.632, 0.399, 0.204])
                if structure_png_bytes is not None:
                    import matplotlib.image as mpimg

                    img = mpimg.imread(io.BytesIO(structure_png_bytes), format="png")
                    struct_ax.imshow(img, aspect="equal")
                    struct_ax.axis("off")
                    ax.text(0.928, 0.844, "WebGL 3D", fontsize=6.3, color="#059669", fontweight="bold", ha="right", family="DejaVu Sans Mono")
                else:
                    _draw_fallback_structure_2d(struct_ax, result)
                    ax.text(0.928, 0.844, "3D Projection", fontsize=6.3, color="#64748b", ha="right", family="DejaVu Sans Mono")
                ax.text(0.7325, 0.620, f"{len(result.get('atoms', []))} atoms  |  mu = {result['dipole_debye']:.3f} D", fontsize=6.3, color="#64748b", ha="center", family="DejaVu Sans Mono")

                y_cur = 0.588
                if result.get("s2_expectation") is not None:
                    ax.text(
                        0.06, y_cur,
                        f"Open-Shell Spin Diagnostics: <S^2> = {result['s2_expectation']:.4f}  (pure S(S+1) = {result.get('s2_exact', 0):.4f})",
                        fontsize=8.3, color="#0369a1", family="DejaVu Sans Mono",
                    )
                    y_cur -= 0.024

                # Validation notes block
                notes = result.get("validation", {}).get("notes", [])
                ax.text(0.06, y_cur, "Validation & Audit Notes", fontsize=10.5, fontweight="bold", color="#0f172a")
                y_cur -= 0.020
                for note in notes[:6]:
                    for wrapped in textwrap.wrap(_ascii_safe(f"- {note}"), width=102)[:2]:
                        ax.text(0.065, y_cur, wrapped, fontsize=7.6, color="#334155")
                        y_cur -= 0.016

                y_cur -= 0.014
                ax.text(0.06, y_cur, "Cartesian Geometry & Mulliken Partial Charges (Angstrom / e)", fontsize=10.5, fontweight="bold", color="#0f172a")
                y_cur -= 0.016

                atom_list = result.get("atoms", [])
                charge_list = result.get("mulliken_charges", [])
                table_rows = []
                for i, atom in enumerate(atom_list):
                    q = charge_list[i]["charge"] if i < len(charge_list) else 0.0
                    table_rows.append([
                        str(i + 1),
                        atom["element"],
                        str(atom["atomicNumber"]),
                        f"{atom['coordsAng'][0]:.4f}",
                        f"{atom['coordsAng'][1]:.4f}",
                        f"{atom['coordsAng'][2]:.4f}",
                        f"{q:+.4f}",
                    ])

                if table_rows:
                    row_h = min(0.024, max(0.0135, (y_cur - 0.075) / max(len(table_rows) + 1, 2)))
                    table_h = row_h * (len(table_rows) + 1)
                    tbl = ax.table(
                        cellText=table_rows,
                        colLabels=["#", "Sym", "Z", "X (A)", "Y (A)", "Z (A)", "Mulliken q (e)"],
                        colWidths=[0.07, 0.09, 0.07, 0.19, 0.19, 0.19, 0.20],
                        cellLoc="center",
                        bbox=[0.06, max(0.065, y_cur - table_h), 0.88, table_h],
                    )
                    tbl.auto_set_font_size(False)
                    tbl.set_fontsize(7.6 if len(table_rows) <= 15 else 6.4)
                    for (r_i, _c_i), cell in tbl.get_celld().items():
                        cell.set_edgecolor("#e2e8f0")
                        cell.set_linewidth(0.5)
                        if r_i == 0:
                            cell.set_facecolor("#0f172a")
                            cell.set_text_props(color="#ffffff", fontweight="bold")
                        else:
                            cell.set_facecolor("#f8fafc" if r_i % 2 == 0 else "#ffffff")

                ax.text(0.06, 0.028, f"Generated by Suksma ({engine}, {auditor})  |  Basis model: {_ascii_safe(result.get('basis_model', ''))}", fontsize=7.2, color="#64748b")
                ax.text(0.94, 0.028, "Page 1", fontsize=7.2, color="#64748b", ha="right")
                pdf.savefig(fig1)
            finally:
                plt.close(fig1)

            # --- Page 2: 2x2 Matplotlib Scientific Figures Grid ---
            fig2, axes = plt.subplots(2, 2, figsize=(11.69, 8.27))
            try:
                fig2.suptitle(f"{label}  -  {theory} Electronic Structure Analysis", fontsize=14, fontweight="bold", y=0.965, color="#0f172a")
                fig2.subplots_adjust(left=0.07, right=0.93, top=0.89, bottom=0.10, wspace=0.28, hspace=0.36)

                # Panel A: Frontier MO Energy Ladder
                ax_mo = axes[0, 0]
                energies_a = list(result.get("mo_energies_ev", []))
                occs_a = list(result.get("mo_occupations", []))
                n_alpha = int(result.get("n_alpha", 0))
                energies_b = list(result.get("mo_energies_beta_ev") or [])
                occs_b = list(result.get("mo_occupations_beta") or [])
                n_beta = int(result.get("n_beta", 0))

                def draw_mo_col(ax_obj: Any, e_list: list[float], o_list: list[float], n_occ: int, x0: float, x1: float, tag: str) -> None:
                    s_i = max(0, n_occ - 3)
                    e_i = min(len(e_list), max(n_occ + 3, 2))
                    if n_occ > 0 and n_occ < len(e_list):
                        ax_obj.fill_between([x0, x1], e_list[n_occ - 1], e_list[n_occ], color="#0071e3", alpha=0.09)
                    prev_ly = None
                    for idx in range(s_i, e_i):
                        ev = e_list[idx]
                        occ = o_list[idx] if idx < len(o_list) else 0.0
                        is_h = n_occ > 0 and idx == n_occ - 1
                        is_l = idx == n_occ
                        col = "#0071e3" if is_h else ("#d97706" if is_l else ("#1e293b" if occ > 0 else "#94a3b8"))
                        ls = "-" if occ > 0 else "--"
                        lw = 2.6 if (is_h or is_l) else 1.5
                        ax_obj.plot([x0, x1], [ev, ev], color=col, ls=ls, lw=lw)
                        lbl_name = "HOMO" if is_h else ("LUMO" if is_l else (f"MO {idx+1}"))
                        if tag:
                            lbl_name = f"{tag} {lbl_name}"
                        ly = ev
                        if prev_ly is not None and abs(ly - prev_ly) < 1.8:
                            ly = prev_ly + 1.8
                        prev_ly = ly
                        ax_obj.text(x1 + 0.05, ly, f"{lbl_name} ({ev:.2f})", fontsize=6.4, color=col, va="center", family="DejaVu Sans Mono")

                if energies_b:
                    draw_mo_col(ax_mo, energies_a, occs_a, n_alpha, 0.1, 0.85, "a")
                    draw_mo_col(ax_mo, energies_b, occs_b, n_beta, 1.45, 2.2, "b")
                    ax_mo.set_xlim(0, 3.05)
                else:
                    draw_mo_col(ax_mo, energies_a, occs_a, n_alpha, 0.1, 1.0, "")
                    ax_mo.set_xlim(0, 1.85)
                ax_mo.set_xticks([])
                ax_mo.set_ylabel("Energy (eV)", fontsize=9)
                ax_mo.set_title(f"Frontier Orbitals  (Gap = {result['gap_ev']:.3f} eV)", fontsize=10, fontweight="bold")
                ax_mo.grid(axis="y", linestyle=":", alpha=0.55)

                # Panel B: Dual-axis SCF Convergence
                ax_scf = axes[0, 1]
                hist = result.get("scf_history", [])
                iters = [h["iteration"] for h in hist]
                abs_de = [max(abs(h["delta_e"]), 1e-12) for h in hist]
                e_vals = [h["energy_hartree"] for h in hist]
                if iters:
                    ax_scf.semilogy(iters, abs_de, "-o", color="#0071e3", lw=2.0, markersize=4.5, label="|Delta E| (Ha)")
                    ax_scf.axhline(1e-7, color="#059669", ls="--", lw=1.1, label="1e-7 Ha target")
                    ax_scf2 = ax_scf.twinx()
                    ax_scf2.plot(iters, e_vals, "--s", color="#d97706", lw=1.4, markersize=3.5, alpha=0.85, label="E_tot (Ha)")
                    ax_scf2.set_ylabel("Total Energy (Ha)", fontsize=8.5, color="#b45309")
                    ax_scf2.tick_params(axis="y", labelcolor="#b45309", labelsize=7.5)
                    ax_scf2.spines["top"].set_visible(False)
                    ax_scf2.yaxis.get_major_formatter().set_useOffset(False)
                    lines1, labels1 = ax_scf.get_legend_handles_labels()
                    lines2, labels2 = ax_scf2.get_legend_handles_labels()
                    ax_scf.legend(lines1 + lines2, labels1 + labels2, fontsize=6.8, loc="upper right", frameon=True)
                ax_scf.set_xlabel("SCF Iteration", fontsize=9)
                ax_scf.set_ylabel("|Delta E| (Ha, log scale)", fontsize=8.5, color="#0071e3")
                ax_scf.tick_params(axis="y", labelcolor="#0071e3", labelsize=7.5)
                ax_scf.set_title(f"SCF Convergence ({result['iterations']} cycles, {result['time_seconds']:.3f} s)", fontsize=10, fontweight="bold")
                ax_scf.grid(True, which="major", linestyle=":", alpha=0.55)

                # Panel C: Gaussian-Broadened DOS
                ax_dos = axes[1, 0]
                if energies_a:
                    sigma = 0.8
                    homo_ev = float(result["homo_ev"])
                    lumo_ev = float(result["lumo_ev"])
                    min_e = max(min(energies_a) - 3.5 * sigma, min(homo_ev - 26.0, lumo_ev - 30.0))
                    max_e = min(max(energies_a) + 3.5 * sigma, max(lumo_ev + 20.0, homo_ev + 24.0))
                    grid_e = np.linspace(min_e, max_e, 240)
                    inv_norm = 1.0 / (sigma * math.sqrt(2.0 * math.pi))
                    occ_dos = np.zeros_like(grid_e)
                    virt_dos = np.zeros_like(grid_e)
                    vw = 1.0 if energies_b else 2.0
                    for ev, occ in zip(energies_a, occs_a):
                        g = inv_norm * np.exp(-0.5 * ((grid_e - ev) / sigma) ** 2)
                        if occ > 0:
                            occ_dos += occ * g
                        else:
                            virt_dos += vw * g
                    if lumo_ev > homo_ev:
                        ax_dos.axvspan(homo_ev, lumo_ev, color="#059669", alpha=0.09, label="HOMO-LUMO gap")
                    ax_dos.fill_between(grid_e, 0, occ_dos, color="#0071e3", alpha=0.28)
                    ax_dos.plot(grid_e, occ_dos, color="#0071e3", lw=1.8, label="Occupied DOS")
                    ax_dos.fill_between(grid_e, 0, virt_dos, color="#d97706", alpha=0.20)
                    ax_dos.plot(grid_e, virt_dos, color="#d97706", ls="--", lw=1.6, label="Virtual DOS")
                    # Discrete MO stick ticks along bottom
                    for ev, occ in zip(energies_a, occs_a):
                        if min_e <= ev <= max_e:
                            ax_dos.plot([ev, ev], [0, 0.08 * max(float(np.max(occ_dos + virt_dos)), 0.1)], color="#0071e3" if occ > 0 else "#d97706", lw=1.0, alpha=0.7)
                    ax_dos.legend(fontsize=6.8, loc="upper left", frameon=True)
                ax_dos.set_xlabel("Orbital Energy (eV)  [sigma = 0.8 eV]", fontsize=9)
                ax_dos.set_ylabel("DOS (states / eV)", fontsize=9)
                ax_dos.set_title("Electronic Density of States (Frontier Window)", fontsize=10, fontweight="bold")
                ax_dos.grid(True, linestyle=":", alpha=0.55)

                # Panel D: Mulliken Partial Charges
                ax_q = axes[1, 1]
                charges = result.get("mulliken_charges", [])
                if charges:
                    x_idx = np.arange(len(charges))
                    vals = [c["charge"] for c in charges]
                    lbls = [f"{c['element']}{c['atomIndex']+1}" for c in charges]
                    colors = ["#0071e3" if v >= 0 else "#dc2626" for v in vals]
                    bars = ax_q.bar(x_idx, vals, color=colors, width=0.62, edgecolor="none", alpha=0.92)
                    ax_q.axhline(0, color="#334155", lw=1.0)
                    ymax = max(0.18, max(abs(v) for v in vals)) * 1.28
                    ax_q.set_ylim(-ymax, ymax)
                    ax_q.set_xticks(x_idx)
                    ax_q.set_xticklabels(lbls, fontsize=7.5 if len(lbls) <= 12 else 6.0, rotation=0 if len(lbls) <= 10 else 40)
                    for bar, v in zip(bars, vals):
                        ax_q.text(
                            bar.get_x() + bar.get_width() / 2.0,
                            v + (0.025 * ymax if v >= 0 else -0.025 * ymax),
                            f"{v:+.2f}",
                            ha="center",
                            va="bottom" if v >= 0 else "top",
                            fontsize=6.5 if len(lbls) <= 10 else 5.4,
                            color="#0f172a",
                            family="DejaVu Sans Mono",
                        )
                ax_q.set_ylabel("Charge (e)", fontsize=9)
                ax_q.set_title(f"Mulliken Partial Charges  (Dipole mu = {result['dipole_debye']:.3f} D)", fontsize=10, fontweight="bold")
                ax_q.grid(axis="y", linestyle=":", alpha=0.55)

                fig2.text(0.93, 0.028, "Page 2  |  Generated with Matplotlib", fontsize=7.5, color="#64748b", ha="right")
                pdf.savefig(fig2)
            finally:
                plt.close(fig2)

            # --- Page 3: Real 2D HOMO & LUMO Orbital Contour Slices (PySCF only) ---
            if mol is not None and mf is not None and atoms:
                coeff_mat = mf.mo_coeff[0] if is_open else mf.mo_coeff
                n_alpha = int(result.get("n_alpha", 0))
                nmo = int(coeff_mat.shape[1])
                panels: list[tuple[str, int, float]] = []
                if 0 < n_alpha <= nmo:
                    panels.append(("HOMO", n_alpha - 1, float(result["homo_ev"])))
                if 0 <= n_alpha < nmo:
                    panels.append(("LUMO", n_alpha, float(result["lumo_ev"])))

                if panels:
                    fig3, c_axes = plt.subplots(1, len(panels), figsize=(11.69, 5.8))
                    try:
                        if len(panels) == 1:
                            c_axes = [c_axes]
                        fig3.suptitle(f"{label}  -  2D Frontier Orbital Contour Slices ({theory})", fontsize=13.5, fontweight="bold", y=0.95)
                        fig3.subplots_adjust(left=0.07, right=0.94, top=0.83, bottom=0.14, wspace=0.28)
                        for ax_c, (orb_name, orb_idx, orb_ev) in zip(c_axes, panels):
                            xx, yy, psi, atom_2d, offset_a = _eval_orbital_grid(mol, coeff_mat[:, orb_idx], atoms, grid_n=64)
                            vmax = max(float(np.max(np.abs(psi))), 1e-4)
                            levels = np.linspace(-vmax, vmax, 21)
                            cf = ax_c.contourf(xx, yy, psi, levels=levels, cmap="RdBu_r", vmin=-vmax, vmax=vmax)
                            ax_c.contour(xx, yy, psi, levels=np.linspace(-vmax, vmax, 11), colors="#0f172a", linewidths=0.35, alpha=0.45)
                            for sym, px, py in atom_2d:
                                ax_c.scatter([px], [py], s=42, color="#ffffff", edgecolor="#0f172a", linewidth=0.9, zorder=5)
                                ax_c.text(px, py + 0.14, sym, fontsize=7.0, ha="center", va="bottom", fontweight="bold", color="#0f172a", zorder=6)
                            cbar = fig3.colorbar(cf, ax=ax_c, shrink=0.88, pad=0.03)
                            cbar.set_label("psi (a.u.)", fontsize=7.8)
                            cbar.ax.tick_params(labelsize=7)
                            plane_note = "in-plane (0.00 A)" if offset_a == 0.0 else f"offset +{offset_a:.2f} A"
                            ax_c.set_aspect("equal", adjustable="box")
                            ax_c.set_xlabel("Plane u (A)", fontsize=8.8)
                            ax_c.set_ylabel("Plane v (A)", fontsize=8.8)
                            ax_c.set_title(f"{orb_name}  ({orb_ev:.3f} eV)  |  {plane_note}", fontsize=10, fontweight="bold")
                        fig3.text(0.94, 0.035, "Page 3  |  Evaluated via PySCF dft.numint.eval_ao (64x64 grid)", fontsize=7.5, color="#64748b", ha="right")
                        pdf.savefig(fig3)
                    finally:
                        plt.close(fig3)

    return buf.getvalue()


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
    is_open: bool = False,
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
        max_diff_ordered = max(abs(a - b) for a, b in zip(parsed_enes, expected_energies_ha))
        if not is_open:
            max_diff = max_diff_ordered
            if max_diff > 1e-4:
                return (
                    False,
                    f"qc-iodata {iodata_ver}",
                    f"qc-iodata {iodata_ver} ordered MO energy mismatch (max delta {max_diff:.2e} Ha > 1e-4 Ha).",
                )
            order_note = "ordered"
        else:
            half = len(expected_energies_ha) // 2
            alpha_diff = max(
                abs(a - b) for a, b in zip(parsed_enes[:half], expected_energies_ha[:half])
            )
            beta_diff = max(
                abs(a - b) for a, b in zip(parsed_enes[half:], expected_energies_ha[half:])
            )
            if alpha_diff <= 1e-4 and beta_diff <= 1e-4:
                max_diff = max(alpha_diff, beta_diff)
                order_note = "spin-ordered"
            else:
                sorted_alpha = max(
                    abs(a - b)
                    for a, b in zip(sorted(parsed_enes[:half]), sorted(expected_energies_ha[:half]))
                )
                sorted_beta = max(
                    abs(a - b)
                    for a, b in zip(sorted(parsed_enes[half:]), sorted(expected_energies_ha[half:]))
                )
                if sorted_alpha > 1e-4 or sorted_beta > 1e-4:
                    max_diff = max(sorted_alpha, sorted_beta)
                    return (
                        False,
                        f"qc-iodata {iodata_ver}",
                        f"qc-iodata {iodata_ver} spin-block MO energy mismatch (max delta {max_diff:.2e} Ha > 1e-4 Ha).",
                    )
                max_diff = max(sorted_alpha, sorted_beta)
                order_note = "spin-block-matched"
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
            f"Wavefunction round-trip verified with qc-iodata {iodata_ver} (atoms={parsed_atoms}, MOs={len(parsed_enes)}, {order_note}, max |dE|={max_diff:.2e} Ha).",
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
    return _execute_pyscf_job(payload, return_pdf=False)[0]


def generate_figures_pdf_sync(payload: FiguresPdfPayload) -> tuple[bytes, str]:
    if _get_matplotlib_version() is None:
        raise HTTPException(
            status_code=503,
            detail="Matplotlib is not installed on this PySCF service.",
        )
    structure_png = _decode_structure_png(payload.structure_png_b64)
    result, pdf_bytes = _execute_pyscf_job(payload, return_pdf=True, structure_png_bytes=structure_png)
    assert pdf_bytes is not None
    filename = f"{_sanitize_pdf_filename(result['molecule'])}_{result['method'].lower()}_{_sanitize_pdf_filename(result['basis'])}_figures.pdf"
    return pdf_bytes, filename


def _execute_pyscf_job(
    payload: CalculatePayload,
    return_pdf: bool = False,
    structure_png_bytes: Optional[bytes] = None,
) -> tuple[dict[str, Any], Optional[bytes]]:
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
    png_hash = hashlib.sha256(structure_png_bytes).hexdigest()[:16] if structure_png_bytes else "fallback"
    pdf_cache_key = f"{cache_key}|png={png_hash}"
    with _cache_lock:
        cached = _result_cache.get(cache_key)
        cached_pdf = _pdf_cache.get(pdf_cache_key) if return_pdf else None
        if cached is not None and (not return_pdf or cached_pdf is not None):
            _result_cache.move_to_end(cache_key)
            if return_pdf and cached_pdf is not None:
                _pdf_cache.move_to_end(pdf_cache_key)
            return cached, cached_pdf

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
            molden_full, int(mol.natm), n_elec, expected_mos, expected_energies_ha, is_open=is_open
        )
        molden_full_bytes_raw = molden_full.encode("utf-8")
        molden_sha256 = hashlib.sha256(molden_full_bytes_raw).hexdigest()
        molden_full_bytes = len(molden_full_bytes_raw)
        molden_preview = molden_full[:4000]
        molden_truncated = molden_full_bytes > len(molden_preview.encode("utf-8"))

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

    SPIN_CONTAM_WARN = 0.25
    DIPOLE_WARN_D = 0.5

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
    else:
        status = "pass"
        if checks.get("symmetry_zero_dipole") is False:
            status = "warn"

        if s2_expectation is not None and s2_exact is not None:
            spin_contam = abs(s2_expectation - s2_exact)
            notes.append(
                f"Open-shell multiplicity {int(mol.spin) + 1}: "
                f"<S^2> = {s2_expectation:.4f} (pure S(S+1) = {s2_exact:.4f})"
            )
            if spin_contam > SPIN_CONTAM_WARN:
                checks["spin_contamination"] = False
                status = "warn"
                notes.append(
                    f"Elevated spin contamination (d<S^2> = {spin_contam:.3f} > {SPIN_CONTAM_WARN}) in unrestricted reference."
                )
            else:
                checks["spin_contamination"] = True

        if (not meta["is_symmetric_nonpolar"]) and meta["experimental_dipole_d"] is not None:
            exp_d = float(meta["experimental_dipole_d"])
            if abs(dip_mag - exp_d) > DIPOLE_WARN_D:
                status = "warn"
                notes.append(
                    f"Computed dipole deviates by {abs(dip_mag - exp_d):.3f} D (> {DIPOLE_WARN_D} D) from gas-phase reference."
                )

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
        "molden_sha256": molden_sha256,
        "molden_full_bytes": molden_full_bytes,
        "molden_truncated": molden_truncated,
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

    pdf_bytes: Optional[bytes] = None
    if return_pdf:
        with _compute_sem:
            pdf_bytes = _render_figures_pdf_bytes(
                result,
                mol=mol,
                mf=mf,
                atoms=atoms,
                is_open=is_open,
                structure_png_bytes=structure_png_bytes,
            )

    with _cache_lock:
        _result_cache[cache_key] = result
        _result_cache.move_to_end(cache_key)
        while len(_result_cache) > MAX_CACHE_ENTRIES:
            _result_cache.popitem(last=False)
        if pdf_bytes is not None:
            _pdf_cache[pdf_cache_key] = pdf_bytes
            _pdf_cache.move_to_end(pdf_cache_key)
            while len(_pdf_cache) > MAX_PDF_CACHE_ENTRIES:
                _pdf_cache.popitem(last=False)

    return result, pdf_bytes


@app.get("/health")
def health() -> dict[str, Any]:
    import pyscf

    _, iodata_ver = _get_iodata_module()
    return {
        "status": "ok",
        "engine": "pyscf",
        "version": str(pyscf.__version__),
        "iodata_version": iodata_ver,
        "matplotlib_version": _get_matplotlib_version(),
        "methods": list(ALLOWED_METHODS),
        "bases": list(ALLOWED_BASES),
        "ecp_bases": sorted(ECP_BASES),
        "max_atoms": MAX_ATOMS,
        "auth_enforced": bool(SERVICE_TOKEN),
    }


@app.post("/calculate", dependencies=[Depends(verify_token)])
async def calculate(payload: CalculatePayload) -> dict[str, Any]:
    try:
        return await asyncio.to_thread(run_pyscf_sync, payload)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Internal PySCF solver error.") from exc


@app.post("/figures/pdf", dependencies=[Depends(verify_token)])
async def figures_pdf(payload: FiguresPdfPayload) -> Response:
    try:
        pdf_bytes, filename = await asyncio.to_thread(generate_figures_pdf_sync, payload)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "X-Suksma-Pdf-Engine": "matplotlib",
            },
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to render scientific figures PDF.") from exc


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
    if SERVICE_TOKEN and not ALLOW_PUBLIC_GRADIO_CALC:
        return {
            "status": "auth_required",
            "http_status": 401,
            "detail": "Direct Gradio compute is disabled when PYSCF_SERVICE_TOKEN is set. Use authenticated POST /calculate.",
        }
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
