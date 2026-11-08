import { Banner } from "@/components/ui";

export async function Flash({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (typeof sp.ok === "string") return <Banner tone="ok" title={sp.ok} />;
  if (typeof sp.erreur === "string") return <Banner tone="bad" title={sp.erreur} />;
  return null;
}
