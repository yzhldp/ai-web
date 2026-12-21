#!/usr/bin/env node
/**
 * 路由 JS 体积与性能预算检查
 *
 * 读取 `pnpm build` 生成的 .next 构建产物，统计每个页面路由首次加载的
 * JS 原始体积与 gzip 体积，并按预算阈值检查是否超标。
 *
 * 用法：pnpm build && pnpm perf:budget
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const NEXT_DIR = path.join(process.cwd(), ".next");
const MANIFEST_PATH = path.join(NEXT_DIR, "app-build-manifest.json");

/** 单路由首屏 JS 预算（gzip，KB） */
const ROUTE_GZIP_BUDGET_KB = 260;
/** 单路由首屏 JS 预算（原始，KB） */
const ROUTE_RAW_BUDGET_KB = 900;
/** 全站所有页面路由中位 gzip 预算（KB） */
const MEDIAN_GZIP_BUDGET_KB = 230;

function kb(bytes) {
  return Math.round((bytes / 1024) * 10) / 10;
}

function routeLabel(route) {
  if (route === "/page") return "/";
  return route.replace(/\/page$/, "") || "/";
}

if (!fs.existsSync(MANIFEST_PATH)) {
  console.error(
    "[perf] 未找到 .next/app-build-manifest.json，请先执行 pnpm build 后再运行性能预算检查。"
  );
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
const pages = manifest.pages ?? {};

const cache = new Map();
function measure(file) {
  if (cache.has(file)) return cache.get(file);
  const filePath = path.join(NEXT_DIR, file);
  if (!fs.existsSync(filePath)) {
    cache.set(file, null);
    return null;
  }
  const buffer = fs.readFileSync(filePath);
  const result = {
    raw: buffer.length,
    gzip: zlib.gzipSync(buffer, { level: 9 }).length,
  };
  cache.set(file, result);
  return result;
}

const rows = [];
for (const [route, files] of Object.entries(pages)) {
  // 仅统计页面路由，排除 API Route、layout / error / loading 等框架条目
  if (route !== "/page" && !route.endsWith("/page")) continue;
  if (!Array.isArray(files)) continue;
  const jsFiles = [...new Set(files.filter((file) => file.endsWith(".js")))];
  let raw = 0;
  let gzip = 0;
  let counted = 0;
  for (const file of jsFiles) {
    const size = measure(file);
    if (!size) continue;
    raw += size.raw;
    gzip += size.gzip;
    counted += 1;
  }
  if (!counted) continue;
  rows.push({
    route: routeLabel(route),
    files: counted,
    rawKb: kb(raw),
    gzipKb: kb(gzip),
    overBudget:
      kb(gzip) > ROUTE_GZIP_BUDGET_KB || kb(raw) > ROUTE_RAW_BUDGET_KB,
  });
}

rows.sort((a, b) => b.gzipKb - a.gzipKb);

if (!rows.length) {
  console.error("[perf] 构建清单中没有找到任何页面路由 JS，请确认构建产物完整。");
  process.exit(1);
}

const gzips = rows.map((row) => row.gzipKb).sort((a, b) => a - b);
const median = gzips[Math.floor(gzips.length / 2)];
const over = rows.filter((row) => row.overBudget);
const medianOver = median > MEDIAN_GZIP_BUDGET_KB;

console.log("");
console.log("## 路由首屏 JS 性能预算检查");
console.log("");
console.log(
  `预算：单路由 gzip ≤ ${ROUTE_GZIP_BUDGET_KB}KB、原始 ≤ ${ROUTE_RAW_BUDGET_KB}KB；中位 gzip ≤ ${MEDIAN_GZIP_BUDGET_KB}KB`
);
console.log("");
console.log("| 路由 | JS 文件数 | 原始体积 (KB) | Gzip 体积 (KB) | 预算状态 |");
console.log("| --- | ---: | ---: | ---: | --- |");
for (const row of rows) {
  console.log(
    `| ${row.route} | ${row.files} | ${row.rawKb} | ${row.gzipKb} | ${
      row.overBudget ? "超预算" : "通过"
    } |`
  );
}
console.log("");
console.log(
  `共 ${rows.length} 个路由；中位 gzip ${median}KB（预算 ${MEDIAN_GZIP_BUDGET_KB}KB，${
    medianOver ? "超标" : "通过"
  }）；单路由超标 ${over.length} 个。`
);
console.log("");

if (over.length || medianOver) {
  if (over.length) {
    console.error(
      `[perf] 以下路由超过性能预算：${over.map((row) => `${row.route}(${row.gzipKb}KB gzip)`).join("、")}`
    );
  }
  if (medianOver) {
    console.error(`[perf] 路由中位 gzip ${median}KB 超过预算 ${MEDIAN_GZIP_BUDGET_KB}KB`);
  }
  process.exit(1);
}

console.log("[perf] 所有路由均在性能预算内。");
