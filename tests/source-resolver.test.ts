import { describe, expect, it } from "vitest";
import { resolveInputSource } from "../src/input/source-resolver";

describe("resolveInputSource", () => {
  it("rejects PR input in offline mode before network access", async () => {
    await expect(
      resolveInputSource({
        target: "https://github.com/owner/repo/pull/1",
        offline: true,
        intent: "unknown"
      })
    ).rejects.toMatchObject({
      exitCode: 2,
      message: expect.stringContaining("--offline disables network input")
    });
  });

  it("treats --diff-strategy staged as staged for compatibility checks", async () => {
    await expect(
      resolveInputSource({
        head: "HEAD",
        diffStrategy: "staged",
        intent: "unknown"
      })
    ).rejects.toMatchObject({
      exitCode: 2,
      message: expect.stringContaining("--staged cannot be combined")
    });
  });
});
