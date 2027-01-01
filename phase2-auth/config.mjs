// Public project configuration. Never add a service_role key, OAuth secret, or SMTP credential.
// Keep both switches false until the development Auth settings and safe test recipients are verified.
export const DEV_CONFIG = Object.freeze({
  url: "https://ntpbhvgldbigctrwwlhh.supabase.co",
  publishableKey: "sb_publishable_3T68xYDN6r-PnHAmN1NcgQ_rSTRKxE_",
  emailEnabled: false,
  googleEnabled: false,
  allowedOrigins: ["http://localhost:4173", "http://127.0.0.1:4173"],
  otpLength: 6,
  resendSeconds: 60
});

