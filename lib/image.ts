export async function fileToDataUrl(
  file: File,
  options?: { maxSize?: number; quality?: number; forceJpeg?: boolean },
) {
  const blob = await fileToImageBlob(file, options);
  return blobToDataUrl(blob);
}

export async function fileToImageBlob(
  file: File,
  options?: { maxSize?: number; quality?: number; forceJpeg?: boolean },
) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Escolha um arquivo de imagem.");
  }

  const maxSize = options?.maxSize ?? 720;
  const quality = options?.quality ?? 0.7;
  const forceJpeg = options?.forceJpeg ?? true;
  const source = await readImage(file);
  const { width, height } = fitSize(source.width, source.height, maxSize);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível converter a foto.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);

  const keepPng = !forceJpeg && (file.type === "image/png" || file.type === "image/svg+xml");
  const mime = keepPng ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((result) => resolve(result), mime, quality),
  );
  if (!blob) throw new Error("Não foi possível compactar a foto.");
  return blob;
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
    reader.readAsDataURL(blob);
  });
}

function fitSize(width: number, height: number, maxSize: number) {
  const longest = Math.max(width, height);
  if (longest <= maxSize) return { width, height };
  const scale = maxSize / longest;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}

function readImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler esta foto."));
    };
    image.src = url;
  });
}
