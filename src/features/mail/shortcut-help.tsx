import { shortcutGroups } from "@/lib/mail/shortcuts";

export function ShortcutHelp() {
  return (
    <div className="wm-shortcut-help">
      {shortcutGroups.map((group) => {
        const labels = [...new Set(group.items.map((item) => item.label))];
        return (
          <section key={group.title} aria-label={group.title + " shortcuts"}>
            <h3>{group.title}</h3>
            <div>
              {labels.map((label) => (
                <div key={label}>
                  <span>{label}</span>
                  <kbd>
                    {group.items
                      .filter((item) => item.label === label)
                      .map((item) => item.display)
                      .join(" or ")}
                  </kbd>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
