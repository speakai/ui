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

  it("uses the Claude color tokens instead of the theme colors", () => {
    render(<SSOButton provider="claude" />);
    const classes = screen.getByRole("button").className.split(" ");
    expect(classes).toEqual(expect.arrayContaining(["bg-claude-fill", "text-claude-text", "border-claude-border!"]));
    expect(classes).not.toContain("bg-background");
    expect(classes).not.toContain("text-foreground");
  });

  it("hides the Claude logo from screen readers", () => {
    const { container } = render(<SSOButton provider="claude" />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
