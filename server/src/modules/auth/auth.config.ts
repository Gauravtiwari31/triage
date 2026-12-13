/** Everything auth needs from the environment, passed in so tests can use their own values. */
export interface AuthConfig {
  jwtSecret: string;
  /** Session length in seconds: used for both the JWT `exp` and the cookie's Max-Age. */
  sessionTtlSeconds: number;
  bcryptRounds: number;
  /** Secure cookies need HTTPS, so this is on in production only. */
  secureCookies: boolean;
}
