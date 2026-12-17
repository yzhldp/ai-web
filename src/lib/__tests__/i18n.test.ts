import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_LANGUAGE,
  EN_DICTIONARY,
  normalizeLanguage,
  translate,
} from "@/lib/i18n";

describe("normalizeLanguage", () => {
  it("仅识别 en，其余回退中文", () => {
    expect(normalizeLanguage("en")).toBe("en");
    expect(normalizeLanguage("EN")).toBe("zh");
    expect(normalizeLanguage("zh")).toBe("zh");
    expect(normalizeLanguage(undefined)).toBe(DEFAULT_LANGUAGE);
    expect(normalizeLanguage(null)).toBe("zh");
  });
});

describe("translate", () => {
  it("中文模式保持原文并替换占位符", () => {
    expect(translate("zh", "首页")).toBe("首页");
    expect(translate("zh", "返回 {name} 的主页", { name: "小明" })).toBe(
      "返回 小明 的主页"
    );
  });

  it("英文模式查表翻译并替换占位符", () => {
    expect(translate("en", "首页")).toBe("Home");
    expect(translate("en", "返回 {name} 的主页", { name: "Ada" })).toBe(
      "Back to Ada's profile"
    );
  });

  it("未收录文案自动回退原文，缺失变量保留占位符", () => {
    expect(translate("en", "未收录的文案")).toBe("未收录的文案");
    expect(translate("en", "返回 {name} 的主页")).toBe("Back to {name}'s profile");
  });
});

describe("英文词典覆盖", () => {
  it("源码中所有静态 t() 文案均已收录且译文非空", () => {
    const roots = ["src/app", "src/components", "src/lib"];
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === "__tests__") continue;
          walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name) && entry.name !== "i18n.ts") {
          files.push(full);
        }
      }
    };
    roots.forEach(walk);

    const keys = new Set<string>();
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const match of content.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) {
        keys.add(JSON.parse(`"${match[1]}"`));
      }
      for (const match of content.matchAll(
        /translate\([^,]+,\s*"((?:[^"\\]|\\.)*)"/g
      )) {
        keys.add(JSON.parse(`"${match[1]}"`));
      }
    }

    expect(keys.size).toBeGreaterThan(300);
    const missing = [...keys].filter(
      (key) => !(key in EN_DICTIONARY) || !EN_DICTIONARY[key].trim()
    );
    expect(missing).toEqual([]);
  });
});
