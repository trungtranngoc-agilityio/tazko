import { render, screen } from "@testing-library/react";
import { lazy, Suspense } from "react";
import { describe, expect, it, vi } from "vitest";
import { LoadFailed } from "./LoadFailed";

const Missing = lazy(() =>
  Promise.reject(new TypeError("Failed to fetch dynamically imported module")),
);

describe("LoadFailed", () => {
  it("a part that cannot be fetched says so and leaves the rest of the page", async () => {
    // React reports the caught error on the console; the test only needs what is shown.
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <main>
        <h1>Card</h1>
        <LoadFailed message="The editor could not load.">
          <Suspense fallback={<p>Loading</p>}>
            <Missing />
          </Suspense>
        </LoadFailed>
      </main>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("The editor could not load.");
    expect(screen.getByRole("heading", { name: "Card" })).toBeVisible();
    vi.restoreAllMocks();
  });
});
