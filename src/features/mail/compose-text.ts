export const maxFileBytes = 10 * 1024 * 1024;

export function fileProblem(size: number) {
  return size < 1 || size > maxFileBytes ? "This file is empty or larger than 10 MB." : "";
}

export function linkAddress(raw: string) {
  const value = raw.trim();
  if (!value || /\s/.test(value)) return "";
  if (/^(https?:\/\/|mailto:)[^\s]+$/i.test(value)) return value;
  if (/^[^\s@:/]+@[^\s@:/]+\.[^\s@:/]+$/.test(value)) return "mailto:" + value;
  return /^[^\s:/@]+\.[a-z]{2,}([/?#].*)?$/i.test(value) ? "https://" + value : "";
}

const removedWords: Record<string, string> = {
  place: "where it was taken",
  device: "your phone or camera model",
  date: "when it was made",
  author: "your name",
};

export function removedLines(files: { name: string; status: string; removed?: string[] }[]) {
  return files.flatMap((file) => {
    const words =
      file.status === "cleaned"
        ? (file.removed || []).flatMap((key) => removedWords[key] || [])
        : [];
    return words.length ? ["Removed from " + file.name + ": " + words.join(", ") + "."] : [];
  });
}
