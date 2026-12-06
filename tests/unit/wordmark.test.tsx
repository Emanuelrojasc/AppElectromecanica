import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Wordmark } from "@/components/brand/wordmark";

describe("Wordmark", () => {
  it.each(["horizontal", "vertical"] as const)("muestra los dos textos en %s", (orientation) => {
    render(<Wordmark orientation={orientation} />);
    expect(screen.getByText("MY MAINTENANCE")).toBeInTheDocument();
    expect(screen.getByText("INTELLIGENCE")).toBeInTheDocument();
  });
});
