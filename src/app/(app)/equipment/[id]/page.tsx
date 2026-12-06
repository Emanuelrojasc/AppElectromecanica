import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { EquipmentForm } from "@/components/equipment/equipment-form";
import { NameplateForm } from "@/components/equipment/nameplate-form";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";
import type { ErrorCode } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EQUIPMENT_FIELD_MESSAGES } from "@/lib/validation/equipment";
import { createEquipment, saveAttributes, updateEquipment } from "@/server/equipment/actions";

const copy = defineCopy({
  es: {
    eyebrow: "EQUIPO",
    newTitle: "Nuevo equipo.",
    back: "Volver a equipos",
    duplicate: "Ya existe un equipo con ese código interno.",
    history: "Historial de mantenimiento",
    components: "Componentes",
  },
  en: {
    eyebrow: "EQUIPMENT",
    newTitle: "New equipment.",
    back: "Back to equipment",
    duplicate: "Equipment with that internal code already exists.",
    history: "Maintenance history",
    components: "Components",
  },
});

const FIELDS = [
  "location",
  "equipmentTypeId",
  "status",
  "internalCode",
  "locationDetail",
  "brand",
  "model",
  "serialNumber",
  "installedOn",
  "lastMaintenanceOn",
  "preventiveFrequencyDays",
] as const;
const ERROR_CODES = new Set(["VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN", "INTERNAL"]);

function errorQuery(error: { code: string; fields?: Record<string, string> }): string {
  const query = new URLSearchParams({ error: error.code });
  for (const [field, message] of Object.entries(error.fields ?? {})) {
    query.set(`f.${field}`, message);
  }
  return query.toString();
}

async function saveAction(formData: FormData) {
  "use server";
  const id = String(formData.get("equipmentId") ?? "new");
  const result =
    id === "new" ? await createEquipment(formData) : await updateEquipment(id, formData);
  if (!result.ok) redirect(`/equipment/${id}?${errorQuery(result.error)}`);
  const createdId = (result.data as { id?: string } | undefined)?.id;
  redirect(`/equipment/${createdId ?? id}?saved=1`);
}

async function plateAction(formData: FormData) {
  "use server";
  const id = String(formData.get("equipmentId") ?? "");
  const result = await saveAttributes(id, formData);
  redirect(result.ok ? `/equipment/${id}?plate=1` : `/equipment/${id}?${errorQuery(result.error)}`);
}

export default async function EquipmentDetailPage({
  params,
  searchParams,
}: PageProps<"/equipment/[id]">) {
  const { id } = await params;
  const isNew = id === "new";
  const ctx = await requireInternal(isNew ? "equipment.edit" : "equipment.view");
  if (!isNew && !z.uuid().safeParse(id).success) notFound();
  const canEdit = ctx.can("equipment.edit");
  const c = copy[resolveLocale(await getLocale())];
  const tErrors = await getTranslations("errors");
  const query = await searchParams;
  const orgId = ctx.org?.id ?? "";

  const supabase = await createSupabaseServerClient();
  const [{ data: equipment }, { data: sites }, { data: types }] = await Promise.all([
    isNew
      ? Promise.resolve({ data: null })
      : supabase.from("equipment").select("*").eq("id", id).eq("is_active", true).maybeSingle(),
    supabase
      .from("client_sites")
      .select("id, name, client_id, clients(trade_name)")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("equipment_types")
      .select("id, name")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("name"),
  ]);
  if (!isNew && !equipment) notFound();

  const [{ data: points }, { data: attributes }] = equipment
    ? await Promise.all([
        supabase
          .from("equipment_type_control_points")
          .select("control_point_id, control_points(name, unit)")
          .eq("equipment_type_id", equipment.equipment_type_id)
          .eq("is_nameplate", true)
          .eq("is_active", true),
        supabase
          .from("equipment_attributes")
          .select("control_point_id, value")
          .eq("equipment_id", equipment.id),
      ])
    : [{ data: [] }, { data: [] }];
  const plateValues = new Map((attributes ?? []).map((row) => [row.control_point_id, row.value]));

  const groups = new Map<string, { label: string; options: { value: string; label: string }[] }>();
  for (const site of sites ?? []) {
    const group = groups.get(site.client_id) ?? {
      label: site.clients?.trade_name ?? "",
      options: [],
    };
    group.options.push({ value: `${site.client_id}|${site.id}`, label: site.name });
    groups.set(site.client_id, group);
  }

  const fieldErrors: Record<string, string | undefined> = {};
  for (const name of FIELDS) {
    const message = query[`f.${name}`];
    if (typeof message === "string" && EQUIPMENT_FIELD_MESSAGES.has(message)) {
      fieldErrors[name] = message;
    }
  }
  const error = query.error;
  const errorText =
    error === "CONFLICT"
      ? c.duplicate
      : typeof error === "string" && ERROR_CODES.has(error)
        ? tErrors(error as ErrorCode)
        : undefined;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Link href="/equipment" className="text-sm text-link hover:underline">
          {c.back}
        </Link>
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
          {equipment ? `${equipment.internal_code}.` : c.newTitle}
        </h1>
        {equipment ? (
          <nav className="flex gap-4 text-sm">
            <Link href={`/equipment/${equipment.id}/history`} className="text-link hover:underline">
              {c.history}
            </Link>
            <Link
              href={`/equipment/${equipment.id}/components`}
              className="text-link hover:underline"
            >
              {c.components}
            </Link>
          </nav>
        ) : null}
      </section>

      <EquipmentForm
        action={saveAction}
        equipment={
          equipment
            ? {
                id: equipment.id,
                location: `${equipment.client_id}|${equipment.site_id}`,
                equipmentTypeId: equipment.equipment_type_id,
                status: equipment.status,
                internalCode: equipment.internal_code,
                locationDetail: equipment.location_detail,
                brand: equipment.brand,
                model: equipment.model,
                serialNumber: equipment.serial_number,
                installedOn: equipment.installed_on,
                lastMaintenanceOn: equipment.last_maintenance_on,
                preventiveFrequencyDays: equipment.preventive_frequency_days,
              }
            : null
        }
        siteGroups={[...groups.values()]}
        types={(types ?? []).map((type) => ({ value: type.id, label: type.name }))}
        canEdit={canEdit}
        fieldErrors={fieldErrors}
        saved={query.saved === "1"}
        errorText={errorText}
      />

      {equipment ? (
        <NameplateForm
          action={plateAction}
          equipmentId={equipment.id}
          points={(points ?? []).map((point) => ({
            id: point.control_point_id,
            label: [
              point.control_points?.name,
              point.control_points?.unit && `(${point.control_points.unit})`,
            ]
              .filter(Boolean)
              .join(" "),
            value: plateValues.get(point.control_point_id) ?? "",
          }))}
          canEdit={canEdit}
          saved={query.plate === "1"}
        />
      ) : null}
    </div>
  );
}
