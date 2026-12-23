"use client";

/**
 * Custom Made & Suit Studio Atelier — combines:
 *  - Customer Preview (Orhanza 3-piece ensemble + Suit Studio photographed templates, 18 luxury fabrics + 5 procedural swatches +
 *    solid colour picker + CMS saved fabrics, FitAdvisorDrawer, FinishSheet, Shortlist)
 *  - Store Owner CMS (interactive Paint / Erase / Outline garment template editor, shading auto-calibration,
 *    reusable fabric swatch uploader, and persistent `/api/assets`, `/api/designs`, `/api/fabrics` storage).
 */
import { AnimatePresence, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShortlist } from "@/components/ShortlistProvider";
import {
  ALL_BUILTIN_FABRICS,
  WHITE_COTTON,
  commissionLinks,
  mapPieces,
  genderLabel,
  getFabric,
  makeCustomColourFabric,
  recordToFabric,
  type PieceChoices,
  totalNpr,
  type Fabric,
  type Gender,
  type PieceKey,
  type Pieces,
} from "@/lib/custom-made";
import type { FitRecommendation } from "@/lib/fit-advisor";
import {
  DEFAULT_STYLES,
  GARMENTS,
  getGarment,
  newSilhouette,
  PIECE_ORDER,
  recordToGarmentTemplate,
  SUIT_STUDIO_SAMPLE,
  type GarmentRegion,
  type GarmentTemplate,
  type RegionKind,
  type Styles,
  type TailoringDetails,
} from "@/lib/garments";
import { getLining } from "@/lib/linings";
import { getTie, TIES, tieCollar } from "@/lib/ties";
import type { StudioDesignRecord, StudioFabricRecord } from "@/lib/suit-studio-server";
import { FinishSheet } from "./FinishSheet";
import { FitAdvisorDrawer } from "./FitAdvisorDrawer";
import {
  calibrateTemplateLuminance,
  invalidateGarmentCache,
  loadStudioImage,
  paintRegionAlpha,
  prepareGarment,
  prepareTexture,
} from "./GarmentCanvas";
import { Panel } from "./Panel";
import { Skeleton } from "./Skeleton";
import { Stage, type StageView } from "./Stage";
import type { CmsSection, UploadedFabricDraft } from "./StoreOwnerCms";
import type { DraftDesign, EditorTool } from "./StudioEditorCanvas";

const StoreOwnerCms = dynamic(
  () => import("./StoreOwnerCms").then((module) => module.StoreOwnerCms),
  { loading: () => <div aria-hidden className="h-full min-h-48 bg-white" /> }
);

export type WorkspaceMode = "preview" | "cms";

function cloneRegions(regions: GarmentRegion[]): GarmentRegion[] {
  return JSON.parse(JSON.stringify(regions)) as GarmentRegion[];
}

async function studioApi<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { credentials: "same-origin", ...options });
  } catch {
    throw new Error("Could not connect. Check your connection and try again.");
  }
  let data: Record<string, unknown>;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new Error("The saved catalogue did not respond. Please reload the page.");
  }
  if (!response.ok) {
    const err = new Error(String(data.error || "Could not save that change.")) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }
  return data as T;
}

async function listAllCatalogue<T>(type: "designs" | "fabrics", customer = false): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null | undefined = undefined;
  do {
    const params = new URLSearchParams();
    if (cursor) params.set("cursor", cursor);
    if (customer) params.set("scope", "customer");
    const qs = params.size ? `?${params}` : "";
    const page: { items: T[]; cursor?: string | null } = await studioApi<{
      items: T[];
      cursor?: string | null;
    }>(`/api/${type}${qs}`);
    items.push(...(page.items || []));
    cursor = page.cursor;
  } while (cursor);
  return items;
}

async function processUploadedImage(
  file: File
): Promise<{ imageUrl: string; width: number; height: number; avgHex: string }> {
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG or WebP image.");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Please choose a photograph smaller than 20 MB.");
  }
  const blobUrl = URL.createObjectURL(file);
  try {
    const img = await loadStudioImage(blobUrl);
    if (img.naturalWidth < 32 || img.naturalHeight < 32) {
      throw new Error("Use an image at least 32 pixels wide and high.");
    }
    if (img.naturalWidth * img.naturalHeight > 50_000_000) {
      throw new Error("This photograph is too large. Resize it before uploading.");
    }
    const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(32, Math.round(img.naturalWidth * scale));
    c.height = Math.max(32, Math.round(img.naturalHeight * scale));
    const cx = c.getContext("2d", { willReadFrequently: true })!;
    cx.fillStyle = "#ffffff";
    cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(img, 0, 0, c.width, c.height);

    // Sample average RGB for swatch fallback tint
    const sampleData = cx.getImageData(0, 0, c.width, c.height).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let cnt = 0;
    const stride = Math.max(4, Math.floor((c.width * c.height) / 400) * 4);
    for (let i = 0; i < sampleData.length; i += stride) {
      rSum += sampleData[i];
      gSum += sampleData[i + 1];
      bSum += sampleData[i + 2];
      cnt++;
    }
    const toHex = (n: number) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, "0");
    const avgHex = cnt ? `#${toHex(rSum / cnt)}${toHex(gSum / cnt)}${toHex(bSum / cnt)}` : "#4a5568";

    return {
      imageUrl: c.toDataURL("image/jpeg", 0.91),
      width: c.width,
      height: c.height,
      avgHex,
    };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

async function ensureAssetUploaded(url: string): Promise<string> {
  if (/^\/api\/assets\/[a-f0-9-]{36}$/.test(url)) return url;
  const res = await fetch(url, url.startsWith("data:") ? undefined : { credentials: "same-origin" });
  if (!res.ok) throw new Error("Could not read the source photograph. Upload it again.");
  const blob = await res.blob();
  const contentType = ["image/jpeg", "image/png", "image/webp"].includes(blob.type)
    ? blob.type
    : "image/jpeg";
  const saved = await studioApi<{ id: string; url: string }>("/api/assets", {
    method: "POST",
    headers: { "content-type": contentType },
    body: blob,
  });
  return saved.url;
}

function hasVisibleMainFabricPixels({ regions, width, height }: DraftDesign): boolean {
  // Match the brush aspect ratio, including one-unit detail strokes.
  const w = 1200;
  const h = Math.max(1, Math.min(2400, Math.round(w * height / width)));
  const layer = document.createElement("canvas");
  layer.width = w;
  layer.height = h;
  const lx = layer.getContext("2d", { willReadFrequently: true })!;

  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mx = mask.getContext("2d", { willReadFrequently: true })!;

  for (const r of regions) {
    if (r.kind !== "fabric") continue;
    paintRegionAlpha(lx, r, w, h);
    mx.drawImage(layer, 0, 0);
  }
  mx.globalCompositeOperation = "destination-out";
  for (const r of regions) {
    if (r.kind !== "exclude") continue;
    paintRegionAlpha(lx, r, w, h);
    mx.drawImage(layer, 0, 0);
  }
  const data = mx.getImageData(0, 0, w, h).data;
  for (let k = 3; k < data.length; k += 4) {
    if (data[k] > 140) return true;
  }
  return false;
}

export function CustomMade({
  initialChoices,
  initialPieces,
  initialGender = "men",
  initialStyles = DEFAULT_STYLES,
  initialMode = "preview",
  initialCmsSection = "designs",
}: {
  initialChoices: PieceChoices;
  initialPieces: Pieces;
  initialGender?: Gender;
  initialStyles?: Styles;
  initialMode?: WorkspaceMode;
  initialCmsSection?: CmsSection;
}) {
  const reduce = !!useReducedMotion();
  const { has, fitProfiles, setFitProfile } = useShortlist();

  // Workspace & Catalogue state
  const [mode, setMode] = useState<WorkspaceMode>(initialMode);
  const [cmsSection, setCmsSection] = useState<CmsSection>(initialCmsSection);
  const [catalogueStatus, setCatalogueStatus] = useState<"connecting" | "synced" | "error">("connecting");
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [savedDesigns, setSavedDesigns] = useState<GarmentTemplate[]>([]);
  const [savedFabrics, setSavedFabrics] = useState<Fabric[]>([]);

  // Customer Preview configurator state
  const [choices, setChoices] = useState(initialChoices);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const [target, setTarget] = useState<PieceKey>(() => PIECE_ORDER.find((k) => initialPieces[k]) ?? "jacket");
  const [studioChoice, setStudioChoice] = useState(initialChoices[target]);
  const [pieces, setPieces] = useState<Pieces>(initialPieces);
  const [styles, setStyles] = useState<Styles>(initialStyles);
  const [gender, setGender] = useState<Gender>(initialGender);
  const [standaloneDesign, setStandaloneDesign] = useState<GarmentTemplate>(SUIT_STUDIO_SAMPLE);
  const [view, setView] = useState<StageView>(() => {
    const count = PIECE_ORDER.filter((k) => initialPieces[k]).length;
    return count === 1 ? target : "ensemble";
  });
  const studioOnly = view === "design" && standaloneDesign.standalone;
  const currentPiece = view === "ensemble" || view === "ghost"
    ? (pieces[target] ? target : PIECE_ORDER.find((k) => pieces[k]) ?? target)
    : view === "lining" ? "jacket" : view === "tie" ? "shirt" : view === "design" ? standaloneDesign.piece : view;
  const { slug: fabricSlug, details } = studioOnly ? studioChoice : choices[currentPiece];
  const updateChoice = useCallback((patch: Partial<PieceChoices[PieceKey]>) => {
    if (studioOnly) setStudioChoice((prev) => ({ ...prev, ...patch }));
    else setChoices((prev) => ({ ...prev, [currentPiece]: { ...prev[currentPiece], ...patch } }));
  }, [studioOnly, currentPiece]);
  const focusView = (next: StageView) => {
    if (next === "lining") {
      setTarget("jacket");
      // The lining on show is the one ordered, so opening the view picks the first.
      setChoices(({ jacket, ...rest }) => ({
        ...rest, jacket: { ...jacket, details: { ...jacket.details, lining: getLining(jacket.details.lining).id } },
      }));
    }
    else if (next === "tie") {
      // A tie needs a shirt with a collar to sit under.
      setTarget("shirt");
      if (!tieCollar(getGarment("shirt", styles.shirt, savedDesigns))) {
        setStyles((prev) => ({ ...prev, shirt: DEFAULT_STYLES.shirt }));
      }
      setPieces((prev) => ({ ...prev, shirt: true }));
      setChoices(({ shirt, jacket, ...rest }) => ({
        ...rest, jacket,
        shirt: {
          // A shirt that was not chosen yet starts white rather than in the suit's cloth.
          slug: !pieces.shirt && shirt.slug === jacket.slug ? WHITE_COTTON.slug : shirt.slug,
          details: { ...shirt.details, tie: getTie(shirt.details.tie) ? shirt.details.tie : TIES[0].id },
        },
      }));
    }
    else if (next !== "design" && next !== "ensemble" && next !== "ghost") setTarget(next);
    if (next === "ghost") setActiveStep(3);
    else if (activeStep === 3) setActiveStep(1);
    setView(next);
  };
  const { query: config, key: fitKey } = commissionLinks(choices, pieces, gender, styles);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [fitAdvisorOpen, setFitAdvisorOpen] = useState(false);
  const [appliedProfile, setAppliedProfile] = useState<FitRecommendation | null>(null);
  const [appliedProfileKey, setAppliedProfileKey] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  // Store Owner CMS Editor state
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DraftDesign | null>(null);
  const [draftVersion, setDraftVersion] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoReady, setPhotoReady] = useState(false);
  const [brushActive, setBrushActive] = useState(false);
  const [tool, setTool] = useState<EditorTool>("paint");
  const [brushSize, setBrushSize] = useState(48);
  const [regionKind, setRegionKind] = useState<RegionKind>("fabric");
  const [regionNameInput, setRegionNameInput] = useState("");
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [drawingOutline, setDrawingOutline] = useState(false);
  const [outlinePoints, setOutlinePoints] = useState<[number, number][]>([]);
  const [livePreview, setLivePreview] = useState(false);
  type Snapshot = { regions: GarmentRegion[]; selectedId: string | null; kind: RegionKind };
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [redo, setRedo] = useState<Snapshot[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [designError, setDesignError] = useState("");

  // Store Owner CMS Fabric Uploader state
  const [uploadedFabricDraft, setUploadedFabricDraft] = useState<UploadedFabricDraft | null>(null);
  const [draftPreviewFabric, setDraftPreviewFabric] = useState<Fabric | null>(null);
  const [fabricError, setFabricError] = useState("");

  // Toast & Discard Draft modal state
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const catalogueRequested = useRef(false);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const discardResolverRef = useRef<((discard: boolean) => void) | null>(null);
  const studioStage = useRef<HTMLDivElement>(null);
  const designFileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 4500);
  }, []);

  // Load saved catalogue from Next.js Suit Studio APIs
  const refreshCatalogue = useCallback(async (customer = false) => {
    setCatalogueStatus("connecting");
    try {
      const [designSummaries, fabricSummaries] = await Promise.all([
        listAllCatalogue<{ id: string }>("designs", customer),
        customer ? [] : listAllCatalogue<StudioFabricRecord>("fabrics"),
      ]);
      const fullDesigns = await Promise.all(
        designSummaries.map((d) => studioApi<StudioDesignRecord>(`/api/designs/${d.id}`))
      );
      const templates = fullDesigns.map(recordToGarmentTemplate)
        .filter(t => !customer || t.silhouette?.listed)
        .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
      const customFabs = fabricSummaries.map(recordToFabric);
      setSavedDesigns(templates);
      setSavedFabrics(customFabs);
      setCatalogueStatus("synced");
      setCatalogueError(null);
      return { templates, customFabs };
    } catch (err: unknown) {
      setCatalogueStatus("error");
      if (!customer) setCatalogueError(
        err instanceof Error ? err.message : "Could not load your saved catalogue."
      );
      return null;
    }
  }, []);

  useEffect(() => {
    if (catalogueRequested.current) return;
    catalogueRequested.current = true;
    void refreshCatalogue(initialMode !== "cms");
  }, [initialMode, refreshCatalogue]);

  // Combined fabric catalogue
  const allFabrics = useMemo(() => {
    const list: Fabric[] = [];
    if (draftPreviewFabric) list.push(draftPreviewFabric);
    list.push(...savedFabrics, ...ALL_BUILTIN_FABRICS);
    const slugs = new Set([...PIECE_ORDER.map((k) => choices[k].slug), studioChoice.slug]);
    for (const slug of slugs) if (slug.startsWith("custom-colour-")) list.push(getFabric(slug));
    return list;
  }, [draftPreviewFabric, savedFabrics, choices, studioChoice]);

  const allCategories = useMemo(
    () => Array.from(new Set(allFabrics.map((f) => f.category))),
    [allFabrics]
  );

  const pieceFabrics = useMemo(
    () => mapPieces((k) => getFabric(choices[k].slug, allFabrics)),
    [choices, allFabrics]
  );
  const fabric = studioOnly ? getFabric(fabricSlug, allFabrics) : pieceFabrics[currentPiece];

  const total = totalNpr(pieces);
  const visibleFabrics = useMemo(() => {
    const q = query.trim().toLowerCase();
    const catalogue = currentPiece === "shirt"
      ? [WHITE_COTTON, ...allFabrics.filter((f) => f !== WHITE_COTTON)]
      : allFabrics;
    return catalogue.filter(
      (f) => (!category || f.category === category) && (!q || f.name.toLowerCase().includes(q))
    );
  }, [allFabrics, query, category, currentPiece]);

  // Decode initial garment silhouettes + selected cloth swatch before fading out skeleton
  const first = useRef({ pieceFabrics, pieces, styles });
  useEffect(() => {
    let alive = true;
    const { pieceFabrics: cloths, pieces: p, styles: s } = first.current;
    const activeKeys = PIECE_ORDER.filter((k) => p[k]);
    const keysToLoad: PieceKey[] = activeKeys.length ? activeKeys : ["jacket"];
    const assets = Promise.race([
      Promise.all([
        ...keysToLoad.map((k) => prepareTexture(cloths[k].image)),
        ...keysToLoad.map((k) => prepareGarment(getGarment(k, s[k]))),
      ]),
      new Promise<void>((resolve) => setTimeout(resolve, 2000)),
    ]);
    assets.then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  // Keep shareable URL in sync without navigation
  const mounted = useRef(false);
  useEffect(() => {
    if (mode === "cms") {
      const params = new URLSearchParams(window.location.search);
      params.set("mode", "cms");
      params.set("section", cmsSection);
      window.history.replaceState(window.history.state, "", `?${params}`);
      return;
    }
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (config.includes("draft-fabric")) return;
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}?${config}`
    );
  }, [config, mode, cmsSection]);

  // Browser unload warning when CMS draft has unsaved changes
  useEffect(() => {
    if (!editing || (!dirty && !outlinePoints.length)) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [editing, dirty, outlinePoints.length]);

  const confirmLeaveDraft = useCallback(async (): Promise<boolean> => {
    if (saving || uploadingPhoto || brushActive) {
      showToast("Finish the current edit before leaving.");
      return false;
    }
    if (!editing || (!dirty && !outlinePoints.length)) {
      setEditing(false);
      setDrawingOutline(false);
      setOutlinePoints([]);
      setLivePreview(false);
      return true;
    }
    setDiscardDialogOpen(true);
    const shouldDiscard = await new Promise<boolean>((resolve) => {
      discardResolverRef.current = resolve;
    });
    setDiscardDialogOpen(false);
    discardResolverRef.current = null;
    if (shouldDiscard) {
      setEditing(false);
      setDirty(false);
      setDrawingOutline(false);
      setOutlinePoints([]);
      setLivePreview(false);
    }
    return shouldDiscard;
  }, [brushActive, dirty, editing, outlinePoints.length, saving, showToast, uploadingPhoto]);

  const handleSwitchMode = useCallback(
    async (nextMode: WorkspaceMode) => {
      if (nextMode === mode) return;
      if (!(await confirmLeaveDraft())) return;
      setMode(nextMode);
    },
    [confirmLeaveDraft, mode]
  );

  const handleSwitchCmsSection = useCallback(
    (nextSection: CmsSection) => {
      if (nextSection === cmsSection) return;
      setCmsSection(nextSection);
    },
    [cmsSection]
  );

  const selectFabric = useCallback(
    (slug: string) => {
      const next = getFabric(slug, allFabrics);
      updateChoice({
        slug: next.slug,
        details: {
          ...details,
          repeatValue: next.repeat ?? details.repeatValue,
          patternAngle: next.rotation ?? details.patternAngle,
        },
      });
      if (mode === "preview" && !studioOnly && !pieces[currentPiece]) {
        setPieces((prev) => ({ ...prev, [currentPiece]: true }));
      }
      if (next.image) void prepareTexture(next.image);
    },
    [allFabrics, updateChoice, details, mode, studioOnly, pieces, currentPiece]
  );

  const handlePickSolidColour = useCallback((hex: string) => {
    selectFabric(makeCustomColourFabric(hex).slug);
  }, [selectFabric]);

  const togglePiece = (k: PieceKey) => {
    const next = { ...pieces, [k]: !pieces[k] };
    setPieces(next);
    setTarget(next[k] ? k : PIECE_ORDER.find((piece) => next[piece]) ?? k);
    if (view !== "ghost") setView("ensemble");
  };

  const selectStyle = useCallback((piece: PieceKey, styleId: string, keepAll = false) => {
    setStyles((prev) => ({ ...prev, [piece]: styleId }));
    setPieces((prev) => (prev[piece] ? prev : { ...prev, [piece]: true }));
    setTarget(piece);
    if (!keepAll) setView(piece);
  }, []);

  const selectStandaloneDesign = useCallback((tmpl: GarmentTemplate) => {
    if (!tmpl.standalone) selectStyle(tmpl.piece, tmpl.id, true);
    setStandaloneDesign(tmpl);
    setView("design");
    void prepareGarment(tmpl);
  }, [selectStyle]);

  const changeDetails = useCallback((patch: Partial<TailoringDetails>) => {
    updateChoice({ details: { ...details, ...patch } });
    if ((patch.buttonFinish || patch.lining) && mode === "preview" && !studioOnly && !pieces[currentPiece]) {
      setPieces((prev) => ({ ...prev, [currentPiece]: true }));
    }
  }, [updateChoice, details, mode, studioOnly, pieces, currentPiece]);

  const replaceFabric = useCallback((from: string, to: string) => {
    setChoices((prev) => mapPieces((k) => prev[k].slug === from ? { ...prev[k], slug: to } : prev[k]));
    setStudioChoice((prev) => prev.slug === from ? { ...prev, slug: to } : prev);
  }, []);

  // ── CMS DESIGN TEMPLATE EDITOR HANDLERS ──
  const snapshot = useCallback((regions: GarmentRegion[]): Snapshot => ({
    regions: cloneRegions(regions), selectedId: selectedRegionId, kind: regionKind,
  }), [regionKind, selectedRegionId]);

  const pushHistory = useCallback(() => {
    if (!draft) return;
    const snap = snapshot(draft.regions);
    setHistory(prev => [...prev.slice(-29), snap]);
    setRedo([]);
    setDesignError("");
  }, [draft, snapshot]);

  const restoreStroke = useCallback((forward: boolean) => {
    const stack = forward ? redo : history;
    const previous = stack.at(-1);
    if (!draft || !previous || saving || brushActive || drawingOutline || livePreview) return;
    const current = snapshot(draft.regions);
    (forward ? setRedo : setHistory)(stack.slice(0, -1));
    (forward ? setHistory : setRedo)(prev => [...prev, current]);
    setDraft({ ...draft, regions: previous.regions });
    setDraftVersion(v => v + 1);
    setSelectedRegionId(previous.selectedId);
    setRegionKind(previous.kind);
    if ((!previous.selectedId && (tool === "erase" || tool === "smart-erase")) ||
        (previous.kind === "exclude" && tool === "smart-paint")) setTool("paint");
    setDirty(true);
    setDesignError("");
  }, [brushActive, draft, drawingOutline, history, livePreview, redo, saving, snapshot, tool]);

  const undoStroke = useCallback(() => restoreStroke(false), [restoreStroke]);
  const redoStroke = useCallback(() => restoreStroke(true), [restoreStroke]);

  const startNewDesign = useCallback(async () => {
    if (!(await confirmLeaveDraft())) return;
    setMode("cms");
    setCmsSection("designs");
    setEditing(true);
    setDraft({
      name: "",
      imageUrl: "",
      width: 0,
      height: 0,
      baseLuminance: 152,
      protectWhite: false,
      piece: "custom",
      regions: [],
    });
    setDraftVersion((v) => v + 1);
    setDirty(false);
    setRegionKind("fabric");
    setSelectedRegionId(null);
    setDrawingOutline(false);
    setOutlinePoints([]);
    setHistory([]);
    setRedo([]);
    setRegionNameInput("");
    setTool("paint");
    setLivePreview(false);
    setDesignError("");
  }, [confirmLeaveDraft]);

  const openEditDesign = useCallback(
    async (tmpl: GarmentTemplate) => {
      if (!(await confirmLeaveDraft())) return;
      try {
        let nextDraft: DraftDesign;
        if (tmpl.builtin) {
          const calibrated =
            typeof tmpl.baseLuminance === "number"
              ? tmpl.baseLuminance
              : (await prepareGarment(tmpl).then((p) => p.calibratedLuminance).catch(() => 130));
          nextDraft = {
            name: tmpl.id === SUIT_STUDIO_SAMPLE.id ? "My classic jacket" : `Custom ${tmpl.name}`,
            silhouette: tmpl.standalone ? undefined : newSilhouette(tmpl.id),
            detail: tmpl.detail,
            imageUrl: tmpl.image,
            width: tmpl.w,
            height: tmpl.h,
            baseLuminance: calibrated,
            protectWhite: tmpl.protectWhite ?? false,
            piece: tmpl.standalone ? "custom" : tmpl.piece,
            regions: cloneRegions(tmpl.regions),
          };
        } else {
          const latest = await studioApi<StudioDesignRecord>(`/api/designs/${tmpl.id}`);
          nextDraft = {
            id: latest.id,
            name: latest.name,
            imageUrl: latest.imageUrl,
            width: latest.width,
            height: latest.height,
            baseLuminance: latest.baseLuminance,
            protectWhite: latest.protectWhite,
            piece: latest.piece ?? "custom",
            silhouette: latest.silhouette,
            detail: latest.detail,
            regions: cloneRegions(latest.regions),
            revision: latest.revision,
          };
        }

        setMode("cms");
        setCmsSection("designs");
        setEditing(true);
        setDraft(nextDraft);
        setDraftVersion((v) => v + 1);
        setDirty(Boolean(tmpl.builtin));
        setHistory([]);
        setRedo([]);
        setRegionNameInput("");
        setDrawingOutline(false);
        setOutlinePoints([]);
        setTool("paint");
        setRegionKind("fabric");
        setSelectedRegionId(nextDraft.regions.find((r) => r.kind === "fabric")?.id ?? null);
        setLivePreview(!!nextDraft.silhouette);
        setDesignError("");
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Could not open template.");
      }
    },
    [confirmLeaveDraft, showToast]
  );

  const handleUseSampleTemplate = useCallback(async () => {
    if (draft?.imageUrl) return;
    const sampleRegions = cloneRegions(SUIT_STUDIO_SAMPLE.regions);
    setEditing(true);
    setDraft((prev) => ({
      name: prev?.name?.trim() || "My classic jacket",
      imageUrl: SUIT_STUDIO_SAMPLE.image,
      width: SUIT_STUDIO_SAMPLE.w,
      height: SUIT_STUDIO_SAMPLE.h,
      baseLuminance: 152,
      protectWhite: true,
      piece: prev?.piece ?? "custom",
      regions: sampleRegions,
    }));
    setDraftVersion((v) => v + 1);
    setDirty(true);
    setHistory([]);
    setRedo([]);
    setRegionNameInput("");
    setDrawingOutline(false);
    setOutlinePoints([]);
    setTool("paint");
    setLivePreview(false);
    setRegionKind("fabric");
    setSelectedRegionId(sampleRegions.find((r) => r.kind === "fabric")?.id ?? null);
    setDesignError("");
  }, [draft?.imageUrl]);

  const handleUploadDesignPhoto = useCallback(
    async (file: File) => {
      if (!draft || draft.silhouette || uploadingPhoto || saving || brushActive || drawingOutline) return;
      if (draft.regions.length && !window.confirm("Replace the photo and clear all marked areas? The saved design stays unchanged until you save.")) return;
      setUploadingPhoto(true);
      try {
        const processed = await processUploadedImage(file);
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                name: prev.name.trim() ? prev.name : file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 90),
                imageUrl: processed.imageUrl,
                width: processed.width,
                height: processed.height,
                protectWhite: false,
                regions: [],
              }
            : null
        );
        setDraftVersion((v) => v + 1);
        setDirty(true);
        setSelectedRegionId(null);
        setDrawingOutline(false);
        setOutlinePoints([]);
        setHistory([]);
        setRedo([]);
        setRegionNameInput("");
        setTool("paint");
        setLivePreview(false);
        setRegionKind("fabric");
        setDesignError("");
      } catch (err: unknown) {
        setDesignError(err instanceof Error ? err.message : "Could not process that photograph.");
      } finally {
        setUploadingPhoto(false);
      }
    },
    [brushActive, draft, drawingOutline, saving, uploadingPhoto]
  );

  const handleCommitRegions = useCallback(
    (nextRegions: GarmentRegion[], nextSelectedId: string | null, clearRegionName?: boolean) => {
      setDraft((prev) => (prev ? { ...prev, regions: cloneRegions(nextRegions) } : null));
      setDraftVersion((v) => v + 1);
      setSelectedRegionId(nextSelectedId);
      const selected = nextRegions.find(r => r.id === nextSelectedId);
      if (selected) setRegionKind(selected.kind);
      if (clearRegionName) setRegionNameInput("");
      setDirty(true);
    },
    []
  );

  const handleChangeTool = useCallback(
    (nextTool: EditorTool) => {
      if (brushActive) return;
      if (drawingOutline) {
        showToast("Finish or cancel the current outline first.");
        return;
      }
      if (nextTool === "erase" && !selectedRegionId) {
        const area = draft?.regions.find(r => r.kind === regionKind);
        if (!area) {
          showToast("Select a marked area before erasing.");
          return;
        }
        setSelectedRegionId(area.id);
        setRegionKind(area.kind);
      }
      setTool(nextTool);
    },
    [brushActive, draft, drawingOutline, regionKind, selectedRegionId, showToast]
  );

  const handleStartOutline = useCallback(() => {
    if (!draft || !photoReady || livePreview) return;
    if (draft.regions.length >= 60) {
      showToast("Use no more than 60 regions in a template.");
      return;
    }
    setTool("outline");
    setDrawingOutline(true);
    setOutlinePoints([]);
    setSelectedRegionId(null);
  }, [draft, livePreview, photoReady, showToast]);

  const handleFinishOutline = useCallback(() => {
    if (!draft || !drawingOutline || outlinePoints.length < 3) {
      showToast("Place at least three points around the region.");
      return;
    }
    let area = 0;
    for (let i = 0; i < outlinePoints.length; i++) {
      const a = outlinePoints[i];
      const b = outlinePoints[(i + 1) % outlinePoints.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    if (Math.abs(area) < 0.00001) {
      showToast("The region needs to cover an area. Add points around the fabric.");
      return;
    }
    pushHistory();
    const defaultPrefix: Record<RegionKind, string> = {
      fabric: "Fabric area",
      lapel: "Lapel",
      exclude: "Keep original",
      button: "Button",
    };
    const newRegion: GarmentRegion = {
      id: crypto.randomUUID(),
      name: regionNameInput.trim() || `${defaultPrefix[regionKind]} ${draft.regions.length + 1}`,
      kind: regionKind,
      rotation: 0,
      points: outlinePoints.map(([x, y]) => [x, y]),
    };
    setDraft((prev) => (prev ? { ...prev, regions: [...prev.regions, newRegion] } : null));
    setDraftVersion((v) => v + 1);
    setSelectedRegionId(newRegion.id);
    setDrawingOutline(false);
    setOutlinePoints([]);
    setRegionNameInput("");
    setDirty(true);
  }, [draft, drawingOutline, outlinePoints, pushHistory, regionKind, regionNameInput, showToast]);

  const handleAutoCalibrate = useCallback(async () => {
    if (!draft || !draft.imageUrl || !photoReady) return;
    try {
      const value = await calibrateTemplateLuminance(draft.imageUrl, draft.regions);
      if (value === null) {
        showToast("Mark a main fabric region before calibrating.");
        return;
      }
      setDraft((prev) => (prev ? { ...prev, baseLuminance: value } : null));
      setDraftVersion((v) => v + 1);
      setDirty(true);
      showToast(`Shading calibrated (${value}) from the marked fabric.`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not calibrate photograph shading.");
    }
  }, [draft, photoReady, showToast]);

  const handleSaveDesign = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!draft || saving || uploadingPhoto) return;
      setDesignError("");

      try {
        const trimmedName = draft.name.trim();
        if (!trimmedName) throw new Error("Enter a design name.");
        if (!draft.imageUrl) throw new Error("Upload a garment photograph first.");
        if (drawingOutline) throw new Error("Finish or cancel the outline before saving.");
        if (brushActive) throw new Error("Finish your brush stroke before saving.");
        if (!draft.regions.some((r) => r.kind === "fabric")) {
          throw new Error("Paint at least one Main fabric area before saving.");
        }
        if (!hasVisibleMainFabricPixels(draft)) {
          throw new Error("Paint a main fabric area before saving; the current fabric selection is empty.");
        }

        setSaving(true);
        const uploadedUrl = draft.silhouette ? draft.imageUrl : await ensureAssetUploaded(draft.imageUrl);
        const payload = {
          name: trimmedName,
          imageUrl: uploadedUrl,
          width: draft.width,
          height: draft.height,
          baseLuminance: draft.baseLuminance,
          protectWhite: draft.protectWhite,
          piece: draft.piece,
          silhouette: draft.silhouette,
          detail: draft.detail,
          regions: draft.regions,
          expectedRevision: draft.revision,
        };

        const savedRecord = await studioApi<StudioDesignRecord>(
          `/api/designs${draft.id ? `/${draft.id}` : ""}`,
          {
            method: draft.id ? "PUT" : "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          }
        );

        invalidateGarmentCache(savedRecord.id);
        const savedTmpl = recordToGarmentTemplate(savedRecord);
        setSavedDesigns(prev => [savedTmpl, ...prev.filter(t => t.id !== savedRecord.id)]);
        setDirty(false);
        setDraft((current) => current ? {
          ...current,
          id: savedRecord.id,
          name: savedRecord.name,
          imageUrl: uploadedUrl,
          revision: savedRecord.revision,
        } : null);
        setDrawingOutline(false);
        setOutlinePoints([]);
        setLivePreview(!!savedTmpl.silhouette);

        if (savedTmpl.standalone) {
          setStandaloneDesign(savedTmpl);
          setView("design");
        } else {
          setStyles((prev) => ({ ...prev, [savedTmpl.piece]: savedTmpl.id }));
          setPieces((prev) => ({ ...prev, [savedTmpl.piece]: true }));
          setView(savedTmpl.piece);
        }

        showToast(savedTmpl.silhouette
          ? savedTmpl.silhouette.listed ? "Saved and listed in Custom Made." : "Saved to Designs in the studio."
          : "Design saved. You can select it in Customer preview.");
      } catch (err: unknown) {
        setDesignError(err instanceof Error ? err.message : "Could not save the design.");
      } finally {
        setSaving(false);
      }
    },
    [brushActive, draft, drawingOutline, saving, showToast, uploadingPhoto]
  );

  const handlePreviewTemplateFromCms = useCallback(
    async (tmpl: GarmentTemplate) => {
      if (!(await confirmLeaveDraft())) return;
      if (tmpl.standalone || tmpl.id === SUIT_STUDIO_SAMPLE.id) {
        setStandaloneDesign(tmpl);
        setView("design");
      } else {
        setStyles((prev) => ({ ...prev, [tmpl.piece]: tmpl.id }));
        setPieces((prev) => ({ ...prev, [tmpl.piece]: true }));
        setView(tmpl.piece);
      }
      studioStage.current?.scrollIntoView({ block: "nearest" });
    },
    [confirmLeaveDraft]
  );

  const handleDeleteDesign = useCallback(
    async (tmpl: GarmentTemplate) => {
      if (tmpl.builtin) return;
      await studioApi(`/api/designs/${tmpl.id}`, {
        method: "DELETE",
        headers: { "If-Match": `"${tmpl.revision}"` },
      });
      invalidateGarmentCache(tmpl.id);
      setSavedDesigns(prev => prev.filter(t => t.id !== tmpl.id));
      setStandaloneDesign(prev => prev.id === tmpl.id ? SUIT_STUDIO_SAMPLE : prev);
      setStyles(prev => mapPieces(key => prev[key] === tmpl.id ? DEFAULT_STYLES[key] : prev[key]));
      showToast(`Deleted “${tmpl.name}”.`);
    },
    [showToast]
  );

  // ── CMS FABRIC SWATCH UPLOADER HANDLERS ──
  const handleChooseFabricFile = useCallback(
    async (file: File) => {
      try {
        const processed = await processUploadedImage(file);
        const cleanName = file.name.replace(/\.[^.]+$/, "") || "Custom fabric";
        const draftInfo: UploadedFabricDraft = {
          name: cleanName,
          imageUrl: processed.imageUrl,
          width: processed.width,
          height: processed.height,
          category: "Saved Swatches",
          priceNpr: 38000,
        };
        const previewFab: Fabric = {
          slug: "draft-fabric",
          id: "draft-fabric",
          name: `${cleanName} (preview)`,
          category: "Saved Swatches",
          hex: processed.avgHex,
          priceNpr: 38000,
          image: processed.imageUrl,
          thumb: processed.imageUrl,
          kind: "upload",
          repeat: details.repeatValue,
          rotation: details.patternAngle,
        };
        setUploadedFabricDraft(draftInfo);
        setDraftPreviewFabric(previewFab);
        updateChoice({ slug: "draft-fabric" });
        setFabricError("");
        void prepareTexture(processed.imageUrl);
        showToast("Swatch loaded. Preview it on the stage, then save it to your catalogue.");
      } catch (err: unknown) {
        setFabricError(err instanceof Error ? err.message : "Could not open fabric swatch.");
      }
    },
    [details.patternAngle, details.repeatValue, showToast, updateChoice]
  );

  const handleChangeUploadedFabricDraft = useCallback((patch: Partial<UploadedFabricDraft>) => {
    setUploadedFabricDraft((prev) => {
      if (!prev) {
        return {
          name: patch.name ?? "",
          imageUrl: patch.imageUrl ?? "",
          width: patch.width ?? 512,
          height: patch.height ?? 512,
          category: patch.category ?? "Saved Swatches",
          priceNpr: patch.priceNpr ?? 38000,
        };
      }
      return { ...prev, ...patch };
    });
    setDraftPreviewFabric((prev) =>
      prev
        ? {
            ...prev,
            ...(patch.name !== undefined ? { name: patch.name || "New fabric" } : {}),
            ...(patch.priceNpr !== undefined ? { priceNpr: patch.priceNpr } : {}),
          }
        : null
    );
  }, []);

  const handleSaveFabric = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (saving) return;
      setFabricError("");

      try {
        if (!uploadedFabricDraft?.imageUrl) {
          throw new Error("Choose a fabric swatch image first.");
        }
        const trimmedName = uploadedFabricDraft.name.trim();
        if (!trimmedName) {
          throw new Error("Enter a fabric name.");
        }
        setSaving(true);
        const uploadedUrl = await ensureAssetUploaded(uploadedFabricDraft.imageUrl);
        const created = await studioApi<StudioFabricRecord>("/api/fabrics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            imageUrl: uploadedUrl,
            repeat: details.repeatValue,
            rotation: details.patternAngle,
            category: "Saved Swatches",
            hex: draftPreviewFabric?.hex || "#4a5568",
            priceNpr: uploadedFabricDraft.priceNpr,
          }),
        });

        await prepareTexture(uploadedUrl);
        setUploadedFabricDraft(null);
        setDraftPreviewFabric(null);
        const refreshed = await refreshCatalogue();
        const savedFab =
          refreshed?.customFabs.find((f) => f.id === created.id) ?? recordToFabric(created);
        replaceFabric("draft-fabric", savedFab.slug);
        showToast("Fabric saved and available across all your designs.");
      } catch (err: unknown) {
        setFabricError(err instanceof Error ? err.message : "Could not save fabric.");
      } finally {
        setSaving(false);
      }
    },
    [details.patternAngle, details.repeatValue, draftPreviewFabric?.hex, refreshCatalogue, replaceFabric, saving, showToast, uploadedFabricDraft]
  );

  const handleDeleteSavedFabric = useCallback(
    async (f: Fabric) => {
      if (!f.id) return;
      try {
        await studioApi(`/api/fabrics/${f.id}`, { method: "DELETE" });
        replaceFabric(f.slug, ALL_BUILTIN_FABRICS[0].slug);
        await refreshCatalogue();
        showToast(`Deleted fabric "${f.name}".`);
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Could not delete fabric.");
      }
    },
    [replaceFabric, refreshCatalogue, showToast]
  );

  // Keyboard shortcuts for CMS editor (Ctrl/Cmd+Z undo, Enter finish outline, Escape cancel outline, Backspace undo point)
  useEffect(() => {
    if (!editing || livePreview || saving || uploadingPhoto || brushActive || discardDialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? "";
      if (/INPUT|TEXTAREA|SELECT/.test(tag) && !(e.target instanceof HTMLInputElement && e.target.type === "range")) return;

      const key = e.key.toLowerCase();
      if (!drawingOutline && (e.ctrlKey || e.metaKey) && (key === "z" || key === "y")) {
        e.preventDefault();
        if (key === "y" || e.shiftKey) redoStroke();
        else undoStroke();
        return;
      }
      if (!drawingOutline && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (key === "b" || key === "e") handleChangeTool(key === "b" ? "paint" : "erase");
        if (key === "[" || key === "]") setBrushSize(size => Math.max(1, Math.min(160, size + (key === "[" ? -4 : 4))));
      }
      if (e.key === "Enter" && drawingOutline) {
        e.preventDefault();
        handleFinishOutline();
        return;
      }
      if (e.key === "Escape" && drawingOutline) {
        e.preventDefault();
        setDrawingOutline(false);
        setOutlinePoints([]);
        return;
      }
      if (
        (e.key === "Backspace" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")) &&
        drawingOutline
      ) {
        e.preventDefault();
        setOutlinePoints((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [brushActive, discardDialogOpen, drawingOutline, editing, handleChangeTool, handleFinishOutline, livePreview, redoStroke, saving, undoStroke, uploadingPhoto]);

  // Fit Advisor integration
  const recommendation = (appliedProfileKey === fitKey ? appliedProfile : null) ?? fitProfiles[fitKey] ?? null;

  const applyFitProfile = useCallback(
    (profile: FitRecommendation) => {
      setAppliedProfile(profile);
      setAppliedProfileKey(fitKey);
      if (has(fitKey)) setFitProfile(fitKey, profile);
      setFitAdvisorOpen(false);
    },
    [fitKey, has, setFitProfile]
  );

  const clearAppliedProfile = useCallback(() => {
    setAppliedProfile(null);
    setAppliedProfileKey(null);
  }, []);

  const currentTemplate = view === "ensemble" || view === "ghost"
    ? savedDesigns[0] ?? SUIT_STUDIO_SAMPLE
    : view === "design" ? standaloneDesign : getGarment(currentPiece, styles[currentPiece], savedDesigns);
  const cmsTemplate = cmsSection === "templates" && !GARMENTS.includes(currentTemplate)
    ? getGarment("jacket") : currentTemplate;
  useEffect(() => {
    if (mode === "cms" && (editing || draft?.imageUrl) && window.matchMedia("(max-width: 767px)").matches) {
      studioStage.current?.scrollIntoView({ block: "start" });
    }
  }, [editing, draft?.imageUrl, mode]);

  return (
    <section
      data-custom-made
      data-owner-studio={mode === "cms" ? "" : undefined}
      aria-label="Custom made suit configurator and Suit Studio atelier"
      aria-busy={!ready}
      className="relative flex min-w-0 flex-col bg-white pt-14 md:h-dvh md:min-h-[22.5rem] md:data-owner-studio:min-h-[36rem]"
    >
      {/* Suit Studio Top Workspace Switcher Bar */}
      <div className="z-30 flex flex-wrap items-center justify-between gap-2 border-b border-ink/12 bg-white px-4 py-2 studio-wide:px-10 studio-wide:py-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-[clamp(1.5rem,2.6vw,2.25rem)] leading-tight text-ink">
            {mode === "cms" ? "Design studio" : "Custom made"}
          </h2>
          <span className="hidden text-[10px] uppercase tracking-[0.2em] text-slate studio-wide:inline">
            {mode === "cms" ? "Designs and fabrics" : "Your cloth. Your silhouette. Your signature."}
          </span>
        </div>

        {mode === "preview" && (
          <button type="button" onClick={() => setFitAdvisorOpen(true)} className="min-h-10 border border-ink/25 px-3 text-sm studio-wide:hidden">
            Fit advisor
          </button>
        )}
        {initialMode === "cms" && (
          <nav aria-label="Suit Studio workspace" className="flex border border-ink/15 bg-ink/[0.03] p-0.5 max-md:w-full max-md:[&>button]:min-h-10 max-md:[&>button]:flex-1 max-md:[&>button]:px-1 max-md:[&>button]:tracking-wider">
            <button
              type="button"
              aria-pressed={mode === "preview"}
              onClick={() => void handleSwitchMode("preview")}
              className={`cursor-pointer px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] transition-colors md:px-4 ${
                mode === "preview" ? "bg-ink text-ivory" : "text-slate hover:text-ink"
              }`}
            >
              Customer preview
            </button>
            <button
              type="button"
              aria-pressed={mode === "cms"}
              onClick={() => void handleSwitchMode("cms")}
              className={`cursor-pointer px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] transition-colors md:px-4 ${
                mode === "cms" ? "bg-ink text-ivory" : "text-slate hover:text-ink"
              }`}
            >
              Store owner CMS
            </button>
          </nav>
        )}

        {mode === "cms" && (
          <div className="hidden items-center gap-2 text-[11px] lg:flex">
            <span
              aria-hidden
              className={`h-1.5 w-1.5 ${
                catalogueStatus === "synced"
                  ? "bg-[#319c72]"
                  : catalogueStatus === "error"
                  ? "bg-[#a14636]"
                  : "bg-gold"
              }`}
            />
            <span className={catalogueStatus === "error" ? "text-[#a14636]" : "text-slate"}>
              {catalogueStatus === "synced"
                ? "Catalogue synced"
                : catalogueStatus === "error"
                ? "Catalogue unavailable"
                : "Connecting catalogue…"}
            </span>
          </div>
        )}
      </div>

      {/* Catalogue error alert banner */}
      {catalogueStatus === "error" && catalogueError && (
        <div
          role="alert"
          className="z-30 flex items-center justify-between gap-4 border-b border-[#ead9c2] bg-[#fff4e8] px-4 py-2 text-[12px] text-[#865323] md:px-7"
        >
          <span>{catalogueError}</span>
          <button
            type="button"
            onClick={() => void refreshCatalogue()}
            className="cursor-pointer font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Split Grid: Left Stage + Compact Right Fabric / CMS Panel */}
      <div className={`min-h-0 flex-1 md:grid md:grid-rows-[minmax(0,1fr)] ${mode === "cms"
        ? "md:grid-cols-[minmax(0,1fr)_minmax(350px,42%)] xl:grid-cols-[minmax(0,1fr)_minmax(480px,38%)]"
        : "md:grid-cols-[minmax(0,1fr)_330px] lg:grid-cols-[minmax(0,1fr)_355px] xl:grid-cols-[minmax(0,1fr)_375px]"}`}>
        <div
          ref={studioStage}
          data-preview={mode === "preview" ? "" : undefined}
          data-editor-stage={mode === "cms" ? "" : undefined}
          onDragOver={editing ? event => event.preventDefault() : undefined}
          onDrop={editing ? event => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file) void handleUploadDesignPhoto(file);
          } : undefined}
          className={`z-10 scroll-mt-14 md:relative md:top-0 md:h-full md:min-h-0 ${
            mode === "cms" ? (editing && draft?.silhouette && livePreview ? "sticky top-14 h-[36svh] min-h-56"
              : editing && draft?.imageUrl ? "relative h-[78svh] min-h-[30rem]" : "relative h-[32svh] min-h-56")
              : ""
          }`}
        >
          <Stage
            gender={gender}
            choices={choices}
            pieceFabrics={pieceFabrics}
            currentPiece={currentPiece}
            onTarget={(piece) => {
              setTarget(piece);
              setActiveStep(1);
            }}
            onStartOutline={handleStartOutline}
            canRedo={redo.length > 0}
            onRedoStroke={redoStroke}
            fabric={fabric}
            pieces={pieces}
            styles={styles}
            details={details}
            view={mode === "cms" ? "design" : view}
            cataloguePreview={mode === "cms"}
            onView={focusView}
            onTogglePiece={togglePiece}
            onSelectStyle={selectStyle}
            reduce={reduce}
            savedDesigns={savedDesigns}
            standaloneDesign={mode === "cms" ? cmsTemplate : standaloneDesign}
            editing={mode === "cms" && editing}
            draft={draft}
            draftVersion={draftVersion}
            tool={tool}
            onToolChange={handleChangeTool}
            brushSize={brushSize}
            onBrushSizeChange={setBrushSize}
            regionKind={regionKind}
            regionNameInput={regionNameInput}
            selectedRegionId={selectedRegionId}
            drawingOutline={drawingOutline}
            outlinePoints={outlinePoints}
            livePreview={livePreview}
            onToggleLivePreview={() => {
              if (drawingOutline) {
                showToast("Finish or cancel your region first.");
                return;
              }
              setLivePreview((v) => !v);
            }}
            historyCount={history.length}
            onUndoStroke={undoStroke}
            onFinishOutline={handleFinishOutline}
            onUndoOutlinePoint={() => setOutlinePoints((prev) => prev.slice(0, -1))}
            onCancelOutline={() => {
              setDrawingOutline(false);
              setOutlinePoints([]);
            }}
            saving={saving || uploadingPhoto}
            brushActive={brushActive}
            onBrushActiveChange={setBrushActive}
            photoReady={photoReady}
            onPhotoReadyChange={setPhotoReady}
            onPushHistory={pushHistory}
            onCommitRegions={handleCommitRegions}
            onAddOutlinePoint={(pt) => setOutlinePoints((prev) => [...prev, pt])}
            onToast={showToast}
            onTriggerUpload={() => designFileInputRef.current?.click()}
          />

          {mode === "preview" && (
            <button
              type="button"
              onClick={() => setFitAdvisorOpen(true)}
              className="absolute bottom-6 right-7 z-20 hidden cursor-pointer items-center gap-3 border border-ink/25 bg-white/90 px-3.5 py-2.5 text-left text-[10px] font-medium uppercase tracking-[0.16em] text-ink backdrop-blur-sm transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold studio-wide:flex"
            >
              <span>Find your starting block</span>
              <span aria-hidden>→</span>
            </button>
          )}
        </div>

        {mode === "preview" ? (
          <Panel
            activeStep={activeStep}
            setActiveStep={(step) => {
              setActiveStep(step);
              if (step === 3) setView("ghost");
              else if (view === "lining" || view === "tie") setView(currentPiece);
            }}
            pieceFabrics={pieceFabrics}
            currentPiece={currentPiece}
            onTarget={setTarget}
            onMatchFabric={() => setChoices((prev) => mapPieces((k) => pieces[k] ? { ...prev[k], slug: fabricSlug } : prev[k]))}
            fabrics={visibleFabrics}
            allCategories={allCategories}
            currentFabric={fabric}
            total={total}
            selected={fabric.slug}
            onSelect={selectFabric}
            onPickSolidColour={handlePickSolidColour}
            gender={gender}
            onGender={setGender}
            query={query}
            setQuery={setQuery}
            category={category}
            setCategory={setCategory}
            pieces={pieces}
            onTogglePiece={togglePiece}
            styles={styles}
            onSelectStyle={(piece, id) => selectStyle(piece, id, view === "ghost" || view === "tie")}
            details={details}
            onChangeDetails={changeDetails}
            view={view}
            onFocusPiece={focusView}
            savedDesigns={savedDesigns}
            standaloneDesign={standaloneDesign}
            onSelectStandaloneDesign={selectStandaloneDesign}
            onOpenCms={() => void handleSwitchMode("cms")}
            onFinish={() => setSheet(true)}
          />
        ) : (
          <StoreOwnerCms
            gender={gender}
            onGender={setGender}
            currentFabric={fabric}
            onChangeColour={handlePickSolidColour}
            livePreview={livePreview}
            onToggleLivePreview={() => setLivePreview(value => !value)}
            section={cmsSection}
            onSectionChange={(s) => void handleSwitchCmsSection(s)}
            editing={editing}
            draft={draft}
            dirty={dirty}
            saving={saving || uploadingPhoto}
            photoReady={photoReady}
            brushActive={brushActive}
            drawingOutline={drawingOutline}
            regionKind={regionKind}
            regionNameInput={regionNameInput}
            selectedRegionId={selectedRegionId}
            designError={designError}
            uploadingPhoto={uploadingPhoto}
            savedDesigns={savedDesigns}
            activeTemplateId={cmsTemplate.id}
            onAddDesign={() => void startNewDesign()}
            onEditDesign={(t) => void openEditDesign(t)}
            onPreviewDesign={(t) => void handlePreviewTemplateFromCms(t)}
            onDeleteDesign={handleDeleteDesign}
            onBackToDesigns={() => void confirmLeaveDraft()}
            onChangeDraft={(patch) => {
              setDesignError("");
              setDraft((prev) => (prev ? { ...prev, ...patch } : null));
              // Fit is applied during rendering. Reuse the prepared photo and masks while dragging.
              if (!patch.silhouette) setDraftVersion((v) => v + 1);
              setDirty(true);
            }}
            onUploadDesignPhoto={(f) => void handleUploadDesignPhoto(f)}
            onUseSampleTemplate={() => void handleUseSampleTemplate()}
            onRegionKindChange={(k) => {
              if (drawingOutline || brushActive) return;
              setRegionKind(k);
              if ((tool === "smart-paint" && k === "exclude") || tool === "erase" || tool === "smart-erase") setTool("paint");
              setSelectedRegionId(draft?.regions.find((r) => r.kind === k)?.id ?? null);
              setRegionNameInput("");
            }}
            onRegionNameInputChange={setRegionNameInput}
            onStartSeparateArea={() => {
              if (brushActive) return;
              setSelectedRegionId(null);
              setTool("paint");
              showToast("Brush on the photograph to create a separate area.");
            }}
            onSelectRegion={(id) => {
              if (drawingOutline) {
                showToast("Finish or cancel the current region first.");
                return;
              }
              setSelectedRegionId(id);
              const reg = draft?.regions.find((r) => r.id === id);
              if (reg) {
                setRegionKind(reg.kind);
                if (tool === "smart-paint" && reg.kind === "exclude") setTool("paint");
              }
            }}
            onChangeSelectedRegionAngle={(angle) => {
              if (!selectedRegionId) return;
              setRedo([]);
              setDraft((prev) =>
                prev
                  ? {
                      ...prev,
                      regions: prev.regions.map((r) =>
                        r.id === selectedRegionId ? { ...r, rotation: angle } : r
                      ),
                    }
                  : null
              );
              setDraftVersion((v) => v + 1);
              setDirty(true);
            }}
            onRemoveSelectedRegion={() => {
              if (!selectedRegionId || !draft) return;
              pushHistory();
              setDraft((prev) =>
                prev
                  ? {
                      ...prev,
                      regions: prev.regions.filter((r) => r.id !== selectedRegionId),
                    }
                  : null
              );
              setDraftVersion((v) => v + 1);
              setSelectedRegionId(null);
              setTool("paint");
              setDirty(true);
            }}
            onAutoCalibrate={() => void handleAutoCalibrate()}
            onSaveDesign={(e) => void handleSaveDesign(e)}
            designFileInputRef={designFileInputRef}
            savedFabrics={savedFabrics}
            uploadedFabricDraft={uploadedFabricDraft}
            fabricError={fabricError}
            details={details}
            onChangeDetails={changeDetails}
            onChooseFabricFile={(f) => void handleChooseFabricFile(f)}
            onChangeUploadedFabricDraft={handleChangeUploadedFabricDraft}
            onPreviewSavedFabric={(f) => {
              selectFabric(f.slug);
              showToast(`Fabric "${f.name}" applied.`);
            }}
            onDeleteSavedFabric={(f) => void handleDeleteSavedFabric(f)}
            onSaveFabric={(e) => void handleSaveFabric(e)}
          />
        )}
      </div>

      {/* Finish Commission Drawer */}
      <FinishSheet
        open={sheet}
        onClose={() => setSheet(false)}
        pieceFabrics={pieceFabrics}
        choices={choices}
        config={config}
        shortlistKey={fitKey}
        pieces={pieces}
        styles={styles}
        gender={gender}
        total={total}
        reduce={reduce}
        recommendation={recommendation}
        onClearAppliedProfile={clearAppliedProfile}
        savedDesigns={savedDesigns}
        activeStandaloneDesign={studioOnly ? standaloneDesign : null}
      />

      {/* Fit Advisor Drawer */}
      <FitAdvisorDrawer
        isOpen={fitAdvisorOpen}
        onClose={() => setFitAdvisorOpen(false)}
        commission={{
          title: fabric.name,
          subtitle: `${fabric.category} · ${genderLabel(gender)}`,
          category: gender === "women" ? "WOMENSWEAR" : "MENSWEAR",
        }}
        onApplyFitProfile={applyFitProfile}
      />

      {/* Suit Studio Unsaved Draft Confirmation Modal */}
      {discardDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-draft-title"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/45 p-4"
        >
          <div className="w-full max-w-md border border-ink/20 bg-white p-6 text-ink shadow-xl">
            <h2 id="discard-draft-title" className="text-[22px] font-light tracking-[-0.01em]">
              Leave this unsaved draft?
            </h2>
            <p className="mt-2 text-[13px] text-slate">
              Your saved catalogue will stay unchanged.
            </p>
            <div className="mt-6 flex flex-col justify-end gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => discardResolverRef.current?.(false)}
                className="cursor-pointer border border-ink/30 bg-white px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-ink hover:border-ink"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => discardResolverRef.current?.(true)}
                className="cursor-pointer bg-ink px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-ivory hover:bg-gold hover:text-ink"
              >
                Discard draft
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suit Studio Live Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed left-1/2 z-[85] w-max max-w-[90vw] -translate-x-1/2 border border-ivory/15 bg-ink px-5 py-3 text-center text-[12px] tracking-[0.02em] text-ivory shadow-lg ${mode === "cms" ? "top-2" : "bottom-20 md:bottom-6"}`}
        >
          {toastMsg}
        </div>
      )}

      <AnimatePresence>{!ready && <Skeleton key="skeleton" reduce={reduce} />}</AnimatePresence>
    </section>
  );
}
