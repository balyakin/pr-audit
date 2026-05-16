import { describe, expect, it } from "vitest";
import { classifyFile } from "../src/diff/file-classifier";

describe("classifyFile", () => {
  it("classifies test files", () => {
    const classification = classifyFile("tests/runtime/foo.test.ts");
    expect(classification.primaryCategory).toBe("test");
    expect(classification.language).toBe("typescript");
  });

  it("prioritizes dependency over config", () => {
    const classification = classifyFile("package.json");
    expect(classification.primaryCategory).toBe("dependency");
  });

  it("detects generated files", () => {
    const classification = classifyFile("src/api.generated.ts");
    expect(classification.primaryCategory).toBe("generated");
  });

  it("detects TypeScript module and declaration extensions", () => {
    expect(classifyFile("src/index.mts").language).toBe("typescript");
    expect(classifyFile("src/index.cts").language).toBe("typescript");
    expect(classifyFile("src/index.d.ts").language).toBe("typescript");
  });

  it("does not strip real top-level a/ or b/ directories outside diff headers", () => {
    expect(classifyFile("a/main.ts").language).toBe("typescript");
    expect(classifyFile("a/main.ts").primaryCategory).toBe("production");
  });
});
