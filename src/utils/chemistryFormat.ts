const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  v: 'ᵥ',
  h: 'ₕ',
  d: 'd',
  s: 'ₛ',
};

/**
 * Formats ASCII/mixed Schoenflies point groups (e.g. "T_d", "D_inf_h", "C_2v")
 * into crisp typographic notation ("Tᵈ"? no, "Td", "D∞ₕ", "C₂ᵥ") for display only.
 */
export function formatPointGroup(raw?: string | null): string {
  if (!raw) return 'C₁';
  const cleaned = raw.trim();
  if (cleaned === 'D_inf_h' || cleaned === 'D∞h') return 'D∞ₕ';
  if (cleaned === 'C_inf_v' || cleaned === 'C∞v') return 'C∞ᵥ';
  return cleaned
    .replace(/_inf_/gi, '∞')
    .replace(/_([0-9]+)(v|h|d)?/gi, (_m, digits: string, suffix?: string) => {
      const subDigits = digits
        .split('')
        .map((ch) => SUBSCRIPT_MAP[ch] ?? ch)
        .join('');
      const subSuffix = suffix ? (suffix.toLowerCase() === 'd' ? 'd' : SUBSCRIPT_MAP[suffix.toLowerCase()] ?? suffix) : '';
      return `${subDigits}${subSuffix}`;
    })
    .replace(/_(d|v|h|s)$/i, (_m, suffix: string) =>
      suffix.toLowerCase() === 'd' ? 'd' : (SUBSCRIPT_MAP[suffix.toLowerCase()] ?? suffix)
    )
    .replace(/([0-9])v\b/g, '$1ᵥ')
    .replace(/([0-9])h\b/g, '$1ₕ')
    .replace(/([₂₃₄₅₆₇₈])v\b/g, '$1ᵥ')
    .replace(/([₂₃₄₅₆₇₈])h\b/g, '$1ₕ');
}
