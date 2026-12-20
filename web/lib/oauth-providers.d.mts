export type OAuthProvider = 'google'|'facebook'|'github'|'azure'|'apple';
export const oauthProviders: readonly OAuthProvider[];
export function isOAuthProvider(value: unknown): value is OAuthProvider;
export function enabledOAuthProviders(external: Record<string, unknown>|null|undefined): OAuthProvider[];
export function oauthParams(provider: OAuthProvider, redirect: string, challenge: string): URLSearchParams;
