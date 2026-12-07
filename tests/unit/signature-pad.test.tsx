import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignaturePad } from "@/components/signature/signature-pad";
import catalog from "../../messages/catalog.json";

// Clase falsa de signature_pad: jsdom no dibuja en canvas. Cada instancia se guarda para simular trazos.
const fake = vi.hoisted(() => {
  class FakeSignaturePad {
    static instances: FakeSignaturePad[] = [];
    private strokes: unknown[] = [];
    private listeners = new Map<string, Set<() => void>>();
    constructor(public canvas: HTMLCanvasElement) {
      FakeSignaturePad.instances.push(this);
    }
    addEventListener(type: string, listener: () => void) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)?.add(listener);
    }
    removeEventListener(type: string, listener: () => void) {
      this.listeners.get(type)?.delete(listener);
    }
    /** Simula que el usuario dibujó un trazo completo. */
    draw() {
      this.strokes.push({ points: [{ x: 1, y: 1 }] });
      for (const listener of this.listeners.get("endStroke") ?? []) listener();
    }
    isEmpty() {
      return this.strokes.length === 0;
    }
    clear() {
      this.strokes = [];
    }
    toData() {
      return [...this.strokes];
    }
    fromData(data: unknown[]) {
      this.strokes = [...data];
    }
    toDataURL(type = "image/png") {
      return `data:${type};base64,iVBORw0KGgo=`;
    }
    off() {}
  }
  return { FakeSignaturePad };
});

vi.mock("signature_pad", () => ({ default: fake.FakeSignaturePad }));

function renderPad(onConfirm = vi.fn()) {
  render(
    <NextIntlClientProvider locale="es" messages={catalog.es}>
      <SignaturePad onConfirm={onConfirm} />
    </NextIntlClientProvider>,
  );
  const pad = fake.FakeSignaturePad.instances.at(-1);
  if (!pad) throw new Error("SignaturePad no creó la instancia de signature_pad");
  return { onConfirm, pad };
}

// jsdom no implementa canvas: el componente tolera un contexto nulo.
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  fake.FakeSignaturePad.instances.length = 0;
  vi.restoreAllMocks();
});

describe("SignaturePad", () => {
  it("con el lienzo vacío, «Confirmar firma» está deshabilitado", () => {
    renderPad();
    expect(screen.getByRole("button", { name: "Confirmar firma" })).toBeDisabled();
    expect(
      screen.getByText("La firma se guarda como imagen; no es una firma digital certificada."),
    ).toBeInTheDocument();
  });

  it("después de dibujar, «Confirmar firma» llama onConfirm con un data URL PNG", async () => {
    const { onConfirm, pad } = renderPad();
    act(() => pad.draw());
    const confirm = screen.getByRole("button", { name: "Confirmar firma" });
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0]?.[0]).toMatch(/^data:image\/png/);
  });

  it("«Borrar» vacía el lienzo y vuelve a deshabilitar la confirmación", async () => {
    const { onConfirm, pad } = renderPad();
    act(() => pad.draw());
    await userEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(pad.isEmpty()).toBe(true);
    expect(screen.getByRole("button", { name: "Confirmar firma" })).toBeDisabled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
