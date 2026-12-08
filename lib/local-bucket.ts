import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type BucketPutOptions = {
  httpMetadata?: { contentType?: string };
  customMetadata?: Record<string, string>;
  onlyIf?: { etagMatches: string };
};

export type BucketObjectMeta = {
  key: string;
  size: number;
  etag: string;
  httpMetadata: { contentType?: string };
  customMetadata: Record<string, string>;
};

export type BucketObject = BucketObjectMeta & {
  body: ReadableStream<Uint8Array>;
  bytes: Uint8Array;
  text: () => Promise<string>;
  json: <T = unknown>() => Promise<T>;
  arrayBuffer: () => Promise<ArrayBuffer>;
};

export type BucketListResult = {
  objects: BucketObjectMeta[];
  truncated: boolean;
  cursor?: string;
};

export interface BucketLike {
  get(key: string): Promise<BucketObject | null>;
  head(key: string): Promise<BucketObjectMeta | null>;
  put(key: string, value: string | ArrayBuffer | Uint8Array | Buffer, options?: BucketPutOptions): Promise<BucketObjectMeta | null>;
  delete?(key: string): Promise<void>;
  list(options?: { prefix?: string; limit?: number; cursor?: string; include?: string[] }): Promise<BucketListResult>;
}

/**
 * File-backed R2-compatible storage ported directly from Suit Studio (`scripts/local-bucket.mjs`).
 * Persists uploaded garment photographs, fabric swatches, and JSON records with ETag revision safety.
 */
export class LocalBucket implements BucketLike {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  private file(key: string): string {
    return path.join(this.dir, createHash("sha256").update(key).digest("hex"));
  }

  async get(key: string): Promise<BucketObject | null> {
    try {
      const target = this.file(key);
      const meta = JSON.parse(await readFile(`${target}.json`, "utf8")) as BucketObjectMeta;
      const buf = await readFile(target);
      const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      return {
        ...meta,
        bytes,
        body: new Blob([buf]).stream(),
        text: async () => buf.toString("utf8"),
        json: async <T = unknown>() => JSON.parse(buf.toString("utf8")) as T,
        arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
      };
    } catch (e: unknown) {
      if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return null;
      throw e;
    }
  }

  async head(key: string): Promise<BucketObjectMeta | null> {
    try {
      const target = this.file(key);
      return JSON.parse(await readFile(`${target}.json`, "utf8")) as BucketObjectMeta;
    } catch (e: unknown) {
      if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return null;
      throw e;
    }
  }

  async put(
    key: string,
    value: string | ArrayBuffer | Uint8Array | Buffer,
    options: BucketPutOptions = {}
  ): Promise<BucketObjectMeta | null> {
    await mkdir(this.dir, { recursive: true });
    if (options.onlyIf) {
      const old = await this.head(key);
      if (old?.etag !== options.onlyIf.etagMatches) return null;
    }
    const bytes =
      typeof value === "string"
        ? Buffer.from(value, "utf8")
        : value instanceof ArrayBuffer
        ? Buffer.from(value)
        : Buffer.from(value.buffer, value.byteOffset, value.byteLength);

    const meta: BucketObjectMeta = {
      key,
      size: bytes.length,
      etag: createHash("sha256").update(bytes).digest("hex"),
      httpMetadata: options.httpMetadata || {},
      customMetadata: options.customMetadata || {},
    };
    const target = this.file(key);
    await writeFile(target, bytes);
    await writeFile(`${target}.json`, JSON.stringify(meta));
    return meta;
  }

  async delete(key: string): Promise<void> {
    const target = this.file(key);
    await rm(target, { force: true });
    await rm(`${target}.json`, { force: true });
  }

  async list({
    prefix = "",
    limit = 150,
    cursor,
  }: {
    prefix?: string;
    limit?: number;
    cursor?: string;
    include?: string[];
  } = {}): Promise<BucketListResult> {
    await mkdir(this.dir, { recursive: true });
    const entries = await readdir(this.dir);
    const all: BucketObjectMeta[] = [];
    for (const entry of entries) {
      if (!entry.endsWith(".json")) continue;
      try {
        const meta = JSON.parse(await readFile(path.join(this.dir, entry), "utf8")) as BucketObjectMeta;
        if (meta.key.startsWith(prefix)) all.push(meta);
      } catch {
        // Ignore malformed/partial temp files
      }
    }
    all.sort((a, b) => a.key.localeCompare(b.key));
    const offset = Number(cursor) || 0;
    const objects = all.slice(offset, offset + limit);
    const truncated = offset + limit < all.length;
    return {
      objects,
      truncated,
      cursor: truncated ? String(offset + limit) : undefined,
    };
  }
}

let sharedBucket: LocalBucket | null = null;

export function getDefaultStudioBucket(): LocalBucket {
  if (!sharedBucket) {
    const dir =
      process.env.SUIT_STUDIO_DATA_DIR ||
      (process.env.VERCEL
        ? path.join(os.tmpdir(), "suit-studio-data")
        : path.join(process.cwd(), ".sites-runtime", "data"));
    sharedBucket = new LocalBucket(dir);
  }
  return sharedBucket;
}
