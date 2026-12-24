import {
  aliasDomains,
  receiveOnlyAliasDomains,
  defaultAliasDomain,
  defaultSignupDomain,
  signupDomains,
} from "./mail-domains";

const join = (items: readonly string[]) =>
  items.length < 2
    ? items.join("")
    : items.slice(0, -1).join(", ") + " or " + items[items.length - 1];
const at = (items: readonly string[]) => items.map((domain) => "@" + domain);

export const mainDomainsAt = join(at(signupDomains));
export const aliasDomainsAt = join(at(aliasDomains));
const mainDomains = join(signupDomains);
const defaultMain = "@" + defaultSignupDomain;
const sendingAliasesAt = at(
  aliasDomains.filter((domain) => !receiveOnlyAliasDomains.includes(domain)),
).join(" and ");
export const defaultAlias = "@" + defaultAliasDomain;

export const aliasSendingSentence = `On Plus, active aliases on ${sendingAliasesAt} can also send. Aliases on ${defaultAlias} and addresses on your own domain only receive.`;
export const chooseAddressSentence = `Choose an address and a domain (${mainDomains}; ${defaultSignupDomain} is the default).`;
export const whichDomainAnswer = `vaelmail.com is the website and webmail. Your main address is on ${mainDomainsAt}; ${defaultMain} is the default and is for main addresses only. Aliases are on ${aliasDomainsAt}; ${defaultAlias} is the default and is for aliases only. ${aliasSendingSentence}`;
