import { getLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";

type NameplatePoint = { id: string; label: string; value: string };

type NameplateFormProps = {
  action: (formData: FormData) => Promise<void>;
  equipmentId: string;
  /** Puntos de control `is_nameplate` del tipo del equipo, con su valor actual. */
  points: NameplatePoint[];
  canEdit: boolean;
  saved: boolean;
};

const copy = defineCopy({
  es: {
    title: "Datos de placa",
    empty: "Este tipo de equipo no tiene datos de placa.",
    save: "Guardar datos de placa",
    saved: "Datos de placa guardados.",
  },
  en: {
    title: "Nameplate data",
    empty: "This equipment type has no nameplate data.",
    save: "Save nameplate data",
    saved: "Nameplate data saved.",
  },
});

/** Sección "Datos de placa" de la ficha del equipo; editable solo con equipment.edit. */
export async function NameplateForm({
  action,
  equipmentId,
  points,
  canEdit,
  saved,
}: NameplateFormProps) {
  const c = copy[resolveLocale(await getLocale())];
  return (
    <section aria-labelledby="nameplate-heading" className="flex max-w-3xl flex-col gap-4">
      <h2 id="nameplate-heading" className="text-lg font-bold text-fg">
        {c.title}
      </h2>
      {saved ? (
        <p role="status" className="text-sm text-success">
          {c.saved}
        </p>
      ) : null}
      {points.length === 0 ? (
        <p className="text-sm text-fg-muted">{c.empty}</p>
      ) : (
        <form
          action={action}
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-6"
        >
          <input type="hidden" name="equipmentId" value={equipmentId} />
          <fieldset disabled={!canEdit} className="grid gap-4 md:grid-cols-2">
            {points.map((point) => (
              <div key={point.id} className="flex flex-col gap-2">
                <Label htmlFor={`cp-${point.id}`}>{point.label}</Label>
                <Input
                  id={`cp-${point.id}`}
                  name={`cp.${point.id}`}
                  defaultValue={point.value}
                  className="h-11"
                />
              </div>
            ))}
          </fieldset>
          {canEdit ? (
            <Button
              type="submit"
              className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
            >
              {c.save}
            </Button>
          ) : null}
        </form>
      )}
    </section>
  );
}
