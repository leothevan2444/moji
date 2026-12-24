// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { resources } from "./resources";
import { pseudoLocalize } from "./pseudo";
import { applyDocumentLocale } from "./locales";

function flatten(value: unknown, prefix = "", result = new Map<string, string>()) {
  if (typeof value === "string") {
    result.set(prefix, value);
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) flatten(item, prefix ? `${prefix}.${key}` : key, result);
  }
  return result;
}

function collectAllPaths(value: unknown, prefix = "", result = new Set<string>()) {
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      const next = prefix ? `${prefix}.${key}` : key;
      result.add(next);
      collectAllPaths(item, next, result);
    }
  }
  return result;
}

function listSourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== "generated" && name !== "help") listSourceFiles(full, out);
      continue;
    }
    if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

function canonicalKey(key: string) {
  return key.replace(/_(zero|one|two|few|many|other)$/u, "");
}

function variables(message: string) {
  return [...message.matchAll(/\{\{\s*([^},\s]+)[^}]*\}\}/g)].map((match) => match[1]).sort();
}

describe("translation resource integrity", () => {
  const zh = flatten(resources["zh-CN"].translation);
  const en = flatten(resources.en.translation);

  it("keeps official locale key sets and interpolation variables aligned", () => {
    const zhKeys = new Set([...zh.keys()].map(canonicalKey));
    const enKeys = new Set([...en.keys()].map(canonicalKey));
    expect(zhKeys).toEqual(enKeys);
    for (const key of zhKeys) {
      const zhValue = zh.get(key);
      const enValue = en.get(key);
      expect(zhValue, `${key} must be non-empty in zh-CN`).toBeTruthy();
      expect(enValue, `${key} must be non-empty in en`).toBeTruthy();
      expect(variables(zhValue!), `${key} variables`).toEqual(variables(enValue!));
    }
  });

  it("verifies every static translation key referenced in source files exists in both official locales", () => {
    const zhPaths = collectAllPaths(resources["zh-CN"].translation);
    const enPaths = collectAllPaths(resources.en.translation);
    const srcRoot = join(process.cwd(), "src");
    const callPattern = /(?<![\w$])(?:i18n\.)?(?:t|translate|tr)\(\s*([\s\S]{1,220}?)\)/gm;
    const keyLiteralPattern = /(["'])([a-zA-Z][a-zA-Z0-9_]*\.[a-zA-Z0-9_.-]+)\1/g;
    const missing: string[] = [];

    for (const file of listSourceFiles(srcRoot)) {
      const content = readFileSync(file, "utf8");
      const rel = relative(srcRoot, file);
      for (const match of content.matchAll(callPattern)) {
        const firstArg = match[1].split(",")[0];
        const line = content.slice(0, match.index ?? 0).split("\n").length;
        for (const keyMatch of firstArg.matchAll(keyLiteralPattern)) {
          const key = keyMatch[2];
          if (/\.(ts|tsx|js|json|css|scss|png|svg)$/.test(key) || key.includes("/")) continue;
          if (!zhPaths.has(key) || !enPaths.has(key)) {
            missing.push(`${rel}:${line} -> ${key}`);
          }
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it("pseudo-localizes copy while preserving interpolation and markup", () => {
    const result = pseudoLocalize("Hello {{name}} <strong>world</strong>");
    expect(result).toContain("{{name}}");
    expect(result).toContain("<strong>");
    expect(result).not.toBe("Hello {{name}} <strong>world</strong>");
  });

  it("applies RTL metadata for the development test locale", () => {
    applyDocumentLocale("ar-XB");
    expect(document.documentElement.dir).toBe("rtl");
    applyDocumentLocale("en");
    expect(document.documentElement.dir).toBe("ltr");
  });
});
