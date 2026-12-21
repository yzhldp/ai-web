/** 行级文本 Diff（LCS），用于展示方案初稿与自修订稿的差异 */
export interface DiffLine {
  type: "same" | "add" | "remove";
  text: string;
}

export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  const rows = a.length;
  const cols = b.length;

  // 超大文本降级为整段对比，避免 O(n*m) 占用过多内存
  if (rows * cols > 400_000) {
    return [
      ...a.map((text) => ({ type: "remove" as const, text })),
      ...b.map((text) => ({ type: "add" as const, text })),
    ];
  }

  const dp = Array.from({ length: rows + 1 }, () => new Uint32Array(cols + 1));
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (a[i] === b[j]) {
      result.push({ type: "same", text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "remove", text: a[i] });
      i += 1;
    } else {
      result.push({ type: "add", text: b[j] });
      j += 1;
    }
  }
  while (i < rows) {
    result.push({ type: "remove", text: a[i] });
    i += 1;
  }
  while (j < cols) {
    result.push({ type: "add", text: b[j] });
    j += 1;
  }
  return result;
}
