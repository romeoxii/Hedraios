import { api } from "./apiClient";

export const MAX_IMAGES_PER_ENTRY = 6;
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type EntryImageKind = "entry" | "reading";

function extFor(file: File, blob: Blob): string {
    if (blob.type.includes("png")) return "png";
    if (blob.type.includes("webp")) return "webp";
    const fromName = file.name.split(".").pop()?.toLowerCase();
    if (fromName === "png" || fromName === "webp" || fromName === "jpg" || fromName === "jpeg") {
        return fromName === "jpeg" ? "jpg" : fromName;
    }
    return "jpg";
}

/** Downscales huge photos so uploads stay small. Keeps PNG/WebP when transparent. */
export async function compressImage(file: File): Promise<Blob> {
    if (!file.type.startsWith("image/")) {
        throw new Error("Only image files are allowed.");
    }
    if (file.size > MAX_FILE_BYTES) {
        throw new Error("Image is too large (max 10MB).");
    }
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) {
        bitmap.close();
        return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        bitmap.close();
        return file;
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const type = file.type.includes("png") || file.type.includes("webp") ? file.type : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, type, JPEG_QUALITY),
    );
    return blob ?? file;
}

/** Uploads one image. Owner id is the remote uuid when synced, else `local-<id>`. */
export async function uploadEntryImage(
    _userId: string,
    _kind: EntryImageKind,
    _ownerId: string,
    file: File,
): Promise<string> {
    const blob = await compressImage(file);

    const form = new FormData();
    form.append("image", blob, `image.${extFor(file, blob)}`);

    const { url } = await api<{ path: string; url: string }>("/images", {
        method: "post",
        data: form,
    });

    return url;
}

/** Best-effort removal from storage. Never throws. */
export async function deleteEntryImage(url: string): Promise<void> {
    try {
        await api<void>("/images", { method: "delete", data: { path: url } });
    } catch (err) {
        console.warn("[hedraios] image delete failed:", err instanceof Error ? err.message : err);
    }
}
