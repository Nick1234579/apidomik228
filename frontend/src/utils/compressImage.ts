/**
 * Сжатие изображения перед отправкой.
 * @param file      — исходный файл
 * @param maxSide   — макс. размер по большей стороне (px)
 * @param quality   — качество JPEG 0..1
 * @param threshold — файлы меньше этого размера не сжимаются (байт)
 */
export async function compressImage(
  file: File,
  maxSide = 2560,
  quality = 0.92,
  threshold = 2 * 1024 * 1024,
): Promise<File> {
  // GIF не сжимаем — потеряем анимацию
  if (file.type === "image/gif") return file;
  // Маленькие файлы не трогаем
  if (file.size < threshold) return file;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxSide || height > maxSide) {
        if (width > height) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size < file.size) {
            resolve(new File([blob], file.name, { type: "image/jpeg" }));
          } else {
            resolve(file); // сжатие не помогло — возвращаем оригинал
          }
        },
        "image/jpeg",
        quality,
      );
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => resolve(file);
    img.src = URL.createObjectURL(file);
  });
}
