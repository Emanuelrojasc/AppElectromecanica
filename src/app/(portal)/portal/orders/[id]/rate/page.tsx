import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { ComplaintForm } from "@/components/quality/complaint-form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { requireClient } from "@/lib/auth/guards";
import { scoreLabel } from "@/lib/quality/labels";
import type { Result } from "@/lib/result";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fileComplaint, rateService } from "@/server/quality/actions";

const copy = defineCopy({
  es: {
    eyebrow: "CALIFICACIÓN",
    lead: "Cuéntenos cómo fue el servicio. Su opinión nos ayuda a mejorar.",
    score: "Calificación",
    comment: "Comentario (opcional)",
    rate: "Enviar calificación",
    thanks: "Gracias por su calificación.",
    yourScore: "Su calificación",
    failed: "No se pudo guardar. Revise los datos.",
  },
  en: {
    eyebrow: "RATING",
    lead: "Tell us how the service went. Your feedback helps us improve.",
    score: "Rating",
    comment: "Comment (optional)",
    rate: "Submit rating",
    thanks: "Thank you for your rating.",
    yourScore: "Your rating",
    failed: "It could not be saved. Check the data.",
  },
});

const SCORES = [1, 2, 3, 4, 5] as const;
const path = (orderId: string) => `/portal/orders/${orderId}/rate`;
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/** Vuelve a la página con el resultado: ?<ok>=<valor> o ?error=<código>&form=<form>&f.<campo>=<mensaje>. */
function back(orderId: string, form: string, result: Result<unknown>, success: string): never {
  if (result.ok) redirect(`${path(orderId)}?${success}`);
  const query = new URLSearchParams({ error: result.error.code, form, msg: result.error.message });
  for (const [field, message] of Object.entries(result.error.fields ?? {}))
    query.set(`f.${field}`, message);
  redirect(`${path(orderId)}?${query.toString()}`);
}

async function rateAction(orderId: string, formData: FormData) {
  "use server";
  back(
    orderId,
    "rate",
    await rateService(orderId, text(formData, "score"), text(formData, "comment")),
    "rated=1",
  );
}

async function complaintAction(orderId: string, formData: FormData) {
  "use server";
  const result = await fileComplaint(
    orderId,
    text(formData, "category"),
    text(formData, "description"),
  );
  back(
    orderId,
    "complaint",
    result,
    result.ok ? `folio=${encodeURIComponent(result.data.folio)}` : "",
  );
}

// Orden recibida ('accepted') del cliente del usuario; cualquier otra (o de otro cliente, invisible por RLS) → 404.
export default async function RateOrderPage({
  params,
  searchParams,
}: PageProps<"/portal/orders/[id]/rate">) {
  const ctx = await requireClient("ratings.create");
  const locale = resolveLocale(await getLocale());
  const c = copy[locale];
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const query = await searchParams;
  const param = (name: string) => [query[name]].flat()[0];

  const supabase = await createSupabaseServerClient();
  const { data: order } = await supabase
    .from("work_orders")
    .select("id, number, status")
    .eq("id", id)
    .maybeSingle();
  if (order?.status !== "accepted") notFound();
  const { data: rating } = await supabase
    .from("service_ratings")
    .select("score, comment")
    .eq("work_order_id", order.id)
    .eq("client_user_id", ctx.profile.id)
    .maybeSingle();

  const form = param("form");
  const fieldError = (name: string, formName: string) =>
    form === formName ? param(`f.${name}`) : undefined;
  const formError = (formName: string) =>
    form === formName && !Object.keys(query).some((key) => key.startsWith("f."))
      ? (param("msg") ?? c.failed)
      : undefined;
  const folio = param("folio");
  const area = "rounded-lg border border-border bg-surface p-3 text-sm text-fg";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-fg-muted">{c.eyebrow}</p>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-fg lg:text-[2rem]">
          {order.number}.
        </h1>
        <p className="max-w-prose text-base text-fg-muted">{c.lead}</p>
      </section>

      {rating ? (
        <section className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
          <p role="status" className="text-sm font-semibold text-success">
            {c.thanks}
          </p>
          <p className="text-sm text-fg">
            {c.yourScore}: {scoreLabel[rating.score as keyof typeof scoreLabel][locale]}
          </p>
          {rating.comment ? <p className="text-sm text-fg-muted">{rating.comment}</p> : null}
        </section>
      ) : (
        <form
          action={rateAction.bind(null, order.id)}
          aria-label={c.rate}
          className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4"
        >
          <fieldset
            className="flex flex-col gap-2"
            aria-invalid={fieldError("score", "rate") ? true : undefined}
            aria-describedby={fieldError("score", "rate") ? "score-error" : undefined}
          >
            <legend className="mb-2 text-sm font-semibold text-fg">{c.score}</legend>
            <div className="flex flex-wrap gap-2">
              {SCORES.map((score) => (
                <label
                  key={score}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-fg has-[:checked]:border-accent"
                >
                  <input
                    type="radio"
                    name="score"
                    value={score}
                    required
                    className="size-5 accent-accent"
                  />
                  {scoreLabel[score][locale]}
                </label>
              ))}
            </div>
            {fieldError("score", "rate") ? (
              <p id="score-error" className="text-sm text-destructive">
                {fieldError("score", "rate")}
              </p>
            ) : null}
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label htmlFor="rate-comment">{c.comment}</Label>
            <textarea id="rate-comment" name="comment" rows={3} maxLength={1000} className={area} />
          </div>
          {formError("rate") ? (
            <p role="alert" className="text-sm text-destructive">
              {formError("rate")}
            </p>
          ) : null}
          <Button
            type="submit"
            className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {c.rate}
          </Button>
        </form>
      )}

      <ComplaintForm
        locale={locale}
        action={complaintAction.bind(null, order.id)}
        folio={folio}
        fieldError={(name) => fieldError(name, "complaint")}
        formError={formError("complaint")}
      />
    </div>
  );
}
