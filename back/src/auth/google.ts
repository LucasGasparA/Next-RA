import { OAuth2Client } from 'google-auth-library';

export interface GoogleIdentity {
  email: string;
  emailVerified: boolean;
  name: string;
}


/** Exchanges the authorization code and verifies the ID token (audience = GOOGLE_CLIENT_ID). */
export async function exchangeCodeForIdentity(code: string, redirectUri: string): Promise<GoogleIdentity> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('Google OAuth not configured');
  const client = new OAuth2Client(clientId, clientSecret, redirectUri);
  const { tokens } = await client.getToken({ code, redirect_uri: redirectUri });
  if (!tokens.id_token) throw new Error('Missing id_token');
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
  const p = ticket.getPayload();
  if (!p?.email) throw new Error('Missing email in id_token');
  return { email: p.email, emailVerified: p.email_verified === true, name: p.name ?? p.email };
}
