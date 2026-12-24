import {
  AddressBookIcon,
  BuildingsIcon,
  CreditCardIcon,
  EnvelopeIcon,
  GearSixIcon,
  GlobeIcon,
  HardDrivesIcon,
  InfoIcon,
  KeyIcon,
  PencilSimpleIcon,
  ShieldCheckIcon,
  TagIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import type { AppIconName } from "@/lib/desktop/registry";

const icons = {
  mail: EnvelopeIcon,
  compose: PencilSimpleIcon,
  contacts: AddressBookIcon,
  services: BuildingsIcon,
  aliases: TagIcon,
  settings: GearSixIcon,
  person: UserCircleIcon,
  shield: ShieldCheckIcon,
  key: KeyIcon,
  billing: CreditCardIcon,
  data: HardDrivesIcon,
  domains: GlobeIcon,
  about: InfoIcon,
} satisfies Record<AppIconName, unknown>;

export function AppIcon({ icon, size = 20 }: { icon: AppIconName; size?: number }) {
  const Icon = icons[icon];
  return <Icon size={size} aria-hidden />;
}
