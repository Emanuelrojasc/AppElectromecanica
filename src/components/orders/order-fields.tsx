import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ORDER_PRIORITIES, type OrderPriority } from "@/lib/validation/orders";

export type OrderFieldsLabels = {
  kind: string;
  preventive: string;
  corrective: string;
  priority: string;
  priorities: Record<OrderPriority, string>;
  scheduledAt: string;
  reason: string;
  reasonHint: string;
};

type OrderFieldsProps = {
  labels: OrderFieldsLabels;
  kind: "preventive" | "corrective";
  canPreventive: boolean;
  canCorrective: boolean;
  errors: { reason?: string; scheduledAt?: string };
};

/** Tipo, prioridad, fecha programada y motivo de la orden. */
export function OrderFields({
  labels,
  kind,
  canPreventive,
  canCorrective,
  errors,
}: OrderFieldsProps) {
  const kinds = [
    canPreventive ? ("preventive" as const) : null,
    canCorrective ? ("corrective" as const) : null,
  ].filter((k) => k !== null);
  const invalid = (name: "reason" | "scheduledAt") =>
    errors[name] ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {};

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-fg">{labels.kind}</legend>
        <div className="flex flex-wrap gap-4">
          {kinds.map((k) => (
            <div key={k} className="flex min-h-11 items-center gap-2">
              <input
                id={`kind-${k}`}
                type="radio"
                name="kind"
                value={k}
                defaultChecked={k === kind}
                className="size-5 accent-primary"
              />
              <Label htmlFor={`kind-${k}`} className="font-normal">
                {labels[k]}
              </Label>
            </div>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="order-priority">{labels.priority}</Label>
          <select
            id="order-priority"
            name="priority"
            defaultValue="medium"
            className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
          >
            {ORDER_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {labels.priorities[p]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="order-scheduled">{labels.scheduledAt}</Label>
          <Input
            id="order-scheduled"
            name="scheduledAt"
            type="datetime-local"
            className="h-11 tabular-nums"
            {...invalid("scheduledAt")}
          />
          {errors.scheduledAt ? (
            <p id="scheduledAt-error" className="text-sm text-destructive">
              {errors.scheduledAt}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="order-reason">{labels.reason}</Label>
        <Textarea id="order-reason" name="reason" {...invalid("reason")} />
        <p className="text-sm text-fg-muted">{labels.reasonHint}</p>
        {errors.reason ? (
          <p id="reason-error" className="text-sm text-destructive">
            {errors.reason}
          </p>
        ) : null}
      </div>
    </div>
  );
}
