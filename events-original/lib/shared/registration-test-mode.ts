export function registrationTestEnabled(host: string, env = process.env) {
  return env.EVENTS_ORIGINAL_TEST === "true" && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
}
