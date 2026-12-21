// Explicit provider allowlist; never forward arbitrary provider or scope values.
export const oauthProviders = Object.freeze(['google','github','azure','facebook']);
export function isOAuthProvider(value) {
  return typeof value === 'string' && oauthProviders.includes(value);
}
export function enabledOAuthProviders(external) {
  return oauthProviders.filter(provider => external?.[provider] === true);
}
export function oauthParams(provider, redirect, challenge) {
  if (!isOAuthProvider(provider)) throw new Error('INVALID_PROVIDER');
  const q = new URLSearchParams({provider,redirect_to:redirect,code_challenge:challenge,code_challenge_method:'s256'});
  if (provider === 'google') q.set('prompt','select_account');
  if (provider === 'azure' || provider === 'facebook') q.set('scopes','email');
  if (provider === 'github') q.set('scopes','user:email');
  return q;
}

// A provider is not unavailable until the server has returned a successful status.
export function oauthProviderAvailability(phase, enabled, provider) {
  if (phase === 'loading') return 'loading';
  if (phase !== 'ready') return 'error';
  return enabled.includes(provider) ? 'enabled' : 'unavailable';
}
