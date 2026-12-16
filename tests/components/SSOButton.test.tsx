import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SSOButton } from "../../src/components/SSOButton";

describe("SSOButton", () => {
  it.each([
    ["login", "Continue with Claude"],
    ["register", "Sign up with Claude"],
  ] as const)("labels the Claude %s button %s", (action, name) => {
    render(<SSOButton provider="claude" action={action} />);
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });

  it("styles the Claude button like the other providers", () => {
    render(<SSOButton provider="claude" />);
    const claude = screen.getByRole("button").className;
    render(<SSOButton provider="google" />);
    expect(screen.getByRole("button", { name: "Continue with Google" }).className).toBe(claude);
  });

  it("hides the Claude logo from screen readers", () => {
    const { container } = render(<SSOButton provider="claude" />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
