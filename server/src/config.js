const env = process.env;

if (!env.WEBHOOK_SECRET) throw new Error('WEBHOOK_SECRET is not set');

export const config = {
  port: Number(env.PORT ?? 4100),
  webhookSecret: env.WEBHOOK_SECRET,
  redisUrl: env.REDIS_URL ?? 'redis://localhost:6380',
  discordToken: env.DISCORD_TOKEN,
  discordChannelId: env.DISCORD_CHANNEL_ID,
  dashboardUrl: env.DASHBOARD_URL ?? 'http://localhost:4100',
  // Only the drills turn these off, to compare against a setup without them
  dedup: env.DEDUP !== 'off',
  escalation: env.ESCALATION !== 'off',
};
