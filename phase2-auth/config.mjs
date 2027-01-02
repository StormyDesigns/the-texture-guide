// Public project configuration. Never add a service_role key, OAuth secret, or SMTP credential.
// Email delivery verified for the approved test recipient; Google enabled in development Supabase; live OAuth verification pending.
export const DEV_CONFIG = Object.freeze({
  url: "https://ntpbhvgldbigctrwwlhh.supabase.co",
  publishableKey: "sb_publishable_3T68xYDN6r-PnHAmN1NcgQ_rSTRKxE_",
  emailEnabled: true,
  googleEnabled: true,
  allowedOrigins: ["http://localhost:4173", "http://127.0.0.1:4173"],
  otpLength: 6,
  resendSeconds: 60
});

