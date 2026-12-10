/**
 * HP Exam Hub - Centralized Google Sheets & Site Configuration
 *
 * Connected Google Sheet tabs:
 *   current_affairs, daily_quizzes, exams, mock_tests, questions, jobs, books, papers, links, settings
 */
window.HPEXAMHUB_CONFIG = {
  googleSheetId: "1Vg7AECTRyuNo3wxduHQv_-QBcUI-LHL7rcRfBOPbMRg",

  tabs: {
    currentAffairs: "current_affairs",
    dailyQuizzes: "daily_quizzes",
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
    currentAffairs: "",
    dailyQuizzes: "",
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

  // Support & Community Defaults (overridden by 'settings' tab in Google Sheets)
  monetization: {
    upiId: "",
    upiName: "HP Exam Hub",
    supportTitle: "Support HP Exam Hub",
    supportNote: "If these study materials, current affairs updates, and practice tests helped your preparation, you can support domain and maintenance costs or volunteer by sharing notes.",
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
