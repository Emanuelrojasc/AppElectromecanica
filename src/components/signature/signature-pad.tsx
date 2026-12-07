"use client";

import { EraserIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useEffect, useRef, useState } from "react";
import SignaturePadLib from "signature_pad";
import { Button } from "@/components/ui/button";
import { defineCopy, resolveLocale } from "@/i18n/locale";

const copy = defineCopy({
  es: {
    area: "Área de firma",
    hint: "Firme con el dedo o el mouse dentro del recuadro.",
    clear: "Borrar",
    confirm: "Confirmar firma",
    notice: "La firma se guarda como imagen; no es una firma digital certificada.",
  },
  en: {
    area: "Signature area",
    hint: "Sign with your finger or the mouse inside the box.",
    clear: "Clear",
    confirm: "Confirm signature",
    notice: "The signature is stored as an image; it is not a certified digital signature.",
  },
});

type SignaturePadProps = { onConfirm: (dataUrl: string) => void };

/** Lienzo de firma (signature_pad) escalado por devicePixelRatio; entrega la firma como data URL PNG. */
export function SignaturePad({ onConfirm }: SignaturePadProps) {
  const c = copy[resolveLocale(useLocale())];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePadLib | null>(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pad = new SignaturePadLib(canvas, { penColor: "rgb(14, 44, 79)" });
    padRef.current = pad;

    // El lienzo dibuja en píxeles físicos para que el trazo no salga borroso en pantallas de alta densidad.
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const strokes = pad.toData();
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext("2d")?.scale(ratio, ratio);
      pad.fromData(strokes);
    };
    const onStroke = () => setEmpty(pad.isEmpty());

    resize();
    pad.addEventListener("endStroke", onStroke);
    window.addEventListener("resize", resize);
    return () => {
      pad.removeEventListener("endStroke", onStroke);
      window.removeEventListener("resize", resize);
      pad.off();
      padRef.current = null;
    };
  }, []);

  const clear = () => {
    padRef.current?.clear();
    setEmpty(true);
  };

  const confirm = () => {
    const pad = padRef.current;
    if (!pad || pad.isEmpty()) return;
    onConfirm(pad.toDataURL("image/png"));
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-muted">{c.hint}</p>
      <canvas
        ref={canvasRef}
        aria-label={c.area}
        role="img"
        className="h-48 w-full touch-none rounded-lg border border-border bg-surface"
      />
      <p className="text-sm text-fg-muted">{c.notice}</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" className="h-11 px-6" onClick={clear}>
          <EraserIcon aria-hidden="true" />
          {c.clear}
        </Button>
        <Button
          type="button"
          className="h-11 bg-cta px-6 text-cta-foreground hover:bg-cta/90"
          disabled={empty}
          onClick={confirm}
        >
          {c.confirm}
        </Button>
      </div>
    </div>
  );
}
