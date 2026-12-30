import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
} from 'discord.js';
import { config } from './config.js';
import { db } from './db.js';
import { acknowledgeIncident, resolveIncident } from './incidents.js';
import { getRunbook, queueStep } from './runbooks.js';

const COLORS = { SEV1: 0xc62828, SEV2: 0xd9730d, SEV3: 0x5f6b7a };

let client;

export async function startDiscord() {
  if (!config.discordToken || !config.discordChannelId) {
    console.log('Discord is not configured, pages will only show in the dashboard');
    return;
  }
  client = new Client({ intents: [GatewayIntentBits.Guilds] });
  client.on(Events.InteractionCreate, (interaction) =>
    handleButton(interaction).catch((error) => console.error('Discord button failed:', error.message)),
  );
  await client.login(config.discordToken);
}

export async function buildPage(incident, person) {
  const mention = person ? (person.discordId ? `<@${person.discordId}>` : `**${person.name}**`) : '@here';
  const { steps } = await getRunbook(incident.alertName);

  const button = (id, label, style) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  const rows = [
    new ActionRowBuilder().addComponents(
      button(`ack:${incident.id}`, 'Acknowledge', ButtonStyle.Primary),
      button(`resolve:${incident.id}`, 'Resolve', ButtonStyle.Success),
    ),
  ];
  if (steps.length > 0) {
    rows.push(
      new ActionRowBuilder().addComponents(
        steps.slice(0, 5).map((step) => button(`run:${incident.id}:${step.action}`, step.label, ButtonStyle.Secondary)),
      ),
    );
  }

  return {
    content: `${mention} you're needed on incident #${incident.id}`,
    allowedMentions: person ? { users: person.discordId ? [person.discordId] : [] } : { parse: ['everyone'] },
    embeds: [
      new EmbedBuilder()
        .setTitle(`${incident.severity} ${incident.title}`.slice(0, 256))
        .setURL(`${config.dashboardUrl}/incidents/${incident.id}`)
        .setDescription(`Service: ${incident.service.name}`)
        .setColor(COLORS[incident.severity]),
    ],
    components: rows,
  };
}

export async function sendDiscordPage(incident, person) {
  if (!client) return;
  const channel = await client.channels.fetch(config.discordChannelId);
  await channel.send(await buildPage(incident, person));
}

export async function handleButton(interaction) {
  if (!interaction.isButton()) return;
  // Discord gives up after 3 seconds without an answer, so reply first and edit later
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const user = await db.user.findUnique({ where: { discordId: interaction.user.id } });
  if (!user) {
    await interaction.editReply('Your Discord ID is not linked to anyone in PagerLite. Add it on the On call page.');
    return;
  }

  const [action, id, step] = interaction.customId.split(':');
  const incidentId = Number(id);
  try {
    if (action === 'ack') {
      await acknowledgeIncident(incidentId, user);
      await interaction.editReply(`Incident #${id} is yours.`);
    } else if (action === 'resolve') {
      await resolveIncident(incidentId, user);
      await interaction.editReply(`Incident #${id} is resolved.`);
    } else if (action === 'run') {
      await queueStep(incidentId, step, user);
      await interaction.editReply(`Running it now. The output will be on the incident's timeline.`);
    }
  } catch (error) {
    await interaction.editReply(error.status ? error.message : 'Something went wrong, check the server log.');
    if (!error.status) throw error;
  }
}
