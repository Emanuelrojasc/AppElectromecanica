import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { AddStepForm } from "@/components/safety/add-step-form";
import { ExampleBanner } from "@/components/safety/example-banner";
import { VersionSteps } from "@/components/safety/version-steps";
import { VersionToolbar } from "@/components/safety/version-toolbar";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { safetyEnumLabels } from "@/lib/safety/labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SAFETY_FIELD_MESSAGES } from "@/lib/validation/safety";
import { addSafetyStep, approveVersion, createVersion } from "@/server/safety/actions";

const copy = defineCopy({
  es: {
    back: "Volver a procedimientos",
    eyebrow: "PROCEDIMIENTO DE SEGURIDAD",
    allTypes: "Todos los tipos",
    version: "Versión",
    statuses: { draft: "Borrador", approved: "Aprobada", retired: "Retirada" },
    approvedBy: "Aprobada por",
    approve: "Aprobar versión",
    createVersion: "Crear versión",
    openDraft: "Abrir borrador",
    versions: "Versiones",
    forbidden: "Solo una persona con permiso de aprobación puede aprobar procedimientos.",
    immutable: "Esta versión ya no es un borrador. Cree una versión nueva para cambiarla.",
    banner: {
      text: "EJEMPLO – NO APROBADO. Este procedimiento es una referencia; la empresa debe revisarlo y aprobar su propia versión.",
      notUsable: "No se puede usar en órdenes.",
    },
    risks: "Riesgos declarados",
    noRisks: "No hay riesgos declarados.",
    steps: "Pasos",
    noSteps: "Esta versión no tiene pasos.",
    step: "Paso",
    critical: "Crítico",
    evidence: "Requiere evidencia",
    response: "Respuesta",
    addTitle: "Agregar paso",
    kind: "Tipo de paso",
    instruction: "Instrucción",
  },
  en: {
    back: "Back to procedures",
    eyebrow: "SAFETY PROCEDURE",
    allTypes: "All types",
    version: "Version",
    statuses: { draft: "Draft", approved: "Approved", retired: "Retired" },
    approvedBy: "Approved by",
    approve: "Approve version",
    createVersion: "Create version",
    openDraft: "Open draft",
    versions: "Versions",
    forbidden: "Only a person with approval permission can approve procedures.",
    immutable: "This version is no longer a draft. Create a new version to change it.",
    banner: {
      text: "EXAMPLE – NOT APPROVED. This procedure is a reference; the company must review it and approve its own version.",
      notUsable: "It cannot be used in orders.",
    },
    risks: "Declared risks",
    noRisks: "There are no declared risks.",
    steps: "Steps",
    noSteps: "This version has no steps.",
    step: "Step",
    critical: "Critical",
    evidence: "Requires evidence",
    response: "Response",
    addTitle: "Add step",
    kind: "Step type",
    instruction: "Instruction",
  },
});

const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "INTERNAL"]);

async function approveAction(formData: FormData) {
  "use server";
  const id = String(formData.get("versionId") ?? "");
  const result = await approveVersion(id);
  redirect(
    result.ok ? `/catalog/safety/${id}` : `/catalog/safety/${id}?error=${result.error.code}`,
  );
}

async function createVersionAction(formData: FormData) {
  "use server";
  const templateId = String(formData.get("templateId") ?? "");
  const from = String(formData.get("versionId") ?? "");
  const result = await createVersion(templateId);
  redirect(
    result.ok
      ? `/catalog/safety/${result.data.versionId}`
      : `/catalog/safety/${from}?error=${result.error.code}`,
  );
}

export default async function SafetyVersionPage({
  params,
  searchParams,
}: PageProps<"/catalog/safety/[id]">) {
  const { id } = await params;
  const ctx = await requireInternal("templates.edit");
  if (!z.uuid().safeParse(id).success) notFound();
  const locale = resolveLocale(await getLocale());
  const c = { ...copy[locale], ...safetyEnumLabels[locale] };
  const tErrors = await getTranslations("errors");
  const query = await searchParams;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const { data: version } = await supabase
    .from("safety_procedure_versions")
    .select(
      "id, template_id, version, status, is_example, declared_risks, approved_by, approved_at, safety_procedure_templates(name, equipment_types(name))",
    )
    .eq("id", id)
    .eq("organization_id", orgId)
    .eq("is_active", true)
    .maybeSingle();
  if (!version) notFound();

  const [{ data: steps }, { data: siblings }, { data: org }, { data: approver }] =
    await Promise.all([
      supabase
        .from("safety_procedure_steps")
        .select("position, kind, instruction, requires_evidence, is_critical, response_type")
        .eq("version_id", id)
        .eq("is_active", true)
        .order("position"),
      supabase
        .from("safety_procedure_versions")
        .select("id, version, status")
        .eq("template_id", version.template_id)
        .eq("is_active", true)
        .order("version"),
      supabase.from("organizations").select("allow_example_procedures").eq("id", orgId).single(),
      version.approved_by
        ? supabase.from("profiles").select("full_name").eq("id", version.approved_by).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const draft = (siblings ?? []).find((v) => v.status === "draft");
  const isDraft = version.status === "draft";
  const error = query.error;
  const errorText =
    error === "FORBIDDEN"
      ? c.forbidden
      : error === "CONFLICT"
        ? c.immutable
        : typeof error === "string" && ERROR_CODES.has(error)
          ? tErrors(error as ErrorCode)
          : undefined;
  const instructionError = query["f.instruction"];
  const approvedAt = version.approved_at
    ? new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CR", {
        dateStyle: "medium",
        timeZone: "America/Costa_Rica",
      }).format(new Date(version.approved_at))
    : "";

  async function addStepAction(formData: FormData) {
    "use server";
    const result = await addSafetyStep(id, formData);
    if (result.ok) redirect(`/catalog/safety/${id}`);
    const params = new URLSearchParams({ error: result.error.code });
    for (const [field, message] of Object.entries(result.error.fields ?? {})) {
      params.set(`f.${field}`, message);
    }
    redirect(`/catalog/safety/${id}?${params.toString()}`);
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href="/catalog/safety" className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">
          {c.eyebrow} · {version.safety_procedure_templates?.equipment_types?.name ?? c.allTypes}
        </p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
          {version.safety_procedure_templates?.name}.
        </h1>
        {version.is_example ? (
          <ExampleBanner labels={c.banner} usable={org?.allow_example_procedures ?? false} />
        ) : null}
        <VersionToolbar
          labels={c}
          version={{
            id: version.id,
            templateId: version.template_id,
            version: version.version,
            status: version.status,
          }}
          approval={approver ? { name: approver.full_name, date: approvedAt } : undefined}
          canApprove={ctx.can("safety.approve")}
          draftId={draft?.id}
          siblings={siblings ?? []}
          approveAction={approveAction}
          createVersionAction={createVersionAction}
        />
        {errorText ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
      </section>

      <VersionSteps
        risks={version.declared_risks}
        steps={(steps ?? []).map((s) => ({
          position: s.position,
          kind: s.kind,
          instruction: s.instruction,
          requiresEvidence: s.requires_evidence,
          isCritical: s.is_critical,
          responseType: s.response_type,
        }))}
        labels={c}
      />

      {isDraft ? (
        <AddStepForm
          labels={{ ...c, title: c.addTitle, add: c.addTitle }}
          action={addStepAction}
          instructionError={
            typeof instructionError === "string" && SAFETY_FIELD_MESSAGES.has(instructionError)
              ? instructionError
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
