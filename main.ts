// The World in One Day — entry program for make.fun news-image-20261203.
//
// The entry is a single poster: the world news of Thursday 3 December 2026
// summed up in one 1024x1024 image. The poster bytes do not live in this
// repository as a binary. They are stored as base64 text chunks
// (poster-01.b64, poster-02.b64, ...) so that every file in the repository
// is plain text that any tool can diff, grep and review, and so the whole
// entry can travel through text-only channels unchanged.
//
// Running this program reassembles the chunks, proves the result is the
// intended poster by checking its SHA-256 against poster.sha256, and only
// then writes it to the output directory as entry.png. A corrupted or
// truncated chunk therefore fails loudly instead of silently producing
// the wrong front page.
//
// The program is deterministic and offline: no clock, no randomness, no
// network, no input. The same repository always produces byte-identical
// output. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in
// for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const outputFile = join(outputDir, "entry.png");

// The eight bytes every PNG file starts with; used as a cheap sanity
// check that the decoded bytes really are the poster and not, say, a
// chunk file decoded twice.
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The digest the reassembled poster must match, read from poster.sha256. */
function readExpectedDigest(dir: string): string {
  const raw = readFileSync(join(dir, "poster.sha256"), "utf8").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(raw)) {
    throw new Error(`poster.sha256 does not hold a SHA-256 digest: ${JSON.stringify(raw)}`);
  }
  return raw;
}

/**
 * The base64 chunks in filename order. They are numbered from 01 with zero
 * padding and no gaps, so the scan stops at the first missing number.
 * Whitespace inside a chunk is ignored, which lets the files end with a
 * trailing newline like any well-behaved text file.
 */
function readChunks(dir: string): string[] {
  const chunks: string[] = [];
  for (let i = 1; i <= 999; i++) {
    const path = join(dir, `poster-${String(i).padStart(2, "0")}.b64`);
    if (!existsSync(path)) break;
    chunks.push(readFileSync(path, "utf8").replace(/\s+/g, ""));
  }
  if (chunks.length === 0) {
    throw new Error("no poster-*.b64 chunks found beside main.ts");
  }
  return chunks;
}

/** Width and height from the PNG IHDR header, for the summary line. */
function pngDimensions(png: Buffer): { width: number; height: number } {
  const isPng =
    png.length >= 24 && PNG_SIGNATURE.every((byte, i) => png[i] === byte);
  if (!isPng) {
    throw new Error("reassembled bytes do not start with a PNG signature");
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

function main(): void {
  const expected = readExpectedDigest(repoDir);
  const png = Buffer.from(readChunks(repoDir).join(""), "base64");

  const actual = createHash("sha256").update(png).digest("hex");
  if (actual !== expected) {
    throw new Error(
      `poster checksum mismatch: expected ${expected}, reassembled ${actual}`,
    );
  }

  const { width, height } = pngDimensions(png);
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outputFile, png);
  console.log(
    `wrote ${outputFile}: ${png.length} bytes, ${width}x${height}, sha256 ${actual}`,
  );
}

main();
