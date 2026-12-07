import { getLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";

type Option = { id: string; label: string };

type EquipmentTypeCardProps = {
  type: { id: string; name: string; code: string };
  /** Puntos asociados al tipo (id = id de la asociación). */
  links: (Option & { isNameplate: boolean })[];
  /** Puntos de la organización que aún no están en el tipo. */
  available: Option[];
  canEdit: boolean;
  linkAction: (formData: FormData) => Promise<void>;
  unlinkAction: (formData: FormData) => Promise<void>;
};

const copy = defineCopy({
  es: {
    points: "Puntos de control",
    noPoints: "Este tipo no tiene puntos de control.",
    nameplate: "Dato de placa",
    remove: "Quitar",
    point: "Punto de control",
    add: "Agregar punto",
  },
  en: {
    points: "Control points",
    noPoints: "This type has no control points.",
    nameplate: "Nameplate data",
    remove: "Remove",
    point: "Control point",
    add: "Add point",
  },
});

/** Un tipo de equipo con sus puntos de control; con templates.edit permite agregar y quitar puntos. */
export async function EquipmentTypeCard({
  type,
  links,
  available,
  canEdit,
  linkAction,
  unlinkAction,
}: EquipmentTypeCardProps) {
  const c = copy[resolveLocale(await getLocale())];
  return (
    <section
      aria-labelledby={`type-${type.id}`}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
    >
      <h2 id={`type-${type.id}`} className="text-base font-bold text-fg">
        {type.name} <code className="text-xs font-normal text-fg-muted">{type.code}</code>
      </h2>
      {links.length === 0 ? (
        <p className="text-sm text-fg-muted">{c.noPoints}</p>
      ) : (
        <ul aria-label={c.points} className="flex flex-col gap-2 text-sm">
          {links.map((link) => (
            <li key={link.id} className="flex min-h-11 items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-fg">
                {link.label}
                {link.isNameplate ? <Badge variant="secondary">{c.nameplate}</Badge> : null}
              </span>
              {canEdit ? (
                <form action={unlinkAction}>
                  <input type="hidden" name="linkId" value={link.id} />
                  <Button type="submit" variant="outline" className="h-11">
                    {c.remove}
                  </Button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canEdit && available.length > 0 ? (
        <form action={linkAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="equipmentTypeId" value={type.id} />
          <div className="flex flex-col gap-2">
            <Label htmlFor={`point-${type.id}`}>{c.point}</Label>
            <select
              id={`point-${type.id}`}
              name="controlPointId"
              className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
            >
              {available.map((point) => (
                <option key={point.id} value={point.id}>
                  {point.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-h-11 items-center gap-2">
            <input
              id={`plate-${type.id}`}
              name="isNameplate"
              type="checkbox"
              className="size-4 accent-primary"
            />
            <Label htmlFor={`plate-${type.id}`} className="font-normal">
              {c.nameplate}
            </Label>
          </div>
          <Button type="submit" variant="outline" className="h-11">
            {c.add}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
