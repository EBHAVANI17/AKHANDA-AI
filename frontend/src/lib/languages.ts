// English plus the 22 Eighth Schedule languages. Keep in step with backend/app/services/languages.py
export const LANGUAGES = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिन्दी (Hindi)" },
  { code: "bn-IN", label: "বাংলা (Bengali)" },
  { code: "te-IN", label: "తెలుగు (Telugu)" },
  { code: "mr-IN", label: "मराठी (Marathi)" },
  { code: "ta-IN", label: "தமிழ் (Tamil)" },
  { code: "ur-IN", label: "اردو (Urdu)" },
  { code: "gu-IN", label: "ગુજરાતી (Gujarati)" },
  { code: "kn-IN", label: "ಕನ್ನಡ (Kannada)" },
  { code: "ml-IN", label: "മലയാളം (Malayalam)" },
  { code: "od-IN", label: "ଓଡ଼ିଆ (Odia)" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ (Punjabi)" },
  { code: "as-IN", label: "অসমীয়া (Assamese)" },
  { code: "mai-IN", label: "मैथिली (Maithili)" },
  { code: "sat-IN", label: "ᱥᱟᱱᱛᱟᱲᱤ (Santali)" },
  { code: "ks-IN", label: "کٲشُر (Kashmiri)" },
  { code: "ne-IN", label: "नेपाली (Nepali)" },
  { code: "sd-IN", label: "सिन्धी (Sindhi)" },
  { code: "kok-IN", label: "कोंकणी (Konkani)" },
  { code: "doi-IN", label: "डोगरी (Dogri)" },
  { code: "mni-IN", label: "ꯃꯩꯇꯩꯂꯣꯟ (Manipuri)" },
  { code: "brx-IN", label: "बर' (Bodo)" },
  { code: "sa-IN", label: "संस्कृतम् (Sanskrit)" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

/** Kashmiri and Urdu are written right to left. Sindhi here uses Devanagari. */
export const RTL: readonly LanguageCode[] = ["ur-IN", "ks-IN"];
