import type { Authenticity, EmailRender, MailCategory, Recipient } from "@/lib/mail/types";

export type Seed = {
  id: string;
  from: Recipient;
  subject: string;
  minutes: number;
  preview: string;
  html: string;
  text?: string;
  unread?: boolean;
  starred?: boolean;
  labels?: string[];
  folder?: string;
  to?: string;
  files?: { name: string; type: string; bytes: number }[];
  designed?: boolean;
  css?: string;
  images?: string[];
  trackers?: number;
  code?: string;
  categories?: MailCategory[];
  verdict?: Authenticity["verdict"];
  warnings?: string[];
  outgoing?: boolean;
  contentType?: string;
  replies?: { from: Recipient; html: string; minutes: number; outgoing?: boolean }[];
};

const me: Recipient = { name: "River", email: "river@vael.email" };
const day = 60 * 24;

const orderCss = `
.o-wrap{background:#eef1ea;padding:28px 12px;font-family:Helvetica,Arial,sans-serif;color:#20261d}
.o-card{max-width:560px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden}
.o-head{background:#26361f;color:#e9f3d8;padding:26px 30px;font-size:22px;font-weight:700}
.o-body{padding:26px 30px;line-height:1.55;font-size:15px}
.o-item{width:100%;border-top:1px solid #e3e7dc;padding:14px 0}
.o-total{font-weight:700;font-size:17px;text-align:right}
.o-button{display:inline-block;background:#4e7a2e;color:#fff;border-radius:8px;padding:12px 20px;text-decoration:none;font-weight:700}
.o-foot{color:#79826f;font-size:12px;padding:18px 30px 28px}`;

const orderHtml = `<div class="o-wrap"><div class="o-card"><div class="o-head">Field Notes</div><div class="o-body"><p>Hi River,</p><p>Your order <strong>#40218</strong> left our workshop this morning. It should arrive on Friday.</p><img data-vael-image="img1" alt="Two pocket notebooks" width="500" height="180" style="border-radius:10px"><table class="o-item"><tr><td>Pocket notebook, dot grid × 2</td><td class="o-total">€ 24.00</td></tr></table><table class="o-item"><tr><td>Shipping</td><td class="o-total">€ 4.50</td></tr></table><p><a class="o-button" href="https://fieldnotes.example/track/40218">Track the parcel</a></p></div><div class="o-foot">You get this because you bought something from us. No account needed.</div></div></div>`;

const digestCss = `
.d{max-width:600px;margin:0 auto;padding:30px 18px;font-family:Georgia,serif;color:#1f2420;line-height:1.65}
.d h1{font-size:30px;line-height:1.15;margin:0 0 6px}
.d h2{font-size:20px;margin:30px 0 6px}
.d .k{font:700 11px Helvetica,Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5b7a3b}
.d hr{border:0;border-top:1px solid #dfe3d8;margin:26px 0}`;

const digestHtml = `<div class="d"><p class="k">Workshop Weekly, issue 118</p><h1>Slow glue, sharp tools and one very patient chair</h1><p>This week we repair a chair that was given up on three times, and we ask why nobody sharpens a chisel before they need it.</p><img data-vael-image="img1" alt="A chair on a workbench" width="560" height="240"><hr><h2>The chair</h2><p>The back leg had been glued with whatever was nearest. Undoing that took longer than the repair itself. The lesson is an old one: use something the next person can take apart.</p><h2>Five minutes for your chisels</h2><p>A flat stone, a drop of oil, twenty strokes. If you do it on Sunday you will not notice it. If you do not, you will notice it on Monday.</p><h2>From the letters</h2><p>Ines asks whether beeswax is enough for a table that small children use. Short answer: yes, if you like doing it twice a year.</p><hr><p>See you next week.</p></div>`;

export const seeds: Seed[] = [
  {
    id: "t1",
    from: { name: "Mara Ellis", email: "mara@example.org" },
    subject: "A few thoughts for Friday",
    minutes: 12,
    preview: "I walked the route again this morning and I think we should start at the mill.",
    html: "<p>Hi River,</p><p>I walked the route again this morning and I think we should start at the mill, not at the bridge. It adds ten minutes, but the light is much better before nine.</p><p>Three small things to decide:</p><ul><li>Who brings the big thermos?</li><li>Do we wait for Noah or let him catch up?</li><li>Rain plan: the barn, or do we just get wet?</li></ul><p>No rush. Tonight is fine.</p><p>Mara</p>",
    unread: true,
    starred: true,
    labels: ["l1"],
    replies: [
      {
        from: me,
        outgoing: true,
        minutes: 9,
        html: "<p>The mill it is. I'll bring the thermos, and my vote is for getting wet.</p>",
      },
      {
        from: { name: "Mara Ellis", email: "mara@example.org" },
        minutes: 4,
        html: "<p>Ha, noted. I'll tell Noah to bring a second pair of socks.</p><p>See you at eight?</p>",
      },
    ],
  },
  {
    id: "t2",
    from: { name: "Field Notes", email: "orders@fieldnotes.example" },
    subject: "Your order is on its way",
    minutes: 80,
    preview: "Order #40218 left our workshop this morning. It should arrive on Friday.",
    html: orderHtml,
    css: orderCss,
    designed: true,
    images: ["img1"],
    trackers: 2,
    unread: true,
    to: "shop.k4d2@vael.pw",
    categories: ["receipts"],
  },
  {
    id: "t3",
    from: { name: "Harbor Sign-in", email: "no-reply@harbor.example" },
    subject: "Your sign-in code",
    minutes: 95,
    preview: "Use 481 902 to finish signing in. It works for ten minutes.",
    html: "<p>Use this code to finish signing in:</p><h2>481 902</h2><p>It works for ten minutes. If this was not you, you can ignore this message.</p>",
    unread: true,
    code: "481902",
    categories: ["codes", "security"],
  },
  {
    id: "t4",
    from: { name: "Noah Bennett", email: "noah@example.org" },
    subject: "The weekend route",
    minutes: 190,
    preview: "Map and packing list attached. The second page is optional, I promise.",
    html: "<p>Map and packing list attached. The second page is optional, I promise.</p><p>I'll come in from the north side, so if I'm late, start without me.</p>",
    unread: true,
    files: [
      { name: "weekend-route.pdf", type: "application/pdf", bytes: 1_240_000 },
      { name: "packing-list.txt", type: "text/plain", bytes: 1_800 },
      { name: "mill.jpg", type: "image/jpeg", bytes: 842_000 },
    ],
  },
  {
    id: "t5",
    from: { name: "Workshop Weekly", email: "digest@workshop.example" },
    subject: "Slow glue, sharp tools and one very patient chair",
    minutes: 420,
    preview: "This week we repair a chair that was given up on three times.",
    html: digestHtml,
    css: digestCss,
    designed: true,
    images: ["img1"],
    trackers: 1,
    starred: true,
    categories: ["newsletters"],
  },
  {
    id: "t6",
    from: { name: "Ines Duarte", email: "ines@studio-duarte.example" },
    subject: "Draft contract, second round",
    minutes: day + 60,
    preview: "I changed the two points we talked about. Could you check section four?",
    html: "<p>Hello River,</p><p>I changed the two points we talked about. Could you check section four? The dates are yours, the rest is boilerplate.</p><blockquote>Both sides may end this agreement with thirty days notice, in writing.</blockquote><p>If that works for you I'll send the clean version tomorrow.</p><p>Best,<br>Ines</p>",
    labels: ["l1"],
    files: [{ name: "contract-v2.pdf", type: "application/pdf", bytes: 318_000 }],
  },
  {
    id: "t7",
    from: { name: "PayPaI Support", email: "service@paypa1-verify.example" },
    subject: "Your account is limited",
    minutes: day + 180,
    preview: "We noticed something unusual. Confirm your details within 24 hours.",
    html: '<p>Dear customer,</p><p>We noticed something unusual. <a href="https://paypa1-verify.example/login" data-vael-warning="1" data-vael-original="https://paypa1-verify.example/login">https://www.paypal.com/confirm</a></p><p>You have 24 hours.</p>',
    verdict: "spoofed",
    warnings: ["This message pretends to come from somebody else."],
  },
  {
    id: "t8",
    from: { name: "The Reading Room", email: "hello@readingroom.example" },
    subject: "Something worth keeping",
    minutes: day * 2,
    preview: "Three short books for long evenings, picked by people who read slowly.",
    html: "<p>Three short books for long evenings, picked by people who read slowly.</p><ol><li>One about a lighthouse</li><li>One about bread</li><li>One about nothing much, which is the best of the three</li></ol>",
    categories: ["newsletters"],
  },
  {
    id: "t9",
    from: { name: "GitHub", email: "noreply@github.com" },
    subject: "[orchard/seedbank] Release 2.4.0",
    minutes: day * 2 + 120,
    preview: "Faster imports, a smaller cache and one long overdue rename.",
    html: "<h2>Release 2.4.0</h2><ul><li>Imports are about three times faster</li><li>The cache is half the size</li><li><code>fetchAll</code> is now called <code>list</code></li></ul><pre>npm install seedbank@2.4.0</pre>",
    labels: ["l2"],
    to: "code@vael.pw",
  },
  {
    id: "t10",
    from: { name: "Studio Supply", email: "receipts@studiosupply.example" },
    subject: "Your receipt from Studio Supply",
    minutes: day * 3,
    preview: "Thank you. € 38.20 paid by card.",
    html: "<p>Thank you for your order.</p><table><tr><td>Linen thread, 3 spools</td><td>€ 21.00</td></tr><tr><td>Bone folder</td><td>€ 17.20</td></tr><tr><td><strong>Total</strong></td><td><strong>€ 38.20</strong></td></tr></table>",
    categories: ["receipts"],
    to: "shop.k4d2@vael.pw",
  },
  {
    id: "t11",
    from: { name: "Jun Park", email: "jun@example.net" },
    subject: "Photos from the coast",
    minutes: day * 4,
    preview: "Finally sorted them. The one with the dog is for your wall.",
    html: "<p>Finally sorted them. The one with the dog is for your wall.</p><p>Jun</p>",
    starred: true,
    files: [
      { name: "coast-01.jpg", type: "image/jpeg", bytes: 2_400_000 },
      { name: "coast-02.jpg", type: "image/jpeg", bytes: 2_100_000 },
    ],
  },
  {
    id: "t12",
    from: { name: "City Library", email: "loans@library.example" },
    subject: "Two books are due on Monday",
    minutes: day * 5,
    preview: "You can keep them for two more weeks if nobody is waiting.",
    html: "<p>Two books are due on Monday. You can keep them for two more weeks if nobody is waiting.</p>",
  },
  {
    id: "t13",
    from: { name: "Mara Ellis", email: "mara@example.org" },
    subject: "Soup recipe, as promised",
    minutes: day * 6,
    preview: "Do not skip the lemon. I mean it.",
    html: "<p>Do not skip the lemon. I mean it.</p><ol><li>Soften two onions, slowly</li><li>Lentils, stock, a bay leaf</li><li>Forty minutes, lid half on</li><li>Lemon at the very end</li></ol>",
    folder: "f1",
  },
  {
    id: "t14",
    from: { name: "Rail Pass", email: "tickets@railpass.example" },
    subject: "Your ticket for 2 January",
    minutes: day * 7,
    preview: "Coach 7, seat 42. Show this mail or the attached ticket.",
    html: "<p>Coach 7, seat 42. Show this mail or the attached ticket.</p>",
    files: [{ name: "ticket.pdf", type: "application/pdf", bytes: 96_000 }],
    categories: ["receipts"],
  },
  {
    id: "t15",
    from: { name: "Otto Lindqvist", email: "otto@example.com" },
    subject: "Re: the old piano",
    minutes: day * 9,
    preview: "It is still in tune, more or less. Mostly less.",
    html: "<p>It is still in tune, more or less. Mostly less.</p><p>Come and try it whenever you like.</p>",
  },
  {
    id: "s1",
    from: me,
    outgoing: true,
    to: "ines@studio-duarte.example",
    subject: "Re: Draft contract",
    minutes: day + 300,
    preview: "Two small changes, then I'm happy to sign.",
    html: "<p>Two small changes, then I'm happy to sign.</p>",
    folder: "sent",
  },
  {
    id: "s2",
    from: me,
    outgoing: true,
    to: "jun@example.net",
    subject: "The dog photo",
    minutes: day * 4 + 30,
    preview: "It is already on the wall.",
    html: "<p>It is already on the wall.</p>",
    folder: "sent",
  },
  {
    id: "a1",
    from: { name: "Harbor", email: "news@harbor.example" },
    subject: "What changed this autumn",
    minutes: day * 30,
    preview: "Quieter notifications and a new export.",
    html: "<p>Quieter notifications and a new export.</p>",
    folder: "archive",
  },
  {
    id: "j1",
    from: { name: "Prize Office", email: "win@lucky-draw.example" },
    subject: "You have been selected!!!",
    minutes: day * 1.5,
    preview: "Claim it now, today only.",
    html: "<p>Claim it now, today only.</p>",
    folder: "spam",
    verdict: "unverified",
  },
];

export function renderOf(seed: Seed): EmailRender {
  return {
    version: 1,
    html: seed.html,
    css: seed.css ?? "",
    designed: !!seed.designed,
    resources: (seed.images ?? []).map((id) => ({ id, kind: "remote", width: 560, height: 240 })),
    warnings: seed.warnings ?? [],
    blockedTrackers: seed.trackers ?? 0,
  } as unknown as EmailRender;
}

export function plainOf(html: string): string {
  return html
    .replace(/<(br|\/p|\/li|\/h\d|\/tr)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .trim();
}

export { me };
