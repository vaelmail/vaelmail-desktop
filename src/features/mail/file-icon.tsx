import {
  FileArchiveIcon,
  FileAudioIcon,
  FileCodeIcon,
  FileIcon as PlainFileIcon,
  FileImageIcon,
  FilePdfIcon,
  FileTextIcon,
  FileVideoIcon,
  FileXlsIcon,
  type Icon,
} from "@phosphor-icons/react";

const byKind: [RegExp, Icon, string][] = [
  [/^image\//, FileImageIcon, "image"],
  [/^audio\//, FileAudioIcon, "media"],
  [/^video\//, FileVideoIcon, "media"],
  [/pdf/, FilePdfIcon, "pdf"],
  [/zip|compressed|tar|rar|7z/, FileArchiveIcon, "archive"],
  [/sheet|excel|csv/, FileXlsIcon, "sheet"],
  [/json|xml|javascript|html/, FileCodeIcon, "code"],
  [/^text\/|document|word/, FileTextIcon, "text"],
];

export function FileIcon({ type, name }: { type: string; name: string }) {
  const [, Glyph, kind] = byKind.find(([pattern]) => pattern.test(type || name)) ?? [
    null,
    PlainFileIcon,
    "other",
  ];
  return (
    <span className="wm-file-icon" data-kind={kind} aria-hidden>
      <Glyph size={22} weight="duotone" />
    </span>
  );
}
