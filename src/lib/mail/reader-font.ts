const unicodeRange =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";

const face = (weight: number, source: string) =>
  `@font-face{font-family:'IBM Plex Sans';font-style:normal;font-weight:${weight};font-display:swap;src:url(${source}) format('woff2');unicode-range:${unicodeRange}}`;

export async function readerFontCss(): Promise<string> {
  const [regular, strong] = await Promise.all([
    import("@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?inline"),
    import("@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2?inline"),
  ]);
  return face(400, regular.default) + face(600, strong.default);
}
