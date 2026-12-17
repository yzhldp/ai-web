/**
 * 前端图片压缩：控制上传体积，降低多模态请求与 Token 成本。
 * 仅在浏览器端调用。
 */
export async function compressImageFile(
  file: File,
  options: { maxSide?: number; quality?: number } = {}
): Promise<string> {
  const maxSide = options.maxSide ?? 1280;
  const quality = options.quality ?? 0.82;

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("图片处理失败"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("图片读取失败"));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.readAsDataURL(file);
  });
}

/**
 * 头像压缩：居中裁剪为正方形并缩放，输出 JPEG Blob。
 * 控制头像体积在几十 KB 内，减少页面与接口传输开销。
 */
export async function compressAvatarFile(
  file: File,
  options: { size?: number; quality?: number } = {}
): Promise<Blob> {
  const size = options.size ?? 256;
  const quality = options.quality ?? 0.86;

  if (!file.type.startsWith("image/")) {
    throw new Error("请选择图片文件");
  }

  return new Promise<Blob>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const side = Math.min(img.width, img.height);
      if (!side) {
        reject(new Error("图片尺寸无效"));
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("图片处理失败"));
        return;
      }
      // 透明 PNG 转 JPEG 时填充白底，避免透明区域变黑
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      const offsetX = (img.width - side) / 2;
      const offsetY = (img.height - side) / 2;
      ctx.drawImage(img, offsetX, offsetY, side, side, 0, 0, size, size);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("头像处理失败"));
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("图片读取失败，请更换图片"));
    };
    img.src = objectUrl;
  });
}
