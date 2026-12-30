/** Client-safe referral helpers (no server imports). */

/** Cookie that remembers the ?ref= invite code until the visitor signs up. */
export const REFERRAL_COOKIE = "ks_ref";
/** Long enough to look around before joining; short enough not to credit a stale link. */
export const REFERRAL_COOKIE_DAYS = 30;

export const inviteUrl = (siteUrl: string, code: string) => `${siteUrl.replace(/\/$/, "")}/?ref=${encodeURIComponent(code)}`;

export interface ReferralProgress {
  url: string;
  /** People who signed up with the link. */
  joined: number;
  /** ...whose first verified review is approved. */
  reviewed: number;
  /** Friends needed for the one-time milestone bonus. */
  goal: number;
  /** Days before earned points can be used. */
  holdDays: number;
  points: {
    /** Both people, when the friend's first verified review is approved. */
    each: number;
    milestone: number;
    /** The inviter, when the friend signs up. */
    join: number;
    /** The friend, on signing up. */
    welcome: number;
  };
}

/** The WhatsApp message in Hinglish, offered next to the site-language one ("refer.msg*"). */
export const hinglishMessage = (withProof: boolean, url: string) =>
  withProof
    ? `Maine KiraayaSense par bill/UPI proof ke saath review daala hai, aur iske points bhi mil rahe hain. Mere link se join karke apne PG, college ya workplace ka 1 verified review daalo, hum dono ko bonus points milenge: ${url}`
    : `KiraayaSense par PG, college aur workplace ke sachche, proof waale reviews milte hain. Mere link se join karke 1 verified review daalo, hum dono ko bonus points milenge: ${url}`;
