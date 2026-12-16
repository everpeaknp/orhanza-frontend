import type { BucketLike } from "./local-bucket.ts";
import { getDefaultStudioBucket } from "./local-bucket.ts";
import { GARMENTS, type ProductSilhouette, type Widths } from "./garments.ts";

const JSON_HEADERS: Record<string, string> = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });

class StudioError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function fail(message: string, status = 400): never {
  throw new StudioError(message, status);
}

async function readJSON(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    fail("Use a JSON request.", 415);
  }
  if (Number(request.headers.get("content-length")) > 2_000_000) {
    fail("Template data is too large.", 413);
  }
  const body = await request.text();
  if (body.length > 2_000_000) {
    fail("Template data is too large.", 413);
  }
  try {
    const parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      fail("Invalid JSON.");
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof StudioError) throw err;
    fail("Invalid JSON.");
  }
}

function text(value: unknown, label: string, max = 90): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    fail(`${label} is required (up to ${max} characters).`);
  }
  return value.trim();
}

function point(p: unknown): [number, number] {
  if (
    !Array.isArray(p) ||
    p.length !== 2 ||
    p.some((n) => typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1)
  ) {
    fail("Region points must be inside the photograph.");
  }
  return [p[0] as number, p[1] as number];
}

export type StudioStrokeRecord = {
  points: [number, number][];
  width: number;
  erase: boolean;
};

export type StudioRegionRecord = {
  id: string;
  name: string;
  kind: "fabric" | "lapel" | "exclude" | "button";
  rotation: number;
  points: [number, number][];
  strokes?: StudioStrokeRecord[];
};

export type StudioDesignRecord = {
  id: string;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  baseLuminance: number;
  protectWhite: boolean;
  piece?: "jacket" | "trousers" | "waistcoat" | "shirt" | "custom";
  silhouette?: ProductSilhouette;
  detail?: string;
  regions: StudioRegionRecord[];
  revision: number;
  updatedAt: string;
};

export type StudioFabricRecord = {
  id: string;
  name: string;
  imageUrl: string;
  repeat: number;
  rotation: number;
  category?: string;
  hex?: string;
  priceNpr?: number;
  revision: number;
  updatedAt: string;
};

function validateRegion(raw: unknown): StudioRegionRecord {
  if (!raw || typeof raw !== "object") fail("Choose a valid region type.");
  const r = raw as Record<string, unknown>;
  if (!["fabric", "lapel", "exclude", "button"].includes(String(r.kind))) {
    fail("Choose a valid region type.");
  }
  const kind = r.kind as StudioRegionRecord["kind"];

  const rawPoints = r.points ?? [];
  if (
    !Array.isArray(rawPoints) ||
    rawPoints.length > 500 ||
    (rawPoints.length > 0 && rawPoints.length < 3)
  ) {
    fail("An outline needs 3–500 points.");
  }
  const points = rawPoints.map(point);
  if (points.length) {
    let area = 0;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    if (Math.abs(area) < 0.00001) fail("An outline must cover an area.");
  }

  const rawStrokes = r.strokes ?? [];
  if (!Array.isArray(rawStrokes) || rawStrokes.length > 200) {
    fail("Use no more than 200 brush strokes per area.");
  }

  let count = 0;
  const strokes: StudioStrokeRecord[] = rawStrokes.map((item) => {
    if (!item || typeof item !== "object") {
      fail("Brush strokes must have valid points, width and eraser settings.");
    }
    const s = item as Record<string, unknown>;
    if (
      !Array.isArray(s.points) ||
      s.points.length < 1 ||
      s.points.length > 1500 ||
      typeof s.width !== "number" ||
      !Number.isFinite(s.width) ||
      s.width < 0.001 ||
      s.width > 0.5 ||
      (s.erase !== undefined && typeof s.erase !== "boolean")
    ) {
      fail("Brush strokes must have valid points, width and eraser settings.");
    }
    count += s.points.length;
    return {
      points: s.points.map(point),
      width: s.width,
      erase: s.erase === true,
    };
  });

  if (count > 12000) {
    fail("This area is too detailed. Start a separate area to continue.");
  }
  if (!points.length && !strokes.some((s) => !s.erase)) {
    fail("Paint an area or draw an outline first.");
  }

  return {
    id: typeof r.id === "string" && r.id.trim() ? r.id.slice(0, 80) : crypto.randomUUID(),
    name: text(r.name, "Region name", 60),
    kind,
    rotation: typeof r.rotation === "number" && Number.isFinite(r.rotation) ? r.rotation : 0,
    points,
    ...(strokes.length ? { strokes } : {}),
  };
}

function assetURL(value: unknown): string {
  if (typeof value !== "string" || !/^\/api\/assets\/[a-f0-9-]{36}$/.test(value)) {
    fail("Upload a photograph first.");
  }
  return value;
}

function validateSilhouette(data: Record<string, unknown>): ProductSilhouette {
  const raw = data.silhouette as Partial<ProductSilhouette>;
  const source = GARMENTS.find(g => g.id === raw?.sourceId && g.piece === data.piece);
  if (!source || source.image !== data.imageUrl || source.w !== data.width || source.h !== data.height) {
    fail("The silhouette must match the original product and photo.");
  }
  function widths(values: unknown): Widths {
    if (!Array.isArray(values) || values.length !== 4 || values.some(v => !Number.isInteger(v) || Math.abs(v) > 10)) {
      fail("Choose four width adjustments between -10 and 10.");
    }
    return values as Widths;
  }
  return { sourceId: source.id, men: widths(raw.men), women: widths(raw.women), listed: raw.listed === true };
}

function validateRecord(data: Record<string, unknown>, type: "designs" | "fabrics") {
  const silhouette = type === "designs" && data?.silhouette !== undefined ? validateSilhouette(data) : undefined;
  const base = {
    name: text(data?.name, type === "designs" ? "Design name" : "Fabric name"),
    imageUrl: silhouette ? String(data.imageUrl) : assetURL(data?.imageUrl),
  };

  if (type === "designs") {
    const width = data.width;
    const height = data.height;
    if (
      typeof width !== "number" ||
      typeof height !== "number" ||
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 32 ||
      height < 32 ||
      width > 2400 ||
      height > 2400
    ) {
      fail("Photograph dimensions are invalid.");
    }
    if (!Array.isArray(data.regions) || data.regions.length > 60) {
      fail("Use no more than 60 regions.");
    }
    const regions = data.regions.map(validateRegion);
    if (!regions.some((r) => r.kind === "fabric")) {
      fail("Mark at least one main fabric region.");
    }
    const baseLuminance = Number(data.baseLuminance);
    const minBrightness = silhouette ? 8 : 30;
    if (!Number.isFinite(baseLuminance) || baseLuminance < minBrightness || baseLuminance > 250) {
      fail(`The photograph brightness must be between ${minBrightness} and 250.`);
    }
    const protectWhite = !!data.protectWhite;
    const piece =
      typeof data.piece === "string" && ["jacket", "trousers", "waistcoat", "shirt", "custom"].includes(data.piece)
        ? (data.piece as StudioDesignRecord["piece"])
        : undefined;
    const detail =
      typeof data.detail === "string" && data.detail.trim()
        ? data.detail.trim().slice(0, 120)
        : undefined;

    return {
      ...base,
      width,
      height,
      regions,
      ...(silhouette ? { silhouette } : {}),
      baseLuminance,
      protectWhite,
      ...(piece ? { piece } : {}),
      ...(detail ? { detail } : {}),
    };
  }

  const repeat = Number(data.repeat) || 28;
  if (repeat < 4 || repeat > 200) fail("Fabric repeat size is invalid.");
  const rotation = Number(data.rotation) || 0;
  if (Math.abs(rotation) > 360) fail("Fabric rotation is invalid.");
  const category =
    typeof data.category === "string" && data.category.trim()
      ? data.category.trim().slice(0, 40)
      : undefined;
  const hex =
    typeof data.hex === "string" && /^#[0-9a-fA-F]{6}$/.test(data.hex) ? data.hex : undefined;
  const priceNpr =
    typeof data.priceNpr === "number" && Number.isFinite(data.priceNpr) && data.priceNpr >= 0
      ? Math.round(data.priceNpr)
      : undefined;

  return {
    ...base,
    repeat,
    rotation,
    ...(category ? { category } : {}),
    ...(hex ? { hex } : {}),
    ...(priceNpr !== undefined ? { priceNpr } : {}),
  };
}

function summary(record: Record<string, unknown>) {
  const {
    id,
    name,
    imageUrl,
    revision,
    updatedAt,
    width,
    height,
    baseLuminance,
    protectWhite,
    piece,
    detail,
    repeat,
    rotation,
    category,
    hex,
    priceNpr,
    regions,
  } = record;

  return {
    id,
    name,
    imageUrl,
    revision,
    updatedAt,
    ...(width
      ? {
          width,
          height,
          baseLuminance,
          protectWhite,
          regionCount: Array.isArray(regions) ? regions.length : 0,
          ...(record.silhouette ? { silhouette: record.silhouette } : {}),
          ...(piece ? { piece } : {}),
          ...(detail ? { detail } : {}),
        }
      : {
          repeat,
          rotation,
          ...(category ? { category } : {}),
          ...(hex ? { hex } : {}),
          ...(priceNpr !== undefined ? { priceNpr } : {}),
        }),
  };
}

function validImage(bytes: Uint8Array, type: string): boolean {
  if (bytes.length < 12) return false;
  if (type === "image/jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === "image/png") {
    return bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  }
  if (type === "image/webp") {
    return (
      String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
      String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WEBP"
    );
  }
  return false;
}

export type StudioEnv = {
  BUCKET?: BucketLike | null;
  /**
   * Fallback actor ID when `oai-authenticated-user-id` is not injected by an upstream auth proxy.
   * Keep `undefined`/`null` in unit tests that explicitly verify 401 behavior; Next.js routes pass `"local-preview-owner"` (matching `scripts/dev.mjs`).
   */
  defaultActor?: string | null;
};

/**
 * Direct TypeScript port of Suit Studio's `worker/index.mjs` API handler.
 */
export async function handleSuitStudioApi(request: Request, env: StudioEnv = {}): Promise<Response> {
  try {
    const url = new URL(request.url);
    const p = url.pathname;

    const headerActor = request.headers.get("oai-authenticated-user-id");
    const actor = headerActor || env.defaultActor || null;
    if (!actor) {
      return json({ error: "Sign in with ChatGPT to access your saved catalogue." }, 401);
    }
    if (!env.BUCKET) {
      return json(
        { error: "Saved catalogue storage is not connected yet. Please try again shortly." },
        503
      );
    }

    if (!["GET", "HEAD"].includes(request.method)) {
      const origin = request.headers.get("origin");
      if (origin && origin !== url.origin) {
        return json({ error: "Cross-origin writes are not allowed." }, 403);
      }
      if (request.headers.get("sec-fetch-site") === "cross-site") {
        return json({ error: "Cross-origin writes are not allowed." }, 403);
      }
    }

    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(actor));
    const hash = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const root = `studio/${hash}/`;
    const bucket = env.BUCKET;

    if (p === "/api/health" && request.method === "GET") {
      return json({ ready: true });
    }

    if (p === "/api/assets" && request.method === "POST") {
      const type = request.headers.get("content-type")?.split(";")[0] ?? "";
      if (!["image/jpeg", "image/png", "image/webp"].includes(type)) {
        fail("Upload a JPG, PNG or WebP image.", 415);
      }
      if (Number(request.headers.get("content-length")) > 4 * 1024 * 1024) {
        fail("Use an image smaller than 4 MB.", 413);
      }
      const body = await request.arrayBuffer();
      if (body.byteLength > 4 * 1024 * 1024) {
        fail("Use an image smaller than 4 MB.", 413);
      }
      if (!validImage(new Uint8Array(body), type)) {
        fail("The uploaded bytes are not a supported image.", 415);
      }
      const id = crypto.randomUUID();
      await bucket.put(`${root}assets/${id}`, body, { httpMetadata: { contentType: type } });
      return json({ id, url: `/api/assets/${id}` }, 201);
    }

    const am = p.match(/^\/api\/assets\/([a-f0-9-]{36})$/);
    if (am && ["GET", "HEAD"].includes(request.method)) {
      const asset = await bucket.get(`${root}assets/${am[1]}`);
      if (!asset) return json({ error: "Image not found." }, 404);
      const buf = await asset.arrayBuffer();
      return new Response(request.method === "HEAD" ? null : buf, {
        headers: {
          "content-type": asset.httpMetadata?.contentType || "image/jpeg",
          "cache-control": "private, max-age=86400",
          "x-content-type-options": "nosniff",
        },
      });
    }

    const match = p.match(/^\/api\/(designs|fabrics)(?:\/([a-f0-9-]{36}))?$/);
    if (!match) return json({ error: "Not found." }, 404);
    const type = match[1] as "designs" | "fabrics";
    const id = match[2];
    const prefix = `${root}${type}/`;

    if (request.method === "GET" && !id) {
      const cursor = url.searchParams.get("cursor") || undefined;
      if (cursor && cursor.length > 3000) fail("Invalid catalogue cursor.");
      const list = await bucket.list({
        prefix,
        limit: 150,
        include: ["customMetadata"],
        ...(cursor ? { cursor } : {}),
      });
      const items = list.objects
        .map((o) => {
          try {
            return JSON.parse(o.customMetadata?.summary || "null");
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      const customer = type === "designs" && url.searchParams.get("scope") === "customer";
      return json({
        items: customer ? items.filter(item => item.silhouette?.listed === true) : items,
        cursor: list.truncated ? list.cursor : null,
      });
    }

    if (request.method === "GET" && id) {
      const obj = await bucket.get(`${prefix}${id}.json`);
      if (!obj) return json({ error: "Saved item not found." }, 404);
      return json(await obj.json());
    }

    if (request.method === "DELETE" && id) {
      const obj = await bucket.get(`${prefix}${id}.json`);
      if (!obj) return json({ error: "Saved item not found." }, 404);
      const expected = request.headers.get("if-match");
      if (expected && expected !== `"${(await obj.json<{ revision: number }>()).revision}"`) {
        return json({ error: "This item changed in another tab. Reload and review it before deleting." }, 412);
      }
      if (!bucket.delete) return json({ error: "Deletion is unavailable for this catalogue." }, 503);
      await bucket.delete(`${prefix}${id}.json`);
      return json({ deleted: true, id });
    }

    if ((request.method === "POST" && !id) || (request.method === "PUT" && id)) {
      const data = await readJSON(request);
      const validated = validateRecord(data, type);
      const assetId = validated.imageUrl.split("/").pop();
      if (!("silhouette" in validated) && !(await bucket.head(`${root}assets/${assetId}`))) {
        fail("The photograph could not be found. Upload it again.");
      }

      let previous: { revision?: number } | null = null;
      let oldObject: { etag: string; json: <T>() => Promise<T> } | null = null;
      if (id) {
        oldObject = await bucket.get(`${prefix}${id}.json`);
        if (!oldObject) return json({ error: "Saved item not found." }, 404);
        previous = await oldObject.json<{ revision?: number }>();
        if (data.expectedRevision !== previous.revision) {
          return json(
            {
              error:
                "This item changed in another tab. Reload its latest version before saving.",
            },
            409
          );
        }
      }

      const keyId = id || crypto.randomUUID();
      const record: Record<string, unknown> = {
        ...validated,
        id: keyId,
        revision: (previous?.revision || 0) + 1,
        updatedAt: new Date().toISOString(),
      };

      const result = await bucket.put(`${prefix}${keyId}.json`, JSON.stringify(record), {
        httpMetadata: { contentType: "application/json" },
        customMetadata: { summary: JSON.stringify(summary(record)) },
        ...(oldObject ? { onlyIf: { etagMatches: oldObject.etag } } : {}),
      });
      if (!result) {
        return json({ error: "This item changed in another tab. Reload before saving." }, 409);
      }
      return json(record, id ? 200 : 201);
    }

    return json({ error: "Method not allowed." }, 405);
  } catch (err: unknown) {
    const status = err instanceof StudioError ? err.status : 500;
    const message =
      err instanceof StudioError
        ? err.message
        : "Could not complete that operation. Your existing saved items are unchanged.";
    return json({ error: message }, status);
  }
}

/** Convenience wrapper used by Next.js App Router route handlers. */
export function handleNextStudioRequest(request: Request): Promise<Response> {
  const defaultActor =
    process.env.SUIT_STUDIO_REQUIRE_AUTH === "true"
      ? null
      : process.env.SUIT_STUDIO_ACTOR || "local-preview-owner";
  return handleSuitStudioApi(request, {
    BUCKET: getDefaultStudioBucket(),
    defaultActor,
  });
}
