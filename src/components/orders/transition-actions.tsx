"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { OrderStatus } from "@/lib/orders/state-machine";
import type { Result } from "@/lib/result";

export type TransitionActionsLabels = {
  /** Texto del botón según el estado destino. */
  to: Record<OrderStatus, string>;
  cancelTitle: string;
  cancelDescription: string;
  cancelReason: string;
  cancelReasonRequired: string;
  confirmCancel: string;
  keep: string;
};

type TransitionActionsProps = {
  orderId: string;
  /** Resultado de allowedTransitions(status, can) calculado en el servidor. */
  allowed: OrderStatus[];
  labels: TransitionActionsLabels;
  action: (input: {
    orderId: string;
    to: OrderStatus;
    cancelReason?: string;
  }) => Promise<Result<{ status: OrderStatus }>>;
};

/** Botones de transición permitidos; "Cancelar orden" pide el motivo en un diálogo. */
export function TransitionActions({ orderId, allowed, labels, action }: TransitionActionsProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  const run = (to: OrderStatus, cancelReason?: string) =>
    startTransition(async () => {
      const result = await action({ orderId, to, cancelReason });
      if (!result.ok) {
        if (result.error.fields?.cancelReason) {
          setReasonError(result.error.fields.cancelReason);
          return;
        }
        toast.error(result.error.message);
        return;
      }
      setCancelOpen(false);
      setReason("");
      router.refresh();
    });

  const confirmCancel = () => {
    if (reason.trim() === "") {
      setReasonError(labels.cancelReasonRequired);
      return;
    }
    setReasonError(null);
    run("cancelled", reason.trim());
  };

  if (allowed.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-3">
      {allowed
        .filter((to) => to !== "cancelled")
        .map((to) => (
          <Button
            key={to}
            type="button"
            disabled={pending}
            onClick={() => run(to)}
            className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          >
            {labels.to[to]}
          </Button>
        ))}
      {allowed.includes("cancelled") ? (
        <>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            className="h-11 px-6 text-destructive"
            onClick={() => {
              setReasonError(null);
              setCancelOpen(true);
            }}
          >
            {labels.to.cancelled}
          </Button>
          <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>{labels.cancelTitle}</DialogTitle>
                <DialogDescription>{labels.cancelDescription}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-2">
                <Label htmlFor="cancel-reason">{labels.cancelReason}</Label>
                <Textarea
                  id="cancel-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  aria-invalid={reasonError ? true : undefined}
                  aria-describedby={reasonError ? "cancel-reason-error" : undefined}
                />
                {reasonError ? (
                  <p id="cancel-reason-error" role="alert" className="text-sm text-destructive">
                    {reasonError}
                  </p>
                ) : null}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  onClick={() => setCancelOpen(false)}
                >
                  {labels.keep}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={pending}
                  className="h-11"
                  onClick={confirmCancel}
                >
                  {labels.confirmCancel}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : null}
    </div>
  );
}
