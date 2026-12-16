import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { LocalBucket } from "../lib/local-bucket.ts";
import { GARMENTS, newSilhouette, recordToGarmentTemplate, type GarmentTemplate } from "../lib/garments.ts";
import { handleSuitStudioApi } from "../lib/suit-studio-server.ts";

const origin = "https://studio.test";

function request(
  p: string,
  {
    method = "GET",
    actor = "owner",
    body,
    type = "application/json",
    headers = {},
  }: {
    method?: string;
    actor?: string | null;
    body?: unknown;
    type?: string;
    headers?: Record<string, string>;
  } = {}
) {
  const payload =
    body === undefined
      ? undefined
      : typeof body === "object" && !(body instanceof Uint8Array) && !(body instanceof Buffer)
      ? JSON.stringify(body)
      : (body as BodyInit);

  return new Request(origin + p, {
    method,
    headers: {
      ...(actor ? { "oai-authenticated-user-id": actor } : {}),
      ...(body !== undefined ? { "content-type": type } : {}),
      ...headers,
    },
    ...(payload !== undefined ? { body: payload } : {}),
  });
}

async function response(
  bucket: LocalBucket,
  p: string,
  options?: Parameters<typeof request>[1]
) {
  const r = await handleSuitStudioApi(request(p, options), { BUCKET: bucket });
  return { status: r.status, body: await r.json() };
}

const fixture = await readFile(new URL("../public/assets/jacket-original.jpg", import.meta.url));

async function setup(t: test.TestContext) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "suit-tests-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return new LocalBucket(dir);
}

function productCopy(source: GarmentTemplate) {
  return {
    name: "Custom " + source.name,
    piece: source.piece, imageUrl: source.image, width: source.w, height: source.h,
    regions: source.regions, baseLuminance: source.baseLuminance ?? 24,
    protectWhite: source.protectWhite ?? false, silhouette: newSilhouette(source.id),
  };
}

test("all product templates can be saved without re-uploading and only listed copies appear in Custom Made", async (t) => {
  const b = await setup(t);
  for (const source of GARMENTS) {
    const body = productCopy(source);
    body.silhouette.men = [0, 1, -2, 3];
    body.silhouette.women = [10, -10, 5, -4];
    body.silhouette.listed = source === GARMENTS[0];
    const created = await response(b, "/api/designs", { method: "POST", body });
    assert.equal(created.status, 201, source.id + " " + created.body.error);
    const loaded = await response(b, "/api/designs/" + created.body.id);
    const copy = recordToGarmentTemplate(loaded.body);
    assert.deepEqual(copy.silhouette, body.silhouette);
    assert.equal(copy.image, source.image);
    assert.equal(copy.repeat, source.repeat);
    assert.equal(copy.lumCut, source.lumCut);
    assert.equal(copy.cutoutWhiteBg, source.cutoutWhiteBg ?? false);
  }
  assert.equal((await response(b, "/api/designs")).body.items.length, GARMENTS.length);
  const url = "/api/designs?scope=customer";
  const { items } = (await response(b, url)).body;
  assert.equal(items.length, 1);
  assert.equal(items[0].silhouette.sourceId, GARMENTS[0].id);
  assert.deepEqual((await response(b, url, { actor: "someone-else" })).body.items, []);
});

test("product copies require the correct source image, placement and valid cut settings", async (t) => {
  const b = await setup(t);
  const body = productCopy(GARMENTS[0]);
  for (const patch of [
    { imageUrl: "/other.jpg" }, { width: body.width + 1 }, { piece: "custom" },
    { silhouette: { ...body.silhouette, sourceId: "unknown" } },
    { silhouette: { ...body.silhouette, men: [11, 0, 0, 0] } },
    { silhouette: { ...body.silhouette, women: [0, 0.5, 0, 0] } },
    { silhouette: { ...body.silhouette, men: [1, 2] } },
  ]) {
    const created = await response(b, "/api/designs", { method: "POST", body: { ...body, ...patch } });
    assert.equal(created.status, 400);
  }
});

async function asset(bucket: LocalBucket, actor = "owner") {
  const r = await response(bucket, "/api/assets", {
    method: "POST",
    actor,
    body: fixture,
    type: "image/jpeg",
  });
  assert.equal(r.status, 201);
  return r.body.url as string;
}

function design(imageUrl: string) {
  return {
    name: "Wedding jacket",
    imageUrl,
    width: 800,
    height: 800,
    baseLuminance: 152,
    protectWhite: false,
    regions: [
      {
        id: "main",
        name: "Jacket",
        kind: "fabric",
        points: [
          [0.1, 0.1],
          [0.9, 0.1],
          [0.9, 0.9],
          [0.1, 0.9],
        ],
        rotation: 0,
      },
      {
        id: "shirt",
        name: "Shirt",
        kind: "exclude",
        points: [
          [0.4, 0.1],
          [0.6, 0.1],
          [0.5, 0.5],
        ],
        rotation: 0,
      },
      {
        id: "button",
        name: "Button",
        kind: "button",
        points: [
          [0.49, 0.59],
          [0.51, 0.59],
          [0.51, 0.61],
          [0.49, 0.61],
        ],
        rotation: 0,
      },
    ],
  };
}

test("saved photograph, design regions and fabric persist and are reusable", async (t) => {
  const b = await setup(t);
  const imageUrl = await asset(b);
  const created = await response(b, "/api/designs", { method: "POST", body: design(imageUrl) });
  assert.equal(created.status, 201);
  assert.equal(created.body.regions.length, 3);

  const newConnection = new LocalBucket(b.dir);
  const loaded = await response(newConnection, `/api/designs/${created.body.id}`);
  assert.deepEqual(loaded.body.regions, created.body.regions);
  assert.equal(loaded.body.imageUrl, imageUrl);

  const f = await response(b, "/api/fabrics", {
    method: "POST",
    body: { name: "Green wool", imageUrl, repeat: 28, rotation: 30 },
  });
  assert.equal(f.status, 201);
  assert.equal((await response(b, "/api/fabrics")).body.items[0].name, "Green wool");

  const second = await response(b, "/api/designs", {
    method: "POST",
    body: { ...design(imageUrl), name: "Second jacket" },
  });
  assert.equal(second.status, 201);
  assert.equal((await response(b, "/api/designs")).body.items.length, 2);
});

test("deletion checks the reviewed revision and leaves other designs and the shared photo intact", async (t) => {
  const b = await setup(t);
  const imageUrl = await asset(b);
  const create = () => response(b, "/api/designs", { method: "POST", body: design(imageUrl) });
  const first = (await create()).body;
  const second = (await create()).body;
  const url = `/api/designs/${first.id}`;
  const remove = (revision: number) => response(b, url, {
    method: "DELETE", headers: { "If-Match": `"${revision}"` },
  });
  await response(b, url, { method: "PUT", body: { ...first, expectedRevision: first.revision, name: "Revised" } });
  assert.equal((await remove(first.revision)).status, 412);
  assert.equal((await response(b, url)).body.name, "Revised");
  assert.equal((await remove(first.revision + 1)).status, 200);
  assert.equal((await response(b, url)).status, 404);
  assert.equal((await response(b, "/api/designs")).body.items[0].id, second.id);
  assert.equal((await handleSuitStudioApi(request(imageUrl), { BUCKET: b })).status, 200);
});

test("shirt templates keep their placement through saving, reloading and editing", async (t) => {
  const b = await setup(t);
  const imageUrl = await asset(b);
  const created = await response(b, "/api/designs", {
    method: "POST",
    body: { ...design(imageUrl), name: "Spread collar shirt", piece: "shirt" },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.piece, "shirt");

  const reloaded = await response(new LocalBucket(b.dir), `/api/designs/${created.body.id}`);
  assert.equal(reloaded.body.piece, "shirt");
  const edited = await response(b, `/api/designs/${created.body.id}`, {
    method: "PUT",
    body: { ...reloaded.body, name: "Updated shirt", expectedRevision: 1 },
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.piece, "shirt");
});

test("template editing rejects stale revisions and preserves the latest design", async (t) => {
  const b = await setup(t);
  const imageUrl = await asset(b);
  const first = (await response(b, "/api/designs", { method: "POST", body: design(imageUrl) })).body;

  const changed = await response(b, `/api/designs/${first.id}`, {
    method: "PUT",
    body: { ...first, name: "Updated design", expectedRevision: 1 },
  });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.revision, 2);

  const stale = await response(b, `/api/designs/${first.id}`, {
    method: "PUT",
    body: { ...first, name: "Old tab", expectedRevision: 1 },
  });
  assert.equal(stale.status, 409);
  assert.equal((await response(b, `/api/designs/${first.id}`)).body.name, "Updated design");
});

test("a saved item and its photograph are isolated to the signed-in account", async (t) => {
  const b = await setup(t);
  const imageUrl = await asset(b);
  const d = (await response(b, "/api/designs", { method: "POST", body: design(imageUrl) })).body;

  assert.equal((await response(b, `/api/designs/${d.id}`, { actor: "different-user" })).status, 404);
  assert.deepEqual((await response(b, "/api/designs", { actor: "different-user" })).body.items, []);
  assert.equal((await response(b, imageUrl, { actor: "different-user" })).status, 404);
  assert.equal((await response(b, "/api/designs", { actor: null })).status, 401);
});

test("invalid regions and unsupported uploads cannot create templates", async (t) => {
  const b = await setup(t);
  const imageUrl = await asset(b);
  const d = design(imageUrl);

  assert.equal((await response(b, "/api/designs", { method: "POST", body: { ...d, regions: [] } })).status, 400);
  assert.equal(
    (
      await response(b, "/api/designs", {
        method: "POST",
        body: { ...d, regions: [{ ...d.regions[0], points: [[0, 0], [1, 1], [2, 0]] }] },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await response(b, "/api/designs", {
        method: "POST",
        body: { ...d, regions: [{ ...d.regions[0], points: [[0, 0], [0.2, 0.2], [0.4, 0.4]] }] },
      })
    ).status,
    400
  );
  assert.equal(
    (await response(b, "/api/assets", { method: "POST", type: "image/jpeg", body: "not-an-image" })).status,
    415
  );
  assert.equal(
    (await response(b, "/api/assets", { method: "POST", type: "image/svg+xml", body: "<svg/>" })).status,
    415
  );
  assert.deepEqual((await response(b, "/api/designs")).body.items, []);
});

test("cross-origin writes are rejected and disconnected storage reports failure", async (t) => {
  const b = await setup(t);
  assert.equal(
    (
      await response(b, "/api/assets", {
        method: "POST",
        type: "image/jpeg",
        body: fixture,
        headers: { origin: "https://elsewhere.test" },
      })
    ).status,
    403
  );
  const r = await handleSuitStudioApi(request("/api/designs"), {});
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /not connected/);
});

test("painted fabric and eraser strokes survive save, reload and revision edits", async (t) => {
  const b = await setup(t);
  const imageUrl = await asset(b);
  const d = design(imageUrl) as Record<string, unknown>;
  d.regions = [
    {
      id: "paint",
      name: "Painted jacket",
      kind: "fabric",
      rotation: 0,
      points: [],
      strokes: [
        { points: [[0.2, 0.2], [0.3, 0.4], [0.35, 0.6]], width: 0.075, erase: false },
        { points: [[0.22, 0.22], [0.25, 0.25]], width: 0.025, erase: true },
        { points: [[0.5, 0.5]], width: 0.06, erase: false },
      ],
    },
  ];
  const created = await response(b, "/api/designs", { method: "POST", body: d });
  assert.equal(created.status, 201);

  const connection = new LocalBucket(b.dir);
  const loaded = (await response(connection, `/api/designs/${created.body.id}`)).body;
  assert.deepEqual(loaded.regions, d.regions);

  loaded.regions[0].strokes.push({ points: [[0.6, 0.4], [0.7, 0.4]], width: 0.05, erase: false });
  const edited = await response(connection, `/api/designs/${loaded.id}`, {
    method: "PUT",
    body: { ...loaded, expectedRevision: loaded.revision },
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.regions[0].strokes.length, 4);
});

test("invalid and erase-only brush regions do not create designs", async (t) => {
  const b = await setup(t);
  const imageUrl = await asset(b);
  const d = design(imageUrl);

  for (const bad of [
    { width: 0, points: [[0.2, 0.2]], erase: false },
    { width: 0.1, points: [[1.2, 0.2]], erase: false },
    { width: 0.1, points: [], erase: false },
    { width: 0.1, points: [[0.2, 0.2]], erase: true },
    { width: 0.1, points: [[0.2, 0.2]], erase: "yes" },
  ]) {
    const r = await response(b, "/api/designs", {
      method: "POST",
      body: {
        ...d,
        regions: [{ id: "bad", name: "Bad brush region", kind: "fabric", points: [], strokes: [bad] }],
      },
    });
    assert.equal(r.status, 400);
  }
  assert.equal((await response(b, "/api/designs")).body.items.length, 0);
});
