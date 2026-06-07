import { describe, expect, test } from "@/test";
import {
  AzureEmbeddingError,
  classifyEmbeddingError,
  GeminiEmbeddingError,
  getEmbeddingRetryDelayMs,
  isRetryableEmbeddingError,
  OpenAIEmbeddingError,
} from "./index";

describe("isRetryableEmbeddingError", () => {
  test("returns true for retryable provider status codes", () => {
    expect(
      isRetryableEmbeddingError(new AzureEmbeddingError(429, "rate")),
    ).toBe(true);
    expect(
      isRetryableEmbeddingError(new GeminiEmbeddingError(429, "rate")),
    ).toBe(true);
    expect(
      isRetryableEmbeddingError(new OpenAIEmbeddingError(503, "server")),
    ).toBe(true);
  });

  test("returns false for non-retryable provider status codes", () => {
    expect(isRetryableEmbeddingError(new AzureEmbeddingError(400, "bad"))).toBe(
      false,
    );
    expect(
      isRetryableEmbeddingError(new GeminiEmbeddingError(400, "bad")),
    ).toBe(false);
    expect(
      isRetryableEmbeddingError(new OpenAIEmbeddingError(404, "missing")),
    ).toBe(false);
  });

  test("returns true only for known retryable network error codes", () => {
    const timeout = Object.assign(new Error("timeout"), { code: "ETIMEDOUT" });
    const reset = Object.assign(new Error("reset"), { code: "ECONNRESET" });
    const invalidArg = Object.assign(new Error("invalid"), {
      code: "ERR_INVALID_ARG_TYPE",
    });

    expect(isRetryableEmbeddingError(timeout)).toBe(true);
    expect(isRetryableEmbeddingError(reset)).toBe(true);
    expect(isRetryableEmbeddingError(invalidArg)).toBe(false);
  });
});

describe("getEmbeddingRetryDelayMs", () => {
  test("honors Azure retry-after delays", () => {
    expect(
      getEmbeddingRetryDelayMs(
        new AzureEmbeddingError(429, "rate limited", 60_000),
        1_000,
      ),
    ).toBe(60_000);
  });

  test("falls back when provider error has no retry-after delay", () => {
    expect(
      getEmbeddingRetryDelayMs(new OpenAIEmbeddingError(429, "rate"), 2_000),
    ).toBe(2_000);
  });
});

describe("classifyEmbeddingError", () => {
  test("maps provider status codes to stable error classes", () => {
    expect(classifyEmbeddingError(new OpenAIEmbeddingError(429, "rate"))).toBe(
      "rate_limit",
    );
    expect(
      classifyEmbeddingError(new AzureEmbeddingError(401, "unauthorized")),
    ).toBe("api_key");
    expect(
      classifyEmbeddingError(new GeminiEmbeddingError(404, "model missing")),
    ).toBe("model_not_found");
    expect(classifyEmbeddingError(new OpenAIEmbeddingError(503, "down"))).toBe(
      "server_error",
    );
  });

  test("detects dimension and unsupported input failures from messages", () => {
    expect(
      classifyEmbeddingError(
        new Error("expected 1536 dimensions, not 3072 for vector(1536)"),
      ),
    ).toBe("dimension_mismatch");
    expect(
      classifyEmbeddingError(
        new Error(
          "OpenAI-compatible embedding APIs do not support image inputs",
        ),
      ),
    ).toBe("unsupported_input");
  });
});
