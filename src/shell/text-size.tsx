import { setTextSize, useTextSize, type TextSize } from "@/lib/desktop/text-size";

const choices: { value: TextSize; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "large", label: "Large" },
  { value: "xl", label: "Extra large" },
];

export function TextSizeChoice() {
  const size = useTextSize();
  return (
    <fieldset className="vx-text-size">
      <legend>Text size</legend>
      <div>
        {choices.map((choice) => (
          <label key={choice.value} data-size={choice.value}>
            <input
              type="radio"
              name="text-size"
              value={choice.value}
              checked={size === choice.value}
              onChange={() => setTextSize(choice.value)}
            />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
      <p>Changes every window on this device.</p>
    </fieldset>
  );
}
