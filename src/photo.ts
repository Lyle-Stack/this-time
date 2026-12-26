import {ask} from "./data.ts";

const [SIDE, BYTES] = [1024, 200 * 1024];

export const jpeg = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/jpeg", quality));

/** Small enough for a list of events on a phone. Drawing it anew also leaves out where and when it was taken. */
export async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const leave = (small: Blob) => {
    image.close();

    return small;
  };
  for (let scale = Math.min(1, SIDE / Math.max(image.width, image.height)); ; scale *= 0.85) {
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const pen = canvas.getContext("2d")!;
    pen.imageSmoothingQuality = "high";
    // A picture that lets the page shine through would turn black
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.8, 0.75, 0.7, 0.65, 0.6]) {
      const blob = await jpeg(canvas, quality);
      if (blob.size <= BYTES) return leave(blob);
    }
  }
}

/** Puts it on the server and gives the id that stands in its address */
export async function upload(picture: Blob, user: string) {
  const form = new FormData();
  form.set("user", user);
  form.set("file", picture, "photo.jpg");
  const {ids} = await ask<{ids: string[]}>("/api/records/v1/photos", {method: "POST", body: form});

  return Array.from(atob(ids[0].replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
}
