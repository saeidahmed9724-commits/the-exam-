// Community links used across the site.
//
// The WhatsApp invite is Saeid's own group (Dec 23, 2026). Every WhatsApp
// entry point on the site points here, even when an older channel link is
// still stored in the site settings or in a student's localStorage copy.

export const COMMUNITY_GROUP_URL =
  'https://chat.whatsapp.com/Dgy1pRhV713C962dkSBtU2?s=cl&p=a&iam=2';

// Old links that used to sit in the settings (updates channel + personal number).
const LEGACY_WHATSAPP_MARKERS = ['CQ2Q9tCKEya23tC89UCNEE', '201225854231'];

// The admin's own WhatsApp (Saeid, the person responsible for the platform).
// Used ONLY by the blocked-screen «تواصل مع الإدارة» button: a blocked student
// writes to him directly, not to the community group.
export const ADMIN_WHATSAPP_NUMBER = '201225854231';
export const ADMIN_WHATSAPP_URL = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}`;
const ADMIN_CONTACT_TEXT = 'السلام عليكم، حسابي موقوف على منصة الامتحان وأحتاج مراجعة الحظر.';

/** Blocked-screen contact link: his chat, with a short prefilled line. */
export function adminContactUrl(): string {
  return `${ADMIN_WHATSAPP_URL}?text=${encodeURIComponent(ADMIN_CONTACT_TEXT)}`;
}

/**
 * Returns the group invite for any stored WhatsApp link that is empty or one of
 * the legacy ones, so a stale saved setting can never send students elsewhere.
 */
export function communityGroupUrl(stored?: string | null): string {
  const value = (stored || '').trim();
  if (!value) return COMMUNITY_GROUP_URL;
  if (LEGACY_WHATSAPP_MARKERS.some((marker) => value.includes(marker))) return COMMUNITY_GROUP_URL;
  return value;
}
