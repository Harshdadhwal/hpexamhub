/**
 * HP Exam Hub - Centralized Google Sheets & Site Configuration
 *
 * HOW TO CONNECT YOUR GOOGLE SHEET (works 100% on GitHub Pages):
 * 1. Create a Google Sheet with tabs: exams, mock_tests, questions, jobs, books, papers, links, settings
 * 2. Click Share -> General access -> "Anyone with the link" (Viewer)
 *    (OR File -> Share -> Publish to web -> CSV)
 * 3. Paste EITHER your Sheet ID OR your full Google Sheet share link into `googleSheetId` below:
 *    Example ID:  1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms
 *    Example URL: https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit?usp=sharing
 * 4. Push to GitHub. Any edits you make in Google Sheets update the live website automatically!
 */
window.HPEXAMHUB_CONFIG = {
  googleSheetId: "1Vg7AECTRyuNo3wxduHQv_-QBcUI-LHL7rcRfBOPbMRg",

  tabs: {
    jobs: "jobs",
    exams: "exams",
    mockTests: "mock_tests",
    questions: "questions",
    books: "books",
    papers: "papers",
    links: "links",
    settings: "settings"
  },

  // Optional: If you use "Publish to web" per tab, paste individual CSV URLs here.
  publishedCsvUrls: {
    jobs: "",
    exams: "",
    mockTests: "",
    questions: "",
    books: "",
    papers: "",
    links: "",
    settings: ""
  },

  // Cache duration in minutes for Google Sheet CSV responses (5 min default; pass ?refresh=1 in URL to force reload)
  cacheMinutes: 5,

  // Ethical Ad-Free Monetization & Community Defaults (can be overridden by 'settings' tab in Google Sheets)
  monetization: {
    upiId: "", // e.g. "yourupi@okicici" — leave blank to link to /contact.html#support
    upiName: "HP Exam Hub",
    supportTitle: "Support Free Education in Himachal Pradesh",
    supportNote: "HP Exam Hub provides every previous year paper, job alert, and mock test 100% free without banner ads. If our resources helped your preparation, you can support server & domain costs.",
    telegramUrl: "https://t.me/hpexamhub",
    contactEmail: "contact@hpexamhub.in",
    formHelpEnabled: true,
    formHelpTitle: "Need Help Filling Any HP Govt Form?",
    formHelpDescription: "Stuck with photo/signature resizing, CGPA-to-% conversion, or online portal upload? Request step-by-step form assistance.",
    sponsorEnabled: false,
    sponsorBadge: "Education Partner",
    sponsorTitle: "",
    sponsorDescription: "",
    sponsorUrl: "",
    sponsorCta: "Explore"
  }
};
