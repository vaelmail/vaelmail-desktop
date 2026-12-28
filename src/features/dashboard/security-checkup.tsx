import { useQuery } from "@tanstack/react-query";
import { securityCheckup } from "@/lib/encryption/api";
import { MailLink } from "@/ui/controls";
import { checklist, checkupHref, checkupScore } from "./checkup-items";

const gaps = new Set(["second_factor", "passkey", "recovery_codes"]);
const verb = (label: string) => (label === "Rotate" ? "Replace" : label);

export function Checkup() {
  const checkup = useQuery({
    queryKey: ["security-checkup"],
    queryFn: ({ signal }) => securityCheckup(signal),
    retry: false,
  });
  const { missing } = checkupScore(
    checklist(checkup.data || []).filter((item) => gaps.has(item.id)),
  );
  if (!missing.length) return null;
  return (
    <section className="wm-notice wm-checkup" aria-label="Worth a look">
      <ul>
        {missing.map((item) => {
          const href = checkupHref(item.action?.href);
          return (
            <li key={item.id}>
              <span>
                <strong>{item.title}.</strong> {item.detail}
              </span>
              {href && item.action && (
                <MailLink className="wm-link" href={href}>
                  {verb(item.action.label)}
                </MailLink>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
