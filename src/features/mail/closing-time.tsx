import { VaelSelect } from "@/ui/select";
import { closingChoices as choices } from "@/lib/mail/closing";

export { closingTime, closingText } from "@/lib/mail/closing";

export function ClosingTime({
  id,
  value,
  onChange,
  open,
}: {
  id: string;
  value: string;
  onChange: (choice: string) => void;
  open?: string | null;
}) {
  return (
    <div className="wm-closing">
      <label htmlFor={id}>How long should it work?</label>
      <VaelSelect id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {open && <option value="keep">{open}</option>}
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </VaelSelect>
      {value && <p>After that, mail to it is turned away. You can open it again any time.</p>}
    </div>
  );
}
