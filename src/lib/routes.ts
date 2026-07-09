export const routes = {
  home: "/",
  login: "/login",
  register: "/register",
  concepts: "/concepts",
  feedback: "/feedback",
  settings: "/settings",
  share: (token: string) => `/share/${token}`,
  concept: (conceptId: string) => `/concepts/${conceptId}`,
  review: (conceptId: string) => `/concepts/${conceptId}/review`,
};

