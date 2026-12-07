"use client";

import { MapPinIcon, MapPinOffIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { defineCopy, resolveLocale } from "@/i18n/locale";
import type { OrderPhoto } from "@/lib/validation/tech";

const copy = defineCopy({
  es: {
    gallery: "Fotos de la orden",
    empty: "Todavía no hay fotos en esta orden.",
    error: "No pudimos cargar las fotos.",
    retry: "Reintentar",
    gps: { ok: "GPS ok", inaccurate: "GPS impreciso", denied: "Sin GPS", unavailable: "Sin GPS" },
    moment: { before: "Antes", during: "Durante", after: "Después" },
  },
  en: {
    gallery: "Order photos",
    empty: "There are no photos in this order yet.",
    error: "We could not load the photos.",
    retry: "Try again",
    gps: { ok: "GPS ok", inaccurate: "Inaccurate GPS", denied: "No GPS", unavailable: "No GPS" },
    moment: { before: "Before", during: "During", after: "After" },
  },
});

type PhotoGalleryProps = {
  photos: OrderPhoto[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
};

/** Galería de fotos de la orden con momento, descripción y estado del GPS en texto. */
export function PhotoGallery({ photos, loading, failed, onRetry }: PhotoGalleryProps) {
  const c = copy[resolveLocale(useLocale())];

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Skeleton className="aspect-square rounded-lg" />
        <Skeleton className="aspect-square rounded-lg" />
      </div>
    );
  }
  if (failed) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-4">
        <p className="text-sm text-destructive">{c.error}</p>
        <Button type="button" variant="outline" className="h-11 px-4" onClick={onRetry}>
          {c.retry}
        </Button>
      </div>
    );
  }
  if (!photos || photos.length === 0) {
    return <p className="rounded-lg border border-border p-4 text-sm text-fg-muted">{c.empty}</p>;
  }

  return (
    <ul aria-label={c.gallery} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {photos.map((photo) => {
        const located = photo.gpsStatus === "ok" || photo.gpsStatus === "inaccurate";
        return (
          <li
            key={photo.id}
            className="flex flex-col gap-2 overflow-hidden rounded-lg border border-border"
          >
            {photo.url ? (
              // URL firmada de Storage, vence en 5 minutos: no pasa por el optimizador de imágenes.
              // biome-ignore lint/performance/noImgElement: URL firmada temporal
              <img
                src={photo.url}
                alt={photo.description ?? c.moment[photo.moment]}
                className="aspect-square w-full object-cover"
              />
            ) : (
              <div className="aspect-square w-full bg-background" />
            )}
            <div className="flex flex-col gap-2 px-3 pb-3">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{c.moment[photo.moment]}</Badge>
                <Badge variant={photo.gpsStatus === "ok" ? "secondary" : "outline"}>
                  {located ? (
                    <MapPinIcon aria-hidden="true" />
                  ) : (
                    <MapPinOffIcon aria-hidden="true" />
                  )}
                  {c.gps[photo.gpsStatus]}
                </Badge>
              </div>
              {photo.description ? <p className="text-sm text-fg">{photo.description}</p> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
