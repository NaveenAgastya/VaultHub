/**
 * Shamir's Secret Sharing (SSS) over Galois Field GF(256).
 *
 * Implements an information-theoretically secure (k, n) threshold scheme:
 * - A secret (e.g. file decryption key/password) is split into n shares.
 * - Any k shares can reconstruct the original secret.
 * - Any subset of fewer than k shares reveals zero information about the secret.
 */

// Initialize GF(256) tables with generator 3 and irreducible polynomial 0x11b
const EXP_TABLE = new Uint8Array(512);
const LOG_TABLE = new Uint8Array(256);

(function initGF() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP_TABLE[i] = x;
    LOG_TABLE[x] = i;
    let x2 = x << 1;
    if (x2 & 0x100) x2 ^= 0x11b; // x^8 + x^4 + x^3 + x + 1
    x ^= x2;
  }
  for (let i = 255; i < 512; i++) {
    EXP_TABLE[i] = EXP_TABLE[i - 255];
  }
  LOG_TABLE[0] = 0;
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP_TABLE[LOG_TABLE[a] + LOG_TABLE[b]];
}

function gfDiv(a: number, b: number): number {
  if (b === 0) throw new Error("Division by zero in GF(256)");
  if (a === 0) return 0;
  return EXP_TABLE[(LOG_TABLE[a] - LOG_TABLE[b] + 255) % 255];
}

export interface ShamirShare {
  x: number;
  y: string; // hex-encoded share bytes
}

/**
 * Split a UTF-8 secret into n shares with threshold k.
 */
export function splitSecret(secret: string, totalSharesN: number, thresholdK: number): ShamirShare[] {
  if (thresholdK < 2) {
    throw new Error("Threshold k must be at least 2.");
  }
  if (thresholdK > totalSharesN) {
    throw new Error("Threshold k cannot be greater than total shares n.");
  }
  if (totalSharesN > 255) {
    throw new Error("Total shares n cannot exceed 255 in GF(256).");
  }

  const secretBytes = Buffer.from(secret, "utf-8");
  if (secretBytes.length === 0) {
    throw new Error("Secret cannot be empty.");
  }

  const shares: { x: number; y: Uint8Array }[] = [];
  for (let i = 1; i <= totalSharesN; i++) {
    shares.push({ x: i, y: new Uint8Array(secretBytes.length) });
  }

  // Random bytes generator
  for (let b = 0; b < secretBytes.length; b++) {
    const s = secretBytes[b];
    const coefficients = [s];
    for (let c = 1; c < thresholdK; c++) {
      coefficients.push(Math.floor(Math.random() * 256));
    }

    // Evaluate polynomial f(x) for x = 1 .. n
    for (let i = 1; i <= totalSharesN; i++) {
      let val = 0;
      let xPow = 1;
      for (let c = 0; c < thresholdK; c++) {
        val ^= gfMul(coefficients[c], xPow);
        xPow = gfMul(xPow, i);
      }
      shares[i - 1].y[b] = val;
    }
  }

  return shares.map((s) => ({
    x: s.x,
    y: Buffer.from(s.y).toString("hex"),
  }));
}

/**
 * Combine k or more shares to reconstruct the original secret.
 */
export function combineShares(shares: ShamirShare[], thresholdK?: number): string {
  if (!shares || shares.length === 0) {
    throw new Error("No shares provided for reconstruction.");
  }

  // Deduplicate shares by x
  const uniqueMap = new Map<number, ShamirShare>();
  for (const s of shares) {
    if (s.x >= 1 && s.x <= 255 && s.y && s.y.length > 0) {
      if (!uniqueMap.has(s.x)) {
        uniqueMap.set(s.x, s);
      }
    }
  }
  const uniqueShares = Array.from(uniqueMap.values());

  if (thresholdK && uniqueShares.length < thresholdK) {
    throw new Error(`Insufficient shares: provided ${uniqueShares.length}, but threshold requires ${thresholdK}.`);
  }

  const k = uniqueShares.length;
  if (k < 2) {
    throw new Error("At least 2 distinct shares are required to reconstruct.");
  }

  const parsedShares = uniqueShares.map((s) => ({
    x: s.x,
    y: Buffer.from(s.y, "hex"),
  }));

  const shareLength = parsedShares[0].y.length;
  for (let i = 1; i < k; i++) {
    if (parsedShares[i].y.length !== shareLength) {
      throw new Error("Share lengths do not match. Ensure all shares belong to the same file.");
    }
  }

  const result = new Uint8Array(shareLength);

  // Lagrange interpolation at x = 0
  for (let b = 0; b < shareLength; b++) {
    let secretByte = 0;
    for (let j = 0; j < k; j++) {
      let num = 1;
      let den = 1;
      for (let m = 0; m < k; m++) {
        if (m === j) continue;
        num = gfMul(num, parsedShares[m].x);
        den = gfMul(den, parsedShares[j].x ^ parsedShares[m].x);
      }
      const lagrange = gfDiv(num, den);
      secretByte ^= gfMul(parsedShares[j].y[b], lagrange);
    }
    result[b] = secretByte;
  }

  return Buffer.from(result).toString("utf-8");
}

export function formatShareString(fileToken: string, share: ShamirShare): string {
  return `VH-SSS:${fileToken.slice(0, 8)}:${share.x}:${share.y}`;
}

export function parseShareString(shareStr: string): { tokenPrefix?: string; x: number; y: string } | null {
  const parts = shareStr.trim().split(":");
  if (parts.length === 4 && parts[0] === "VH-SSS") {
    const x = parseInt(parts[2], 10);
    if (isNaN(x) || x < 1 || x > 255) return null;
    return { tokenPrefix: parts[1], x, y: parts[3] };
  }
  if (parts.length === 2) {
    const x = parseInt(parts[0], 10);
    if (!isNaN(x) && x >= 1 && x <= 255 && parts[1].length > 0) {
      return { x, y: parts[1] };
    }
  }
  return null;
}
