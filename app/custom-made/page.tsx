import type { Metadata } from "next";
import { CustomMade, type WorkspaceMode } from "@/components/custom-made/CustomMade";
import { getFabric, parseGender, parsePieces } from "@/lib/custom-made";
import { parseStyles } from "@/lib/garments";

export const metadata: Metadata = {
  title: "Custom Made — Suit Studio & Made-to-Measure Configurator",
  description:
    "Create photographic garment templates, mark fabric regions in Store Owner CMS, and explore made-to-measure cloths and silhouettes.",
  alternates: { canonical: "/custom-made" },
};

type SearchParams = {
  fabric?: string;
  pieces?: string;
  gender?: string;
  jacket?: string;
  trousers?: string;
  waistcoat?: string;
  shirt?: string;
  mode?: string;
  section?: string;
};

export default async function CustomMadePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const slug = sp.fabric ? getFabric(sp.fabric).slug : getFabric("").slug;
  const initialMode: WorkspaceMode = sp.mode === "cms" ? "cms" : "preview";

  return (
    <>
      <h1 className="sr-only">Custom Made Suit Configurator &amp; Suit Studio</h1>
      <CustomMade
        initialFabric={slug}
        initialPieces={parsePieces(sp.pieces)}
        initialGender={parseGender(sp.gender)}
        initialStyles={parseStyles(sp)}
        initialMode={initialMode}
        initialCmsSection={sp.section === "fabrics" ? "fabrics" : "designs"}
      />
    </>
  );
}
