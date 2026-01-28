const { 
    Client, 
    GatewayIntentBits, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    EmbedBuilder, 
    StringSelectMenuBuilder,
    ChannelSelectMenuBuilder,
    RoleSelectMenuBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ChannelType,
    PermissionFlagsBits,
    SlashCommandBuilder,
    REST,
    Routes,
    ComponentType
} = require('discord.js');
const mercadopago = require('mercadopago');
const qrcode = require('qrcode');
const http = require('http');
const { QuickDB } = require("quick.db");
const db = new QuickDB();
require('dotenv').config();

// Servidor HTTP para a Render
http.createServer((req, res) => {
    res.write("Bot VIP v13.1 Black Edition Online!");
    res.end();
}).listen(process.env.PORT || 3000);

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates
    ]
});

// Inicialização do Mercado Pago (será configurado no /bot_config)
let mp;

const OWNER_ID = '1225647692458229860'; 

// --- SLASH COMMANDS ---
const commands = [
    new SlashCommandBuilder().setName('bot_config').setDescription('⚙️ Central de Controle (Configuração via Modais).'),
    new SlashCommandBuilder().setName('criar_produto').setDescription('🛒 Criar um produto com imagem e canal específico.'),
    new SlashCommandBuilder().setName('setup_ticket').setDescription('🎫 Enviar o painel de ticket configurado.').addChannelOption(o => o.setName('canal').setDescription('Canal do painel').setRequired(true)),
    new SlashCommandBuilder().setName('cargoall').setDescription('👥 Dar cargo para todos os membros.').addRoleOption(o => o.setName('role').setDescription('Cargo').setRequired(true)),
].map(c => c.toJSON());

client.once('ready', async () => {
    console.log(`🚀 v13.1 Black Edition logado como ${client.user.tag}`);
    const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
    try {
        await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
    } catch (e) { console.error(e); }
});

// --- HELPERS ---
async function getBotConfig() {
    return await db.get('bot_config') || { cor: '#5865F2', banner: '', pix: 'Não configurado', mp_token: null };
}

async function getSalesStats() {
    const sales = await db.get('sales_history') || [];
    const totalRevenue = sales.reduce((acc, sale) => acc + parseFloat(sale.price), 0);
    const totalSales = sales.length;
    
    // Calcular vendas do dia
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todaySales = sales.filter(sale => sale.timestamp >= today.getTime());
    const todayRevenue = todaySales.reduce((acc, sale) => acc + parseFloat(sale.price), 0);

    return { totalRevenue, totalSales, todayRevenue, todaySales: todaySales.length };
}

async function showStatsPanel(interaction) {
    const config = await getBotConfig();
    const stats = await getSalesStats();

    const embed = new EmbedBuilder()
        .setTitle('📊 ESTATÍSTICAS DE VENDAS')
        .setDescription('Relatório de vendas do bot.')
        .setColor(config.cor)
        .addFields(
            { name: '💰 Faturamento Total', value: `R$ ${stats.totalRevenue.toFixed(2)}`, inline: true },
            { name: '🛒 Vendas Totais', value: `${stats.totalSales} vendas`, inline: true },
            { name: '🗓️ Faturamento Hoje', value: `R$ ${stats.todayRevenue.toFixed(2)}`, inline: true },
            { name: '📈 Vendas Hoje', value: `${stats.todaySales} vendas`, inline: true }
        );

	    const backButton = new ActionRowBuilder().addComponents(
	        new ButtonBuilder().setCustomId('btn_back_shop').setLabel('Voltar ao Painel de Vendas').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
	    );
	
	    return interaction.reply({ embeds: [embed], components: [backButton], ephemeral: true });
	}

async function showCouponManagementPanel(interaction) {
    const config = await getBotConfig();
    const coupons = await db.get('coupons') || [];

    const embed = new EmbedBuilder()
        .setTitle('🎁 GERENCIAMENTO DE CUPONS')
        .setDescription('Crie e visualize seus cupons de desconto.')
        .setColor(config.cor);

    if (coupons.length > 0) {
        coupons.forEach(c => {
            embed.addFields({
                name: `Código: ${c.code}`,
                value: `Desconto: **${c.discount}%** | Usos: **${c.uses}/${c.limit === 0 ? '∞' : c.limit}**`,
                inline: true
            });
        });
    } else {
        embed.setDescription('Nenhum cupom cadastrado.');
    }

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('shop_create_coupon').setLabel('Criar Cupom').setEmoji('➕').setStyle(ButtonStyle.Success)
    );

    const backButton = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_back_shop').setLabel('Voltar ao Painel de Vendas').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
    );

	        if (interaction.replied || interaction.deferred) {
        return interaction.editReply({ embeds: [embed], components: [row, backButton] });
    } else {
        return interaction.reply({ embeds: [embed], components: [row, backButton], ephemeral: true });
    }
	}

async function showAdManagementPanel(interaction) {
    const config = await getBotConfig();
    const ads = await db.get('scheduled_ads') || [];

    const embed = new EmbedBuilder()
        .setTitle('📢 GERENCIAMENTO DE ANÚNCIOS')
        .setDescription('Crie e visualize seus anúncios agendados.')
        .setColor(config.cor);

    if (ads.length > 0) {
        ads.forEach((ad, index) => {
            const channel = interaction.guild.channels.cache.get(ad.channelId)?.name || 'Canal Inválido';
            embed.addFields({
                name: `Anúncio #${index + 1} - ${ad.hour}:${ad.minute.toString().padStart(2, '0')}`,
                value: `Canal: **#${channel}**\nConteúdo: *${ad.message.substring(0, 50)}...*`,
                inline: false
            });
        });
    } else {
        embed.setDescription('Nenhum anúncio agendado.');
    }

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('shop_create_ad').setLabel('Criar Anúncio').setEmoji('➕').setStyle(ButtonStyle.Success)
    );

    const backButton = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_back_shop').setLabel('Voltar ao Painel de Vendas').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
    );

        if (interaction.replied || interaction.deferred) {
        return interaction.editReply({ embeds: [embed], components: [row, backButton] });
    } else {
        return interaction.reply({ embeds: [embed], components: [row, backButton], ephemeral: true });
    }
}

async function getProduct(channelId) {
    const products = await db.get('products') || [];
    return products.find(p => p.channelId === channelId);
}

async function saveProduct(product) {
    let products = await db.get('products') || [];
    const index = products.findIndex(p => p.channelId === product.channelId);
    if (index > -1) {
        products[index] = product;
    } else {
        products.push(product);
    }
    await db.set('products', products);
}

async function showShopConfigPanel(interaction) {
    const config = await getBotConfig();
    
    const embed = new EmbedBuilder()
        .setTitle('🛒 PAINEL DE GESTÃO DE VENDAS')
        .setDescription('Selecione uma opção para gerenciar sua loja.')
        .setColor(config.cor);

	    const row1 = new ActionRowBuilder().addComponents(
	        new ButtonBuilder().setCustomId('shop_create_product').setLabel('Criar Produto').setEmoji('➕').setStyle(ButtonStyle.Success),
	        new ButtonBuilder().setCustomId('shop_manage_product').setLabel('Gerenciar Produtos').setEmoji('📝').setStyle(ButtonStyle.Primary),
	        new ButtonBuilder().setCustomId('shop_manage_stock').setLabel('Gerenciar Estoque').setEmoji('📦').setStyle(ButtonStyle.Primary),
	    );
	    
	    const row2 = new ActionRowBuilder().addComponents(
	        new ButtonBuilder().setCustomId('shop_config_cart').setLabel('Config Carrinho').setEmoji('🛒').setStyle(ButtonStyle.Secondary),
	        new ButtonBuilder().setCustomId('shop_config_style').setLabel('Estilo Mensagem').setEmoji('🎨').setStyle(ButtonStyle.Secondary),
	        new ButtonBuilder().setCustomId('shop_config_delivery').setLabel('Modo Entrega').setEmoji('🚚').setStyle(ButtonStyle.Secondary),
	    );

	    const row3 = new ActionRowBuilder().addComponents(
	        new ButtonBuilder().setCustomId('shop_show_stats').setLabel('Estatísticas').setEmoji('📊').setStyle(ButtonStyle.Primary),
	        new ButtonBuilder().setCustomId('shop_manage_coupons').setLabel('Cupons').setEmoji('🎁').setStyle(ButtonStyle.Primary),
	        new ButtonBuilder().setCustomId('shop_manage_ads').setLabel('Anúncios').setEmoji('📢').setStyle(ButtonStyle.Primary),
	    );
    
    const backButton = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_back_config').setLabel('Voltar').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
    );

	    return interaction.reply({ embeds: [embed], components: [row1, row2, row3, backButton], ephemeral: true });
	}

async function showStockManagementPanel(interaction) {
    const products = await db.get('products') || [];
    
    if (products.length === 0) {
        return interaction.reply({ content: '❌ Nenhum produto cadastrado. Use "Criar Produto" primeiro.', ephemeral: true });
    }

    const embed = new EmbedBuilder()
        .setTitle('📦 GERENCIAMENTO DE ESTOQUE')
        .setDescription('Selecione o produto para adicionar ou remover itens do estoque.')
        .setColor('#FFD700');

    const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('select_stock_product')
        .setPlaceholder('Selecione um produto...');

    products.forEach(p => {
        selectMenu.addOptions({
            label: p.name,
            description: `Estoque: ${p.stock.length} itens`,
            value: p.channelId
        });
    });

    const row = new ActionRowBuilder().addComponents(selectMenu);
    
    const backButton = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_back_shop').setLabel('Voltar ao Painel de Vendas').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
    );

        if (interaction.replied || interaction.deferred) {
        return interaction.editReply({ embeds: [embed], components: [row, backButton] });
    } else {
        return interaction.reply({ embeds: [embed], components: [row, backButton], ephemeral: true });
    }
}

async function getTicketChannelsConfig() {
    return await db.get('ticket_channels_config') || {
        log_channel: null,
        review_channel: null,
        category_id: null,
        staff_role_id: null,
        hours: 'Não configurado.',
        inactivity_close: false,
        ai_enabled: false
    };
}

async function showTicketConfigPanel(interaction) {
    const config = await getBotConfig();
    const tCfg = await getTicketChannelsConfig();

    const logChannel = tCfg.log_channel ? `#${interaction.guild.channels.cache.get(tCfg.log_channel)?.name || 'Canal Inválido'}` : 'Não Definido';
    const reviewChannel = tCfg.review_channel ? `#${interaction.guild.channels.cache.get(tCfg.review_channel)?.name || 'Canal Inválido'}` : 'Não Definido';
    const category = tCfg.category_id ? interaction.guild.channels.cache.get(tCfg.category_id)?.name || 'Categoria Inválida' : 'Não Definida';
    const staffRole = tCfg.staff_role_id ? interaction.guild.roles.cache.get(tCfg.staff_role_id)?.name || 'Cargo Inválido' : 'Não Definido';
    const hours = tCfg.hours;
    const inactivity = tCfg.inactivity_close ? 'Ativado' : 'Desativado';
    const ai = tCfg.ai_enabled ? 'Ativado' : 'Desativado';

    const embed = new EmbedBuilder()
        .setTitle('🎫 PAINEL DE CONFIGURAÇÃO DE TICKETS')
        .setDescription('Use o menu abaixo para configurar cada item do seu sistema de tickets.')
        .setColor(config.cor)
        .addFields(
            { name: 'Canal de Logs', value: logChannel, inline: true },
            { name: 'Canal de Avaliação', value: reviewChannel, inline: true },
            { name: 'Categoria Padrão', value: category, inline: true },
            { name: 'Cargo Staff', value: staffRole, inline: true },
            { name: 'Horário de Atendimento', value: hours, inline: true },
            { name: 'Fechar por Inatividade', value: inactivity, inline: true },
            { name: 'IA de Atendimento', value: ai, inline: true }
        );

    const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('select_cfg_ticket')
        .setPlaceholder('Selecione uma opção para configurar...');

    selectMenu.addOptions(
        { label: 'Canal de Logs', value: 'cfg_log_channel', emoji: '📝' },
        { label: 'Canal de Avaliação', value: 'cfg_review_channel', emoji: '⭐' },
        { label: 'Categoria Padrão', value: 'cfg_category_id', emoji: '📁' },
        { label: 'Cargo Staff', value: 'cfg_staff_role_id', emoji: '🛡️' },
        { label: 'Horário de Atendimento', value: 'cfg_hours', emoji: '⏰' },
        { label: 'Fechar por Inatividade', value: 'cfg_inactivity_close', emoji: '⏱️' },
        { label: 'IA de Atendimento', value: 'cfg_ai_enabled', emoji: '🤖' }
    );

    const row = new ActionRowBuilder().addComponents(selectMenu);
    
    const backButton = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_back_config').setLabel('Voltar').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
    );

        if (interaction.replied || interaction.deferred) {
        return interaction.editReply({ embeds: [embed], components: [row, backButton] });
    } else {
        return interaction.reply({ embeds: [embed], components: [row, backButton], ephemeral: true });
    }
}

client.on('interactionCreate', async interaction => {
    if (!interaction.isCommand() && !interaction.isButton() && !interaction.isStringSelectMenu() && !interaction.isModalSubmit()) return;

    const config = await getBotConfig();
    const guild = interaction.guild;

    // Inicializa o Mercado Pago se o token estiver configurado
    if (config.mp_token && !mp) {
        mp = new mercadopago.MercadoPagoConfig({ accessToken: config.mp_token });
    }

    if (interaction.isCommand()) {
        if (interaction.commandName === 'bot_config') {
            const embed = new EmbedBuilder()
                .setTitle('⚙️ CENTRAL DE CONTROLE')
                .setDescription('Selecione uma opção para configurar o bot.')
                .setColor(config.cor);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('btn_cfg_global').setLabel('Config Global').setEmoji('🌍').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('btn_cfg_ticket').setLabel('Config Ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('btn_cfg_shop').setLabel('Loja').setEmoji('🛒').setStyle(ButtonStyle.Primary)
            );

            return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
        }

        if (interaction.commandName === 'setup_ticket') {
            const channel = interaction.options.getChannel('canal');
            const tCfg = await getTicketChannelsConfig();

            if (!tCfg.category_id || !tCfg.staff_role_id) {
                return interaction.reply({ content: '❌ Configure a Categoria Padrão e o Cargo Staff no painel de tickets antes de enviar o painel.', ephemeral: true });
            }

            const embed = new EmbedBuilder()
                .setTitle('🎫 SUPORTE CLONER VIP')
                .setDescription('Clique no botão abaixo para abrir um ticket de suporte.')
                .setColor(config.cor);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('btn_open_ticket').setLabel('Abrir Ticket').setEmoji('🎫').setStyle(ButtonStyle.Success)
            );

            await channel.send({ embeds: [embed], components: [row] });
            return interaction.reply({ content: `✅ Painel de tickets enviado para ${channel}!`, ephemeral: true });
        }
    }

    // --- MODAL SUBMITS ---
    if (interaction.isModalSubmit() || interaction.isChannelSelectMenu() || interaction.isRoleSelectMenu() || interaction.isStringSelectMenu()) {
        if (interaction.customId === 'btn_cfg_global') {
            const pix = interaction.fields.getTextInputValue('g_pix');
            const cor = interaction.fields.getTextInputValue('g_cor');
            const banner = interaction.fields.getTextInputValue('g_banner');
            const mp_token = interaction.fields.getTextInputValue('g_mp_token');
            
            await db.set('bot_config', { pix, cor: cor || config.cor, banner, mp_token });

            // Re-inicializa o Mercado Pago com o novo token
            if (mp_token) {
                mp = new mercadopago.MercadoPagoConfig({ accessToken: mp_token });
            } else {
                mp = null;
            }

            return interaction.reply({ content: '✅ Configurações globais salvas!', ephemeral: true });
        }

        // --- TICKET CONFIG MODAL SUBMITS ---
        

        if (interaction.customId === 'modal_stock_add') {
            const productId = interaction.fields.getTextInputValue('product_id');
            const items = interaction.fields.getTextInputValue('items').split('\n').filter(i => i.trim() !== '');
            
            const product = await getProduct(productId);
            if (!product) return interaction.reply({ content: '❌ Produto não encontrado.', ephemeral: true });

            product.stock.push(...items);
            await saveProduct(product);

            return interaction.reply({ content: `✅ ${items.length} itens adicionados ao estoque de **${product.name}**. Total: ${product.stock.length}`, ephemeral: true });
        }

        if (interaction.customId === 'modal_coupon_create') {
            const code = interaction.fields.getTextInputValue('coupon_code').toUpperCase();
            const discount = parseInt(interaction.fields.getTextInputValue('coupon_discount'));
            const limit = parseInt(interaction.fields.getTextInputValue('coupon_limit'));

            if (isNaN(discount) || discount < 1 || discount > 100) {
                return interaction.reply({ content: '❌ O desconto deve ser um número entre 1 e 100.', ephemeral: true });
            }
            if (isNaN(limit) || limit < 0) {
                return interaction.reply({ content: '❌ O limite de usos deve ser um número positivo (0 para ilimitado).', ephemeral: true });
            }

            const coupons = await db.get('coupons') || [];
            if (coupons.find(c => c.code === code)) {
                return interaction.reply({ content: '❌ Já existe um cupom com este código.', ephemeral: true });
            }

            coupons.push({ code, discount, limit, uses: 0 });
            await db.set('coupons', coupons);

            return interaction.reply({ content: `✅ Cupom **${code}** criado com **${discount}%** de desconto e **${limit === 0 ? 'usos ilimitados' : limit + ' usos'}**.`, ephemeral: true });
        }

        if (interaction.customId === 'modal_ad_create') {
            const time = interaction.fields.getTextInputValue('ad_time');
            const channelId = interaction.fields.getTextInputValue('ad_channel');
            const message = interaction.fields.getTextInputValue('ad_message');

            const [hour, minute] = time.split(':').map(Number);

            if (isNaN(hour) || isNaN(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
                return interaction.reply({ content: '❌ Formato de hora inválido. Use HH:MM (ex: 14:30).', ephemeral: true });
            }

            const channel = guild.channels.cache.get(channelId);
            if (!channel) {
                return interaction.reply({ content: '❌ Canal não encontrado.', ephemeral: true });
            }

            const newAd = {
                hour,
                minute,
                channelId,
                message,
                lastSent: 0
            };

            await db.push('scheduled_ads', newAd);
            return interaction.reply({ content: `✅ Anúncio agendado para ser enviado diariamente às **${time}** no canal com ID **${channelId}**.`, ephemeral: true });
        }
    }

    // --- BUTTON/SELECT CLICKS ---
    if (interaction.isButton() || interaction.isStringSelectMenu()) {
        const customId = interaction.isStringSelectMenu() ? interaction.values[0] : interaction.customId;

        if (customId === 'btn_back_config') {
            const embed = new EmbedBuilder()
                .setTitle('⚙️ CENTRAL DE CONTROLE')
                .setDescription('Selecione uma opção para configurar o bot.')
                .setColor(config.cor);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('btn_cfg_global').setLabel('Config Global').setEmoji('🌍').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('btn_cfg_ticket').setLabel('Config Ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('btn_cfg_shop').setLabel('Loja').setEmoji('🛒').setStyle(ButtonStyle.Primary)
            );

            return interaction.update({ embeds: [embed], components: [row] });
        }

        if (customId === 'btn_cfg_global') {
            const modal = new ModalBuilder().setCustomId('btn_cfg_global').setTitle('🌍 Configuração Global');
            modal.addComponents(
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('g_pix').setLabel('Chave PIX').setStyle(TextInputStyle.Short).setValue(config.pix).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('g_cor').setLabel('Cor Hex (ex: #ff0000)').setStyle(TextInputStyle.Short).setValue(config.cor).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('g_banner').setLabel('URL do Banner Global').setStyle(TextInputStyle.Short).setValue(config.banner || '').setRequired(false)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('g_mp_token').setLabel('Mercado Pago Access Token').setStyle(TextInputStyle.Short).setValue(config.mp_token || '').setRequired(false))
            );
            await interaction.showModal(modal);
        }

                // Handler para salvar configurações de ticket (Modal ou Select Menu)
                // Handler para salvar configurações de ticket (Modal ou Select Menu)
        if (interaction.customId.startsWith('modal_cfg_') || interaction.customId.startsWith('select_')) {
            const key = interaction.customId.replace('modal_cfg_', '').replace('select_', '');
            const tCfg = await getTicketChannelsConfig();
            let newValue;

            if (interaction.isChannelSelectMenu() || interaction.isRoleSelectMenu()) {
                newValue = interaction.values[0];
            } else if (interaction.isModalSubmit()) { // é modal
                if (key === 'hours') {
                    newValue = interaction.fields.getTextInputValue('input_hours');
                } else if (key === 'inactivity_close') {
                    const input = interaction.fields.getTextInputValue('input_inactivity').toLowerCase();
                    newValue = input === 'a' || input === 'ativar';
                } else if (key === 'ai_enabled') {
                    const input = interaction.fields.getTextInputValue('input_ai').toLowerCase();
                    newValue = input === 'a' || input === 'ativar';
                }
            } else {
                // Se for o StringSelectMenu principal, apenas mostra o painel
                return;
            }

            tCfg[key.replace('_id', '_id')] = newValue; // Garante que a chave do DB esteja correta
            await db.set('ticket_channels_config', tCfg);

            await interaction.deferUpdate();
            return showTicketConfigPanel(interaction);
        }

        if (customId === 'btn_cfg_ticket') {
            return showTicketConfigPanel(interaction);
        }

        if (customId.startsWith('cfg_')) {
            const key = customId.replace('cfg_', '');

            // Mostra o menu de seleção apropriado em vez de um modal para IDs
            if (key === 'log_channel' || key === 'review_channel') {
                const selectMenu = new ChannelSelectMenuBuilder().setCustomId(`select_` + key).setPlaceholder(`Selecione o canal de ${key.replace('_channel', '')}`).setChannelTypes([ChannelType.GuildText]);
                return interaction.update({ components: [new ActionRowBuilder().addComponents(selectMenu)] });
            } else if (key === 'category_id') {
                const selectMenu = new ChannelSelectMenuBuilder().setCustomId(`select_` + key).setPlaceholder('Selecione a categoria para os tickets').setChannelTypes([ChannelType.GuildCategory]);
                return interaction.update({ components: [new ActionRowBuilder().addComponents(selectMenu)] });
            } else if (key === 'staff_role_id') {
                const selectMenu = new RoleSelectMenuBuilder().setCustomId(`select_` + key).setPlaceholder('Selecione o cargo da equipe');
                return interaction.update({ components: [new ActionRowBuilder().addComponents(selectMenu)] });
            }

            // Para outras configs, continua usando modal
            const tCfg = await getTicketChannelsConfig();
            const currentValue = tCfg[key];
            let modal;
            if (key === 'hours') {
                modal = new ModalBuilder().setCustomId(`modal_cfg_hours`).setTitle('⏰ Horário de Atendimento');
                modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('input_hours').setLabel('Ex: Seg a Sex, 9h às 18h').setStyle(TextInputStyle.Short).setValue(currentValue).setRequired(true)));
            } else if (key === 'inactivity_close') {
                modal = new ModalBuilder().setCustomId(`modal_cfg_inactivity_close`).setTitle('⏱️ Fechar por Inatividade');
                modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('input_inactivity').setLabel('Digite A para Ativar ou D para Desativar').setStyle(TextInputStyle.Short).setValue(currentValue ? 'A' : 'D').setRequired(true)));
            } else if (key === 'ai_enabled') {
                modal = new ModalBuilder().setCustomId(`modal_cfg_ai_enabled`).setTitle('🤖 IA de Atendimento');
                modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('input_ai').setLabel('Digite A para Ativar ou D para Desativar').setStyle(TextInputStyle.Short).setValue(currentValue ? 'A' : 'D').setRequired(true)));
            }
            if(modal) await interaction.showModal(modal);
        }

        if (customId === 'btn_open_ticket') {
            const tCfg = await getTicketChannelsConfig();
            const category = guild.channels.cache.get(tCfg.category_id);
            const staffRole = guild.roles.cache.get(tCfg.staff_role_id);

            if (!category || !staffRole) {
                return interaction.reply({ content: '❌ O sistema de tickets não está configurado corretamente. Peça a um administrador para verificar o painel.', ephemeral: true });
            }

            const channel = await guild.channels.create({
                name: `ticket-${interaction.user.username}`,
                type: ChannelType.GuildText,
                parent: category.id,
                permissionOverwrites: [
                    { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                    { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
                    { id: staffRole.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] }
                ]
            });

            const embed = new EmbedBuilder()
                .setTitle('✅ TICKET ABERTO')
                .setDescription(`Olá ${interaction.user}, um membro da nossa equipe de suporte estará com você em breve.\n\nPara fechar o ticket, clique no botão abaixo.`)
                .setColor(config.cor);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('btn_close_ticket').setLabel('Fechar Ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger)
            );

            await channel.send({ content: `${interaction.user} ${staffRole}`, embeds: [embed], components: [row] });
            return interaction.reply({ content: `✅ Seu ticket foi aberto em ${channel}!`, ephemeral: true });
        }

        if (customId === 'btn_close_ticket') {
            await interaction.reply('🔒 Fechando ticket em 5 segundos...');
            setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
        }

        if (customId === 'btn_cfg_shop') {
            return showShopConfigPanel(interaction);
        }

        if (customId === 'btn_back_shop') {
            return showShopConfigPanel(interaction);
        }

        if (customId === 'shop_show_stats') {
            return showStatsPanel(interaction);
        }

        if (customId === 'shop_manage_coupons') {
            return showCouponManagementPanel(interaction);
        }

        if (customId === 'shop_manage_ads') {
            return showAdManagementPanel(interaction);
        }

        if (customId === 'shop_create_coupon') {
            const modal = new ModalBuilder().setCustomId('modal_coupon_create').setTitle('🎁 Criar Novo Cupom');
            modal.addComponents(
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('coupon_code').setLabel('Código do Cupom (ex: PRIMEIRACOMPRA)').setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('coupon_discount').setLabel('Porcentagem de Desconto (ex: 10)').setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('coupon_limit').setLabel('Limite de Usos (0 para ilimitado)').setStyle(TextInputStyle.Short).setRequired(true))
            );
            await interaction.showModal(modal);
        }

        if (customId === 'shop_create_ad') {
            const modal = new ModalBuilder().setCustomId('modal_ad_create').setTitle('📢 Agendar Anúncio');
            modal.addComponents(
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('ad_time').setLabel('Horário (HH:MM, ex: 14:30)').setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('ad_channel').setLabel('ID do Canal de Envio').setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('ad_message').setLabel('Mensagem do Anúncio').setStyle(TextInputStyle.Paragraph).setRequired(true))
            );
            await interaction.showModal(modal);
        }

        if (customId === 'shop_manage_stock') {
            return showStockManagementPanel(interaction);
        }

        if (customId.startsWith('select_stock_product')) {
            const productId = interaction.values[0];
            const product = await getProduct(productId);

            const embed = new EmbedBuilder()
                .setTitle(`📦 ESTOQUE DE ${product.name.toUpperCase()}`)
                .setDescription(`**Total em Estoque:** ${product.stock.length} itens.\n\nSelecione a ação desejada.`)
                .setColor(config.cor);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`stock_add_${productId}`).setLabel('Adicionar Itens').setEmoji('➕').setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId(`stock_remove_one_${productId}`).setLabel('Remover 1 Item').setEmoji('➖').setStyle(ButtonStyle.Danger),
                new ButtonBuilder().setCustomId(`stock_view_${productId}`).setLabel('Ver Estoque').setEmoji('👀').setStyle(ButtonStyle.Secondary)
            );

            const backButton = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('btn_back_stock_manage').setLabel('Voltar').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
            );

            return interaction.update({ embeds: [embed], components: [row, backButton] });
        }

        if (customId.startsWith('stock_add_')) {
            const productId = customId.replace('stock_add_', '');
            const modal = new ModalBuilder().setCustomId('modal_stock_add').setTitle('➕ Adicionar Estoque');
            modal.addComponents(
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('product_id').setLabel('ID do Produto').setStyle(TextInputStyle.Short).setValue(productId).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('items').setLabel('Itens (Um por linha)').setStyle(TextInputStyle.Paragraph).setRequired(true))
            );
            await interaction.showModal(modal);
        }

        if (customId.startsWith('stock_remove_one_')) {
            const productId = customId.replace('stock_remove_one_', '');
            const product = await getProduct(productId);

            if (product.stock.length === 0) {
                return interaction.reply({ content: '❌ Estoque vazio.', ephemeral: true });
            }

            product.stock.shift(); // Remove o primeiro item
            await saveProduct(product);

            return interaction.reply({ content: `✅ Um item removido do estoque de **${product.name}**. Restam: ${product.stock.length}`, ephemeral: true });
        }

        if (customId.startsWith('stock_view_')) {
            const productId = customId.replace('stock_view_', '');
            const product = await getProduct(productId);

            const stockList = product.stock.length > 0 ? product.stock.map((item, index) => `${index + 1}. ${item}`).join('\n').substring(0, 1000) : 'Estoque vazio.';

            const embed = new EmbedBuilder()
                .setTitle(`👀 VISUALIZAR ESTOQUE DE ${product.name.toUpperCase()}`)
                .setDescription(`**Total em Estoque:** ${product.stock.length} itens.\n\n\`\`\`\n${stockList}\n\`\`\``)
                .setColor(config.cor);

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (customId === 'btn_back_stock_manage') {
            return showStockManagementPanel(interaction);
        }

        if (customId.startsWith('buy_')) {
            const productId = customId.replace('buy_', '');
            const product = await getProduct(productId);
	
            if (!product) return interaction.reply({ content: '❌ Produto não encontrado.', ephemeral: true });
	
            // 1. Checar Estoque
            if (product.stock.length === 0) {
                return interaction.reply({ content: `❌ O produto **${product.name}** está fora de estoque.`, ephemeral: true });
            }
	
            // 2. Criar Pagamento (PIX)
            if (!mp) {
                return interaction.reply({ content: '❌ O Mercado Pago não está configurado. Peça ao administrador para configurar o Access Token.', ephemeral: true });
            }

            const paymentData = {
                transaction_amount: parseFloat(product.price),
                description: `Compra de ${product.name} - ${interaction.user.username}`,
                payment_method_id: 'pix',
                payer: {
                    email: 'test_user_123456@test.com', // Email de teste, idealmente seria o email do usuário
                },
                external_reference: `${productId}-${interaction.user.id}-${Date.now()}`,
            };

            let payment;
            try {
                const paymentService = new mercadopago.payments.Payments(mp);
                payment = await paymentService.create({ body: paymentData });
            } catch (error) {
                console.error('Erro ao criar pagamento MP:', error);
                return interaction.reply({ content: '❌ Erro ao gerar pagamento. Tente novamente mais tarde.', ephemeral: true });
            }

            const pix_code = payment.point_of_interaction.transaction_data.qr_code;
            const pix_base64 = payment.point_of_interaction.transaction_data.qr_code_base64;
            const payment_id = payment.id;

            // 3. Gerar QR Code (URL)
            const qr_code_url = await qrcode.toDataURL(pix_code);

            const embed = new EmbedBuilder()
                .setTitle('🛒 PAGAMENTO PIX - MERCADO PAGO')
                .setDescription(`Realize o pagamento de **R$ ${product.price}** para receber seu produto.\n\n**Copia e Cola:** \`\`\`\n${pix_code}\n\`\`\``)
                .setColor(config.cor)
                .setImage(qr_code_url);
            
            const checkButton = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`check_mp_${payment_id}`).setLabel('Verificar Pagamento').setStyle(ButtonStyle.Primary).setEmoji('🔍'),
                new ButtonBuilder().setCustomId(`cancel_mp_${payment_id}`).setLabel('Cancelar Compra').setStyle(ButtonStyle.Danger).setEmoji('❌')
            );

            return interaction.reply({ embeds: [embed], components: [checkButton], ephemeral: true });
        }

        if (customId.startsWith('check_mp_')) {
            const paymentId = customId.replace('check_mp_', '');
            
            if (!mp) {
                return interaction.reply({ content: '❌ O Mercado Pago não está configurado.', ephemeral: true });
            }

            let payment;
            try {
                const paymentService = new mercadopago.payments.Payments(mp);
                payment = await paymentService.get({ id: paymentId });
            } catch (error) {
                console.error('Erro ao verificar pagamento MP:', error);
                return interaction.reply({ content: '❌ Erro ao verificar pagamento. Tente novamente mais tarde.', ephemeral: true });
            }

            if (payment.status === 'approved') {
                // 1. Encontrar o produto pelo external_reference (ou armazenar o ID do produto junto com o payment_id)
                // Por simplicidade, vamos assumir que o external_reference é o productId-userId-timestamp
                const externalRef = payment.external_reference;
                const productId = externalRef.split('-')[0];
                const product = await getProduct(productId);

                if (!product || product.stock.length === 0) {
                    return interaction.update({ content: '❌ Erro na entrega ou estoque esgotado.', components: [], embeds: [] });
                }

                // 2. Entregar Item e Remover do Estoque
                const deliveredItem = product.stock.shift(); // Pega o primeiro item e remove
                await saveProduct(product);

                // 3. Registrar Venda (Para Estatísticas)
                await db.push('sales_history', { productId, userId: interaction.user.id, timestamp: Date.now(), price: product.price });

                const deliveryEmbed = new EmbedBuilder()
                    .setTitle('✅ PAGAMENTO APROVADO E ENTREGA REALIZADA!')
                    .setDescription(`Obrigado por sua compra! Aqui está o seu item:\n\n\`\`\`\n${deliveredItem}\n\`\`\`\n\n**Estoque restante:** ${product.stock.length}`)
                    .setColor(ButtonStyle.Success);

                return interaction.update({ embeds: [deliveryEmbed], components: [] });
            } else if (payment.status === 'pending') {
                return interaction.reply({ content: '⏳ Pagamento ainda pendente. Por favor, aguarde a compensação.', ephemeral: true });
            } else {
                return interaction.reply({ content: '❌ Pagamento não aprovado ou cancelado.', ephemeral: true });
            }
        }

        if (customId.startsWith('cancel_mp_')) {
            // Apenas remove a mensagem de pagamento para limpar a interface
            return interaction.update({ content: '❌ Compra cancelada.', embeds: [], components: [] });
        }
    }
});

client.login(process.env.TOKEN);
