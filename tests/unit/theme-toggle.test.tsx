import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import catalog from "../../messages/catalog.json";

const setTheme = vi.fn();

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme }),
}));

describe("ThemeToggle", () => {
  it("en modo claro, el botón 'Cambiar a modo oscuro' llama setTheme('dark')", async () => {
    render(
      <NextIntlClientProvider locale="es" messages={catalog.es}>
        <ThemeToggle />
      </NextIntlClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Cambiar a modo oscuro" }));
    expect(setTheme).toHaveBeenCalledWith("dark");
  });
});
