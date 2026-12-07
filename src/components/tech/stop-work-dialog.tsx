"use client";

import { OctagonXIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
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
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { WizardActions } from "./wizard-types";

const copy = defineCopy({
  es: {
    stop: "Detener trabajo",
    resume: "Reanudar trabajo",
    description: "El trabajo queda detenido y se avisa a la jefatura. Indique por qué.",
    reason: "Motivo",
    reasonRequired: "Indique el motivo.",
    unsafe: "Condición insegura (opcional)",
    keep: "Seguir trabajando",
  },
  en: {
    stop: "Stop work",
    resume: "Resume work",
    description: "Work is stopped and management is notified. Tell us why.",
    reason: "Reason",
    reasonRequired: "Enter the reason.",
    unsafe: "Unsafe condition (optional)",
    keep: "Keep working",
  },
});

type StopWorkDialogProps = {
  orderId: string;
  status: string;
  actions: Pick<WizardActions, "stopWork" | "resumeWork">;
};

/** "Detener trabajo" (siempre visible en progreso) con motivo obligatorio; "Reanudar trabajo" si está detenida. */
export function StopWorkDialog({ orderId, status, actions }: StopWorkDialogProps) {
  const c = copy[resolveLocale(useLocale())];
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [unsafe, setUnsafe] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const confirmStop = () => {
    if (reason.trim() === "") {
      setReasonError(c.reasonRequired);
      return;
    }
    setReasonError(null);
    startTransition(async () => {
      const result = await actions.stopWork({
        orderId,
        reason: reason.trim(),
        unsafeCondition: unsafe,
      });
      if (!result.ok) {
        if (result.error.fields?.reason) setReasonError(c.reasonRequired);
        else toast.error(result.error.message);
        return;
      }
      setOpen(false);
      setReason("");
      setUnsafe("");
      router.refresh();
    });
  };

  const resume = () =>
    startTransition(async () => {
      const result = await actions.resumeWork({ orderId });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      router.refresh();
    });

  if (status === "stopped") {
    return (
      <Button
        type="button"
        className="h-11 w-fit bg-cta px-6 text-cta-foreground hover:bg-cta/90"
        disabled={pending}
        onClick={resume}
      >
        {c.resume}
      </Button>
    );
  }
  if (status !== "in_progress") return null;

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        className="h-11 w-fit px-6"
        onClick={() => {
          setReasonError(null);
          setOpen(true);
        }}
      >
        <OctagonXIcon aria-hidden="true" />
        {c.stop}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{c.stop}</DialogTitle>
            <DialogDescription>{c.description}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="stop-reason">{c.reason}</Label>
            <Textarea
              id="stop-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? "stop-reason-error" : undefined}
            />
            {reasonError ? (
              <p id="stop-reason-error" role="alert" className="text-sm text-destructive">
                {reasonError}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="stop-unsafe">{c.unsafe}</Label>
            <Textarea
              id="stop-unsafe"
              value={unsafe}
              onChange={(event) => setUnsafe(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11" onClick={() => setOpen(false)}>
              {c.keep}
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-11"
              disabled={pending}
              onClick={confirmStop}
            >
              {c.stop}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
