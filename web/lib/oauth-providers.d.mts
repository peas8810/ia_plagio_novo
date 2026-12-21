export type OAuthProvider = 'google'|'github'|'azure'|'facebook';
export const oauthProviders: readonly OAuthProvider[];
export function isOAuthProvider(value: unknown): value is OAuthProvider;
export function enabledOAuthProviders(external: Record<string, unknown>|null|undefined): OAuthProvider[];
export function oauthParams(provider: OAuthProvider, redirect: string, challenge: string): URLSearchParams;

export type OAuthProviderPhase = 'loading'|'ready'|'error';
export function oauthProviderAvailability(phase: OAuthProviderPhase, enabled: readonly OAuthProvider[], provider: OAuthProvider): 'loading'|'error'|'enabled'|'unavailable';
