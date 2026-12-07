import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, type Locale } from "@/i18n/locale";
import { complaintCategoryLabel } from "@/lib/quality/labels";
import { COMPLAINT_CATEGORIES } from "@/lib/validation/quality";

const copy = defineCopy({
  es: {
    problemTitle: "¿Tuvo un problema?",
    problemLead: "Presente un reclamo y le daremos seguimiento.",
    category: "Categoría",
    chooseCategory: "Elija la categoría",
    description: "Descripción",
    file: "Presentar reclamo",
    filed: "Reclamo registrado con el folio",
  },
  en: {
    problemTitle: "Did you have a problem?",
    problemLead: "File a complaint and we will follow up.",
    category: "Category",
    chooseCategory: "Choose the category",
    description: "Description",
    file: "File complaint",
    filed: "Complaint recorded with folio",
  },
});

type ComplaintFormProps = {
  locale: Locale;
  action: (formData: FormData) => Promise<void>;
  folio?: string;
  fieldError: (name: string) => string | undefined;
  formError?: string;
};

/** Sección "¿Tuvo un problema?" del portal: reclamo con categoría y descripción (fileComplaint). */
export function ComplaintForm({
  locale,
  action,
  folio,
  fieldError,
  formError,
}: ComplaintFormProps) {
  const c = copy[locale];
  return (
    <section aria-labelledby="problem-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="problem-title" className="text-lg font-bold text-fg">
          {c.problemTitle}
        </h2>
        <p className="text-sm text-fg-muted">{c.problemLead}</p>
      </div>
      {folio ? (
        <p role="status" className="text-sm font-semibold text-success">
          {c.filed} <span className="tabular-nums">{folio}</span>.
        </p>
      ) : null}
      <form
        action={action}
        aria-label={c.file}
        className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4"
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="complaint-category">{c.category}</Label>
          <select
            id="complaint-category"
            name="category"
            defaultValue=""
            required
            aria-invalid={fieldError("category") ? true : undefined}
            aria-describedby={fieldError("category") ? "complaint-category-error" : undefined}
            className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
          >
            <option value="" disabled>
              {c.chooseCategory}
            </option>
            {COMPLAINT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {complaintCategoryLabel[category][locale]}
              </option>
            ))}
          </select>
          {fieldError("category") ? (
            <p id="complaint-category-error" className="text-sm text-destructive">
              {fieldError("category")}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="complaint-description">{c.description}</Label>
          <textarea
            id="complaint-description"
            name="description"
            rows={4}
            maxLength={4000}
            aria-invalid={fieldError("description") ? true : undefined}
            aria-describedby={fieldError("description") ? "complaint-description-error" : undefined}
            className="rounded-lg border border-border bg-surface p-3 text-sm text-fg"
          />
          {fieldError("description") ? (
            <p id="complaint-description-error" className="text-sm text-destructive">
              {fieldError("description")}
            </p>
          ) : null}
        </div>
        {formError ? (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        ) : null}
        <Button type="submit" variant="outline" className="h-11 w-fit px-6">
          {c.file}
        </Button>
      </form>
    </section>
  );
}
