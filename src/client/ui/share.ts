import { note } from "./dom.ts";

const touch = () => matchMedia("(pointer: coarse)").matches;

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Phones get their own share sheet. Everything else gets the clipboard. */
export async function shareLink(url: string, text: string, done: string) {
  if (touch() && navigator.share) {
    try {
      return await navigator.share({ title: "Long Spoons", text, url });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  note((await copy(url)) ? done : url, 4);
}

export async function sharePicture(blob: Blob, name: string, url: string | null, text: string) {
  const file = new File([blob], `${name}.png`, { type: "image/png" });
  if (touch() && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file], title: "Long Spoons", text, ...(url ? { url } : {}) });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
  note(url && (await copy(url)) ? "Picture saved. The link is on your clipboard too." : "Picture saved.", 4);
}
