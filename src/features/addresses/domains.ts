export const cleanDomains = (text: string) => [
  ...new Set(
    text
      .toLowerCase()
      .split(/[\s,;]+/)
      .map((part) => part.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0] ?? "")
      .map((part) => part.slice(part.lastIndexOf("@") + 1).replace(/^www\.|[.>)]+$/g, ""))
      .filter(Boolean),
  ),
];
