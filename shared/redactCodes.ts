// Seann, Dec 2: owners never send verification codes to TownGrid, and anything that looks like
// one is hidden before a text or email is saved in the CRM (Inbox, client timeline).
//
// A "code" is:
//  - Google's style, G-123456, anywhere
//  - a 4–8 digit number (also written 123-456 or 123 456) that sits within a few words of
//    "code", "verification", "verify", "passcode", "PIN", "OTP" or "one-time"
// Plain numbers far from those words (prices, phone numbers, zip codes, years) are left alone.

export const CODE_HIDDEN = "[code hidden]";

const CODE_WORDS = /\b(codes?|verification|verify|verifying|passcode|pin|otp|one[- ]time)\b/i;
const NUMBER = /\b\d{3}[- ]\d{3}\b|\b\d{4,8}\b/g;
const NEAR = 40; // characters on either side

export function redactCodes(text: string | null | undefined): string {
  if (!text) return text ?? "";
  let out = text.replace(/\bG-\d{4,8}\b/g, CODE_HIDDEN);
  out = out.replace(NUMBER, (match, ...rest) => {
    const offset = rest[rest.length - 2] as number;
    const source = rest[rest.length - 1] as string;
    const around = source.slice(Math.max(0, offset - NEAR), offset + match.length + NEAR);
    return CODE_WORDS.test(around) ? CODE_HIDDEN : match;
  });
  return out;
}
