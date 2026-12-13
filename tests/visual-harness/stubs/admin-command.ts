/** Harness-only stand-in: the harness page is always viewed by the test Founder. */
export function useCurrentUserRole() { return { isAdmin: true, isPageEditor: false, loaded: true, role: "founder" } as any; }
export async function getFreshAuthHeaders() { return { "content-type": "application/json", authorization: "Bearer harness" }; }
