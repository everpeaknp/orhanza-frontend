import type { Metadata } from "next";
import { CustomMade, type WorkspaceMode } from "@/components/custom-made/CustomMade";
import { parseChoices, parseGender, parsePieces, type ChoiceParams } from "@/lib/custom-made";
import { parseStyles } from "@/lib/garments";

export const metadata: Metadata = {
  title: "Configure Your Suit — Suit Studio",
  description: "Choose a cloth and silhouettes or manage templates in Suit Studio Store Owner CMS.",
  alternates: { canonical: "/custom-made" },
};

type SearchParams = ChoiceParams & {
  pieces?: string;
  gender?: string;
  jacket?: string;
  trousers?: string;
  waistcoat?: string;
  shirt?: string;
  mode?: string;
  section?: string;
};

export default async function ConfigureSuitPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const initialMode: WorkspaceMode = sp.mode === "cms" ? "cms" : "preview";

  return (
    <>
      <h1 className="sr-only">Configure Your Suit</h1>
      <CustomMade
        initialChoices={parseChoices(sp)}
        initialPieces={parsePieces(sp.pieces)}
        initialGender={parseGender(sp.gender)}
        initialStyles={parseStyles(sp)}
        initialMode={initialMode}
        initialCmsSection={sp.section === "templates" || sp.section === "fabrics" ? sp.section : "designs"}
      />
    </>
  );
}
