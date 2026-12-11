import type { Agent } from 'supertest';

/** Logs the agent in through the dev-login route (needs NODE_ENV!=production and DEV_LOGIN=1 when the app was created). */
export async function loginAs(agent: Agent, email: string): Promise<void> {
  const res = await agent.get('/auth/dev-login').query({ email });
  if (res.status !== 302 || res.headers.location !== '/') {
    throw new Error(`loginAs(${email}) failed: ${res.status} ${res.headers.location ?? ''}`);
  }
}
