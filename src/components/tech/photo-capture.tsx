"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CameraIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import { getPosition } from "@/lib/geo/position";
import { compressImage } from "@/lib/images/compress";
import { enqueuePhoto } from "@/lib/tech/draft";
import { sendPhoto } from "@/lib/tech/photo-upload";
import { photoMoments } from "@/lib/validation/tech";
import { PhotoGallery } from "./photo-gallery";
import type { WizardActions, WizardEquipment } from "./wizard-types";

const copy = defineCopy({
  es: {
    moment: "Momento",
    moments: { before: "Antes", during: "Durante", after: "Después" },
    description: "Descripción",
    step: "Paso del checklist (opcional)",
    noStep: "Sin paso",
    take: "Tomar foto",
    locating: "Obteniendo ubicación…",
    uploading: "Subiendo foto…",
    saved: "Foto guardada.",
    queued:
      "Sin conexión. La foto quedó guardada en este dispositivo y se enviará al recuperar la señal.",
    unsupported: "Este navegador no puede procesar la foto.",
    closed: "Esta orden ya no admite fotos nuevas.",
  },
  en: {
    moment: "Moment",
    moments: { before: "Before", during: "During", after: "After" },
    description: "Description",
    step: "Checklist step (optional)",
    noStep: "No step",
    take: "Take photo",
    locating: "Getting location…",
    uploading: "Uploading photo…",
    saved: "Photo saved.",
    queued:
      "You are offline. The photo is saved on this device and will be sent when the signal returns.",
    unsupported: "This browser cannot process the photo.",
    closed: "This order no longer accepts new photos.",
  },
});

const OPEN_STATUSES = new Set(["scheduled", "in_progress", "stopped", "rejected"]);

type Moment = (typeof photoMoments)[number];
type Phase = "idle" | "locating" | "uploading";
type Notice = { kind: "status" | "alert"; text: string } | null;

type PhotoCaptureProps = {
  orderId: string;
  status: string;
  equipment: WizardEquipment[];
  actions: Pick<WizardActions, "requestPhotoUpload" | "registerPhoto" | "photoUrls">;
};

/** Paso Fotos: cámara, momento, descripción y paso opcional; GPS, compresión, subida y cola sin conexión. */
export function PhotoCapture({ orderId, status, equipment, actions }: PhotoCaptureProps) {
  const c = copy[resolveLocale(useLocale())];
  const ids = useId();
  const queryClient = useQueryClient();
  const [moment, setMoment] = useState<Moment>("before");
  const [description, setDescription] = useState("");
  const [stepId, setStepId] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [notice, setNotice] = useState<Notice>(null);
  const editable = OPEN_STATUSES.has(status);

  const photos = useQuery({
    queryKey: ["photos", orderId],
    queryFn: async () => {
      const result = await actions.photoUrls({ orderId });
      if (!result.ok) throw new Error(result.error.code);
      return result.data;
    },
  });

  const capture = async (file: File | undefined) => {
    if (!file) return;
    setNotice(null);
    setPhase("locating");
    const position = await getPosition();
    setPhase("uploading");
    let blob: Blob;
    try {
      blob = await compressImage(file);
    } catch {
      setPhase("idle");
      setNotice({ kind: "alert", text: c.unsupported });
      return;
    }
    const item = {
      id: crypto.randomUUID(),
      orderId,
      blob,
      moment,
      stepId: stepId || null,
      description: description.trim() || null,
      gpsStatus: position.status,
      latitude: "latitude" in position ? position.latitude : null,
      longitude: "longitude" in position ? position.longitude : null,
      accuracyM: "accuracyM" in position ? position.accuracyM : null,
      takenAt: new Date().toISOString(),
    };
    const outcome = await sendPhoto(item, actions);
    setPhase("idle");
    if (outcome.status === "failed") {
      setNotice({ kind: "alert", text: outcome.message });
      return;
    }
    if (outcome.status === "queued") {
      await enqueuePhoto(item).catch(() => undefined);
      setNotice({ kind: "status", text: c.queued });
      return;
    }
    setDescription("");
    setNotice({ kind: "status", text: c.saved });
    await queryClient.invalidateQueries({ queryKey: ["photos", orderId] });
  };

  const steps = equipment.flatMap((item) =>
    item.steps.map((step) => ({ id: step.id, label: `${item.label} · ${step.name}` })),
  );
  const busy = phase !== "idle";
  const noticeId = `${ids}-notice`;

  return (
    <div className="flex flex-col gap-6">
      {editable ? (
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold text-fg">{c.moment}</legend>
            <div className="flex flex-wrap gap-2">
              {photoMoments.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={moment === value}
                  onClick={() => setMoment(value)}
                  className={`inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold transition-colors duration-150 ${
                    moment === value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-fg hover:bg-background"
                  }`}
                >
                  {c.moments[value]}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-2">
            <Label htmlFor={`${ids}-description`}>{c.description}</Label>
            <Input
              id={`${ids}-description`}
              value={description}
              maxLength={500}
              className="h-11"
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          {steps.length > 0 ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${ids}-step`}>{c.step}</Label>
              <select
                id={`${ids}-step`}
                value={stepId}
                onChange={(event) => setStepId(event.target.value)}
                className="h-11 rounded-lg border border-border bg-surface px-3 text-sm text-fg"
              >
                <option value="">{c.noStep}</option>
                {steps.map((step) => (
                  <option key={step.id} value={step.id}>
                    {step.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Label
              htmlFor={`${ids}-file`}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-cta px-6 text-sm font-semibold text-cta-foreground hover:bg-cta/90"
            >
              <CameraIcon aria-hidden="true" className="size-4" />
              {c.take}
            </Label>
            <input
              id={`${ids}-file`}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              disabled={busy}
              aria-describedby={notice ? noticeId : undefined}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void capture(file);
              }}
            />
            {busy ? (
              <span role="status" className="text-sm text-fg-muted">
                {phase === "locating" ? c.locating : c.uploading}
              </span>
            ) : null}
          </div>

          {notice ? (
            <p
              id={noticeId}
              role={notice.kind}
              className={`text-sm ${notice.kind === "alert" ? "text-destructive" : "text-fg"}`}
            >
              {notice.text}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-warning-fg">{c.closed}</p>
      )}

      <PhotoGallery
        photos={photos.data}
        loading={photos.isPending}
        failed={photos.isError}
        onRetry={() => void photos.refetch()}
      />
    </div>
  );
}
