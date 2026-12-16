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

});
