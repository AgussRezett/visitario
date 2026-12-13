// Where in Visitario each thing is, for Vito to offer as a link ("Ver jornada de Diego").
// Only these paths: the app opens them; anything else Vito writes is plain text.
export const links = {
  memberDay: (personId: string, date: string) => `/s/today/${personId}?date=${date}`,
  store: (storeId: string) => `/stores/${storeId}`,
  review: (visitId: string) => `/review/${visitId}`,
  issues: () => '/s/issues',
  assign: () => '/s/assign',
  reports: () => '/s/reports',
  directory: () => '/s/stores',
  reviewList: () => '/s/review',
  team: (date: string) => `/s/today?date=${date}`,
}
