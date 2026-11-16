export const APPLICATION_VIEWS = ["home", "dashboard", "submissions", "centers", "impact", "learn", "settings", "operations", "admin"] as const;
export type ApplicationView = typeof APPLICATION_VIEWS[number];
export function isApplicationView(value: string): value is ApplicationView {
  return APPLICATION_VIEWS.includes(value as ApplicationView);
}
