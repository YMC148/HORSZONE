import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/session";
import { DOCUMENT_RULES, requiredDocumentTypes } from "@/lib/domain/documents";
import type { DocumentType } from "@/lib/domain/labels";
import { PageTitle } from "@/components/ui";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Ajouter un justificatif" };

export default async function AddDocumentPage({ searchParams }: PageProps<"/compte/justificatifs">) {
  const viewer = await requireMember();
  const { type } = await searchParams;
  const allowed = requiredDocumentTypes(viewer.company.type);
  if (typeof type !== "string" || !allowed.includes(type as DocumentType)) notFound();
  const docType = type as DocumentType;
  const rule = DOCUMENT_RULES[docType];

  return (
    <div>
      <PageTitle sub={rule.help}>{rule.label}</PageTitle>
      <UploadForm companyId={viewer.company.id} type={docType} dateMode={rule.dateMode} />
    </div>
  );
}
