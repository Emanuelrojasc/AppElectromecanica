import { getLocale } from "next-intl/server";
import { ImportForm, type ImportFormLabels } from "@/components/imports/import-form";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireInternal } from "@/lib/auth/guards";

const copy = defineCopy({
  es: {
    eyebrow: "IMPORTACIÓN",
    title: "Importar datos.",
    lead: "Descargue la plantilla, complétela y valide el archivo antes de importar. Si una fila tiene errores, no se importa nada.",
    form: {
      entity: "Qué desea importar",
      file: "Archivo (.xlsx o .csv)",
      validate: "Validar",
      import: "Importar",
      templateXlsx: "Descargar plantilla .xlsx",
      templateCsv: "Descargar plantilla .csv",
      entities: {
        clients: "Clientes",
        sites: "Sedes",
        contacts: "Contactos",
        equipment: "Equipos",
      },
      valid: "El archivo no tiene errores: {n} filas listas para importar.",
      imported: "Se importaron {n} filas.",
      errorsTitle: "Errores del archivo",
      headerRow: "Encabezados",
      row: "Fila",
      column: "Columna",
      message: "Error",
      unexpected: "Ocurrió un error inesperado. Intente de nuevo.",
    } satisfies ImportFormLabels,
  },
  en: {
    eyebrow: "IMPORT",
    title: "Import data.",
    lead: "Download the template, fill it in and validate the file before importing. If any row has errors, nothing is imported.",
    form: {
      entity: "What to import",
      file: "File (.xlsx or .csv)",
      validate: "Validate",
      import: "Import",
      templateXlsx: "Download .xlsx template",
      templateCsv: "Download .csv template",
      entities: {
        clients: "Clients",
        sites: "Sites",
        contacts: "Contacts",
        equipment: "Equipment",
      },
      valid: "The file has no errors: {n} rows ready to import.",
      imported: "{n} rows were imported.",
      errorsTitle: "File errors",
      headerRow: "Headers",
      row: "Row",
      column: "Column",
      message: "Error",
      unexpected: "Something went wrong. Try again.",
    },
  },
});

export default async function ImportsPage() {
  await requireInternal("imports.run");
  const c = copy[resolveLocale(await getLocale())];
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">{c.title}</h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>
      <ImportForm labels={c.form} />
    </div>
  );
}
