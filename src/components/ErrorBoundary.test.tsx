import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ErrorBoundary from "./ErrorBoundary";

function Boom(): JSX.Element {
  throw new Error("Simulated render crash");
}

describe("ErrorBoundary", () => {
  it("renders a portfolio recovery view with PDF download when a child throws", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Download Resume \(PDF\)/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open Resume View/i })).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});
