import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { StepEditor, type StepEditorLabels } from "@/components/templates/step-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publishTemplate, saveSteps } from "@/server/templates/actions";

const copy = defineCopy({
  es: {
    back: "Volver a plantillas",
    eyebrow: "PLANTILLA",
    version: "Versión",
    active: "Activa",
    draft: "Borrador",
    retired: "Retirada",
    publish: "Publicar",
    createDraft: "Crear borrador",
    published: "Esta versión ya está publicada. Cree un borrador para editarla.",
    editor: {
      title: "Pasos",
      step: "Paso",
      controlPoint: "Punto de control",
      instruction: "Instrucción",
      required: "Obligatorio",
      photo: "Requiere foto",
      up: "Subir",
      down: "Bajar",
      remove: "Quitar",
      add: "Agregar paso",
      save: "Guardar pasos",
      saved: "Pasos guardados.",
      empty: "Esta versión no tiene pasos.",
      readOnly: "Solo lectura: las versiones publicadas no se editan.",
    } satisfies StepEditorLabels,
  },
  en: {
    back: "Back to templates",
    eyebrow: "TEMPLATE",
    version: "Version",
    active: "Active",
    draft: "Draft",
    retired: "Retired",
    publish: "Publish",
    createDraft: "Create draft",
    published: "This version is already published. Create a draft to edit it.",
    editor: {
      title: "Steps",
      step: "Step",
      controlPoint: "Control point",
      instruction: "Instruction",
      required: "Required",
      photo: "Requires photo",
      up: "Move up",
      down: "Move down",
      remove: "Remove",
      add: "Add step",
      save: "Save steps",
      saved: "Steps saved.",
      empty: "This version has no steps.",
      readOnly: "Read only: published versions are not edited.",
    },
  },
});

const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);
const STATUS_VARIANT = { active: "secondary", draft: "outline", retired: "outline" } as const;

async function publishAction(formData: FormData) {
  "use server";
  const id = String(formData.get("templateId") ?? "");
  const result = await publishTemplate(id);
  redirect(
    result.ok
      ? `/catalog/templates/${result.data.id}`
      : `/catalog/templates/${id}?error=${result.error.code}`,
  );
}

export default async function TemplatePage({
  params,
  searchParams,
}: PageProps<"/catalog/templates/[id]">) {
  const { id } = await params;
  const ctx = await requireInternal("templates.edit");
  if (!z.uuid().safeParse(id).success) notFound();
  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;

  const supabase = await createSupabaseServerClient();
  const [{ data: template }, { data: steps }, { data: points }] = await Promise.all([
    supabase
      .from("maintenance_templates")
      .select("id, name, version, status, equipment_types(name)")
      .eq("id", id)
      .eq("organization_id", ctx.org?.id ?? "")
      .eq("is_active", true)
      .maybeSingle(),
    supabase
      .from("maintenance_template_steps")
      .select("control_point_id, instruction, is_required, requires_photo")
      .eq("template_id", id)
      .eq("is_active", true)
      .order("position"),
    supabase
      .from("control_points")
      .select("id, name, unit")
      .eq("organization_id", ctx.org?.id ?? "")
      .eq("is_active", true)
      .order("name"),
  ]);
  if (!template) notFound();

  const error = query.error;
  const errorText =
    error === "CONFLICT"
      ? c.published
      : typeof error === "string" && ERROR_CODES.has(error)
        ? tErrors(error as ErrorCode)
        : undefined;
  const editable = template.status === "draft";

  async function saveAction(
    next: {
      controlPointId: string;
      instruction: string;
      isRequired: boolean;
      requiresPhoto: boolean;
    }[],
  ) {
    "use server";
    return saveSteps(id, next);
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href="/catalog/templates" className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">
          {c.eyebrow} · {template.equipment_types?.name}
        </p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
          {template.name}.
        </h1>
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-sm text-fg-muted tabular-nums">
            {c.version} {template.version}
          </span>
          <Badge variant={STATUS_VARIANT[template.status]}>{c[template.status]}</Badge>
          {template.status !== "retired" ? (
            <form action={publishAction}>
              <input type="hidden" name="templateId" value={template.id} />
              <Button
                type="submit"
                className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
              >
                {editable ? c.publish : c.createDraft}
              </Button>
            </form>
          ) : null}
        </div>
        {errorText ? (
          <p role="alert" className="text-sm text-destructive">
            {errorText}
          </p>
        ) : null}
      </section>

      <StepEditor
        key={template.id}
        steps={(steps ?? []).map((step) => ({
          controlPointId: step.control_point_id,
          instruction: step.instruction,
          isRequired: step.is_required,
          requiresPhoto: step.requires_photo,
        }))}
        controlPoints={(points ?? []).map((p) => ({
          id: p.id,
          label: p.unit ? `${p.name} (${p.unit})` : p.name,
        }))}
        editable={editable}
        labels={c.editor}
        action={saveAction}
      />
    </div>
  );
}
