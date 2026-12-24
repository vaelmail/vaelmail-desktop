import { Popover } from "@base-ui/react/popover";
import { connectionLabel, useConnection } from "@/features/connection/store";
import { bridge } from "@/lib/bridge";
import { Button } from "@/ui/controls";

const explain = {
  connected: "New mail shows up here the moment it arrives.",
  connecting: "Opening a live line to your mailbox.",
  polling: "The live line is down. VaelMail checks for new mail now and then.",
  offline: "You see saved mail. New mail shows up when the connection is back.",
};

export function ConnectionIndicator() {
  const status = useConnection((state) => state.status);
  const online = useConnection((state) => state.online);
  const label = connectionLabel({ status, online });
  const state = online ? status : "offline";

  return (
    <Popover.Root>
      <Popover.Trigger
        className="vx-connection"
        data-state={state}
        aria-label={`Connection: ${label}`}
        title={`Connection: ${label}`}
      >
        <i aria-hidden />
        <span>{label}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} className="wm-menu-positioner">
          <Popover.Popup className="vx-popover" aria-label="Connection">
            <strong>{label}</strong>
            <p>{explain[state]}</p>
            <Button onClick={() => void bridge.realtime.reconnect()}>Connect again</Button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
