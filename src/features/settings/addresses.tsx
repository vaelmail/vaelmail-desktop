import { useMail } from "@/features/mailbox/context";
import { ProductionDomains } from "@/features/mail/production-domains";
import { copyAddress } from "@/shell/commands";
import { Button, MailLink } from "@/ui/controls";
import { Set, SettingRow } from "@/ui/setting-row";

export function AddressSettings() {
  const { data } = useMail();
  const { aliases } = data.resources;
  return (
    <>
      <Set title="Your addresses">
        <SettingRow title={data.mailbox.address} anchor="main address">
          <Button onClick={() => copyAddress(data.mailbox.address)}>Copy</Button>
        </SettingRow>
        <SettingRow
          title={aliases.length === 1 ? "1 more address" : `${aliases.length} more addresses`}
          anchor="aliases"
        >
          <MailLink className="wm-button" href="/webmail/aliases">
            Open Addresses
          </MailLink>
        </SettingRow>
      </Set>
      <ProductionDomains />
    </>
  );
}
