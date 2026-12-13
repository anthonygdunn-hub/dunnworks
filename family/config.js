/* Dunn Hub — Supabase connection.
 * The publishable key is meant to be public. Row level security on the fam_* tables
 * means only email addresses on the family list can read or change anything.
 */
window.FAM = {
  url: 'https://acdpgarasgfhvupzsbxf.supabase.co',
  key: 'sb_publishable_OWTVpDyadL1lITnCp4gfAQ_EZxVHldY',
  calFn: 'fam-cal',
  moneyVapid: 'BNYNzYmhMiZNfz_iBpoUHrt4WdFQYltHhps7wK05Z520eM1BrK0hoQRJWS4WXnZkWnG2ExEuLCaD6kJyHvQodNI' // public key for Money phone alerts
};
