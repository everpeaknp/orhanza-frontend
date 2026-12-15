import type { Metadata } from "next";
import { CustomMade, type WorkspaceMode } from "@/components/custom-made/CustomMade";
import { getFabric, parseGender, parsePieces } from "@/lib/custom-made";
import { parseStyles } from "@/lib/garments";

export const metadata: Metadata = {
  title: "Configure Your Suit — Suit Studio",
  description: "Choose a cloth and silhouettes or manage templates in Suit Studio Store Owner CMS.",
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
};

export default async function ConfigureSuitPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const slug = sp.fabric ? getFabric(sp.fabric).slug : getFabric("").slug;
  const initialMode: WorkspaceMode = sp.mode === "cms" ? "cms" : "preview";

  return (
    <>
      <h1 className="sr-only">Configure Your Suit</h1>
      <CustomMade
        initialFabric={slug}
        initialPieces={parsePieces(sp.pieces)}
        initialGender={parseGender(sp.gender)}
        initialStyles={parseStyles(sp)}
        initialMode={initialMode}
      />
    </>
  );
}
