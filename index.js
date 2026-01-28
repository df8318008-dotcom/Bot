const { 
    Client, 
    GatewayIntentBits, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    EmbedBuilder, 
    StringSelectMenuBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ChannelType,
    REST,
    Routes,
    SlashCommandBuilder,
    PermissionFlagsBits,
    ComponentType
} = require('discord.js');
const http = require('http');
const { QuickDB } = require("quick.db");
const db = new QuickDB();
require('dotenv').config();

// Servidor HTTP para a Render
http.createServer((req, res) => {
    res.write("Bot VIP v12.3 Ultra Elite Online!");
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

const OWNER_ID = '1325794306870743085'; 

// --- SLASH COMMANDS ---
const commands = [
    new SlashCommandBuilder().setName('bot_config').setDescription('⚙️ Central de Controle (Configuração via Modais).'),
    new SlashCommandBuilder().setName('criar_produto').setDescription('🛒 Criar um produto com imagem e canal específico.'),
    new SlashCommandBuilder().setName('setup_ticket').setDescription('🎫 Enviar o painel de ticket configurado.').addChannelOption(o => o.setName('canal').setDescription('Canal do painel').setRequired(true)),
    new SlashCommandBuilder().setName('cargoall').setDescription('👥 Dar cargo para todos os membros.').addRoleOption(o => o.setName('role').setDescription('Cargo').setRequired(true)),
].map(c => c.toJSON());

client.once('ready', async () => {
    console.log(`🚀 v12.3 Ultra Elite logado como ${client.user.tag}`);
    const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
    try {
        await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
    } catch (e) { console.error(e); }
});

// --- HELPERS ---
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

	    return interaction.reply({ embeds: [embed], components: [row, backButton], ephemeral: true });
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

    return interaction.reply({ embeds: [embed], components: [row, backButton], ephemeral: true });
}

async function getProduct(channelId) {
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

    return interaction.reply({ embeds: [embed], components: [row, backButton], ephemeral: true });
}
async function getBotConfig() {
    return await db.get('bot_config') || { cor: '#5865F2', banner: '', pix: 'Não configurado' };
}

async function getTicketChannelsConfig() {
    return await db.get('ticket_channels_config') || {
        log_channel: null,
        review_channel: null,
        category_id: null,
        staff_role_id: null,
        hours: 'Não configurado.',
        inactivity_close: false,
        ai_enabled: false,
        ai_api_key: null
    };
}

async function getTicketConfigEmbed(guild) {
    const config = await getBotConfig();
    const tCfg = await getTicketChannelsConfig();

    const logChannel = tCfg.log_channel ? `#${guild.channels.cache.get(tCfg.log_channel)?.name || 'Canal Inválido'}` : 'Não Definido';
    const reviewChannel = tCfg.review_channel ? `#${guild.channels.cache.get(tCfg.review_channel)?.name || 'Canal Inválido'}` : 'Não Definido';
    const category = tCfg.category_id ? `#${guild.channels.cache.get(tCfg.category_id)?.name || 'Categoria Inválida'}` : 'Não Definido';
    const staffRole = tCfg.staff_role_id ? `@${guild.roles.cache.get(tCfg.staff_role_id)?.name || 'Cargo Inválido'}` : 'Não Definido';
    const inactivity = tCfg.inactivity_close ? 'Ativado' : 'Desativado';
    const aiStatus = tCfg.ai_enabled ? 'Ativada' : 'Desativada';

    const embed = new EmbedBuilder()
        .setTitle('Configuração de Canais')
        .setDescription('Selecione uma das opções abaixo para configurar os canais.')
        .setColor(config.cor)
        .addFields(
            { name: 'Canal de Logs', value: `**${logChannel}**`, inline: true },
            { name: 'Canal de Avaliação', value: `**${reviewChannel}**`, inline: true },
            { name: 'Categoria Padrão Ticket', value: `**${category}**`, inline: true },
            { name: 'Cargo Staff', value: `**${staffRole}**`, inline: true },
            { name: 'Horário de Atendimento', value: `**${tCfg.hours}**`, inline: true },
            { name: 'Fechar por Inatividade', value: `**${inactivity}**`, inline: true },
            { name: 'Tipo de Ticket', value: '**Ticket em Canais**', inline: true },
            { name: 'IA de Atendimento', value: `**${aiStatus}**\n${tCfg.ai_enabled ? '' : '⚠️ Sem API Key'}`, inline: true }
        );

    const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('select_cfg_ticket')
        .setPlaceholder('Selecione uma opção para configurar...')
        .addOptions([
            { label: 'Canal de Logs', value: 'cfg_log_channel', emoji: '📝' },
            { label: 'Canal de Avaliação', value: 'cfg_review_channel', emoji: '⭐' },
            { label: 'Categoria Padrão', value: 'cfg_category', emoji: '📁' },
            { label: 'Cargo Staff', value: 'cfg_staff_role', emoji: '🧑‍💼' },
            { label: 'Horário de Atendimento', value: 'cfg_hours', emoji: '⏰' },
            { label: 'Fechar por Inatividade', value: 'cfg_inactivity', emoji: '⏱️' },
            { label: 'IA de Atendimento', value: 'cfg_ai', emoji: '🤖' }
        ]);

    const row = new ActionRowBuilder().addComponents(selectMenu);

    return { embeds: [embed], components: [row] };
}

async function showTicketConfigPanel(interaction) {
    const panel = await getTicketConfigEmbed(interaction.guild);
    const backButton = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_back_config').setLabel('Voltar').setEmoji('↩️').setStyle(ButtonStyle.Secondary)
    );
    return interaction.reply({ ...panel, components: [...panel.components, backButton], ephemeral: true });
}

// --- INTERACTION HANDLER ---
	client.on('interactionCreate', async (interaction) => {
	    // Checa e envia anúncios agendados
	    const now = new Date();
	    const currentHour = now.getHours();
	    const currentMinute = now.getMinutes();
	    const today = now.toDateString();

	    const scheduledAds = await db.get('scheduled_ads') || [];
	    
	    for (let i = 0; i < scheduledAds.length; i++) {
	        const ad = scheduledAds[i];
	        const lastSentDate = new Date(ad.lastSent).toDateString();

	        if (ad.hour === currentHour && ad.minute === currentMinute && lastSentDate !== today) {
	            const channel = client.channels.cache.get(ad.channelId);
	            if (channel) {
	                const embed = new EmbedBuilder()
	                    .setTitle('📢 NOVO ANÚNCIO!')
	                    .setDescription(ad.message)
	                    .setColor('#FF0000'); // Cor de destaque para anúncios
	                
	                await channel.send({ embeds: [embed] });
	                
	                // Atualiza o lastSent para evitar spam no mesmo dia
	                ad.lastSent = Date.now();
	                await db.set('scheduled_ads', scheduledAds);
	            }
	        }
	    }

	    // Continua com o handler de interações
	    const config = await getBotConfig();
    const config = await getBotConfig();

    if (interaction.isChatInputCommand()) {
        if (interaction.commandName === 'bot_config') {
            if (interaction.user.id !== OWNER_ID) return interaction.reply({ content: '❌ Acesso restrito.', ephemeral: true });
            
            const embed = new EmbedBuilder()
                .setTitle('⚙️ CENTRAL DE CONTROLE')
                .setDescription('Clique nos botões abaixo para configurar o bot via janelas (Modais).')
                .setColor(config.cor);
            if (config.banner) embed.setImage(config.banner);

            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('btn_cfg_global').setLabel('Config Global').setEmoji('🌍').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('btn_cfg_ticket').setLabel('Config Ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('btn_cfg_shop').setLabel('Loja').setEmoji('🛒').setStyle(ButtonStyle.Primary)
            );

            return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
        }

	        if (interaction.commandName === 'criar_produto') {
	            const modal = new ModalBuilder().setCustomId('modal_produto').setTitle('🛒 Criar Novo Produto');
	            modal.addComponents(
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_nome').setLabel('Nome do Produto').setStyle(TextInputStyle.Short).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_preco').setLabel('Preço (Ex: 10.00)').setStyle(TextInputStyle.Short).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_desc').setLabel('Descrição').setStyle(TextInputStyle.Paragraph).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_img').setLabel('URL da Imagem (Opcional)').setStyle(TextInputInputStyle.Short).setRequired(false)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_canal').setLabel('ID do Canal').setStyle(TextInputStyle.Short).setRequired(true))
	            );
	            await interaction.showModal(modal);
	        }

        if (interaction.commandName === 'setup_ticket') {
            // O setup_ticket agora só envia o painel de abertura de ticket, não o de configuração.
            // A configuração é feita pelo /bot_config -> Config Ticket.
            const canal = interaction.options.getChannel('canal');
            
            const tCfg = await db.get('ticket_config') || { titulo: 'Suporte', desc: 'Abra um ticket', cor: config.cor, tipo: 'button', opcoes: 'Dúvidas,Reembolso' };
            const channelConfig = await getTicketChannelsConfig();
            // Adiciona a categoria de ticket configurada ao tCfg para uso no setup_ticket
            tCfg.categoria = channelConfig.category_id;
            
            const embed = new EmbedBuilder().setTitle(tCfg.titulo).setDescription(tCfg.desc).setColor(tCfg.cor);
            if (tCfg.banner) embed.setImage(tCfg.banner);

            const opcoes = tCfg.opcoes.split(',').map(o => o.trim());
            const row = new ActionRowBuilder();

            if (tCfg.tipo === 'button') {
                opcoes.forEach((opt, i) => {
                    row.addComponents(new ButtonBuilder().setCustomId(`tkt_open_${i}`).setLabel(opt).setStyle(ButtonStyle.Primary));
                });
            } else {
                const select = new StringSelectMenuBuilder().setCustomId('tkt_select').setPlaceholder('Selecione o motivo do suporte...');
                opcoes.forEach((opt, i) => {
                    select.addOptions({ label: opt, value: `tkt_open_${i}` });
                });
                row.addComponents(select);
            }

            await canal.send({ embeds: [embed], components: [row] });
            return interaction.reply({ content: '✅ Painel de ticket enviado!', ephemeral: true });
        }
    }

    // --- MODAL SUBMITS ---
    if (interaction.isModalSubmit()) {
        if (interaction.customId === 'btn_cfg_global') {
            const pix = interaction.fields.getTextInputValue('g_pix');
            const cor = interaction.fields.getTextInputValue('g_cor');
            const banner = interaction.fields.getTextInputValue('g_banner');
            await db.set('bot_config', { pix, cor: cor || config.cor, banner });
            return interaction.reply({ content: '✅ Configurações globais salvas!', ephemeral: true });
        }

        // --- TICKET CONFIG MODAL SUBMITS ---
        if (interaction.customId.startsWith('modal_cfg_')) {
            const key = interaction.customId.replace('modal_cfg_', 'cfg_');
            const tCfg = await getTicketChannelsConfig();
            let newValue;
            let successMessage = '✅ Configuração salva com sucesso!';

            switch (key) {
                case 'cfg_log_channel':
                case 'cfg_review_channel':
                case 'cfg_category':
                case 'cfg_staff_role':
                    newValue = interaction.fields.getTextInputValue('input_id');
                    // Basic ID validation (optional, but good practice)
                    if (!/^\d{17,19}$/.test(newValue)) {
                        return interaction.reply({ content: '❌ ID inválido. Certifique-se de que é um ID de canal, categoria ou cargo válido.', ephemeral: true });
                    }
                    if (key === 'cfg_category') {
                        tCfg.category_id = newValue;
                    } else if (key === 'cfg_staff_role') {
                        tCfg.staff_role_id = newValue;
                    } else if (key === 'cfg_log_channel') {
                        tCfg.log_channel = newValue;
                    } else if (key === 'cfg_review_channel') {
                        tCfg.review_channel = newValue;
                    }
                    break;
                case 'cfg_hours':
                    newValue = interaction.fields.getTextInputValue('input_hours');
                    tCfg.hours = newValue;
                    break;
                case 'cfg_inactivity':
                    newValue = interaction.fields.getTextInputValue('input_toggle').toUpperCase();
                    tCfg.inactivity_close = newValue === 'A';
                    successMessage = `✅ Fechar por Inatividade ${tCfg.inactivity_close ? 'ativado' : 'desativado'}!`;
                    break;
                case 'cfg_ai':
                    const toggle = interaction.fields.getTextInputValue('input_toggle').toUpperCase();
                    const apiKey = interaction.fields.getTextInputValue('input_api_key');
                    tCfg.ai_enabled = toggle === 'A';
                    tCfg.ai_api_key = apiKey;
                    successMessage = `✅ IA de Atendimento ${tCfg.ai_enabled ? 'ativada' : 'desativada'}!`;
                    break;
                default:
                    return interaction.reply({ content: '❌ Erro interno de configuração.', ephemeral: true });
            }

            await db.set('ticket_channels_config', tCfg);
            
            // Solução: Enviar a mensagem de sucesso e pedir para reabrir.
            return interaction.reply({ content: successMessage, ephemeral: true });
        }

	        if (interaction.customId === 'modal_produto') {
	            const nome = interaction.fields.getTextInputValue('p_nome');
	            const preco = interaction.fields.getTextInputValue('p_preco');
	            const desc = interaction.fields.getTextInputValue('p_desc');
	            const img = interaction.fields.getTextInputValue('p_img');
	            const canalId = interaction.fields.getTextInputValue('p_canal');
	
	            const canal = await interaction.guild.channels.fetch(canalId).catch(() => null);
	            if (!canal) return interaction.reply({ content: '❌ Canal inválido!', ephemeral: true });
	
	            // Salva o produto no banco de dados com estoque vazio
	            const newProduct = {
	                id: Date.now().toString(),
	                name: nome,
	                price: preco,
	                description: desc,
	                image: img,
	                channelId: canalId,
	                stock: [] // Estoque inicial vazio
	            };
	            await saveProduct(newProduct);
	
	            const embed = new EmbedBuilder().setTitle(nome).setDescription(`${desc}\n\n**Valor:** R$ ${preco}`).setColor(config.cor);
	            if (img) embed.setImage(img);
	
	            const row = new ActionRowBuilder().addComponents(
	                new ButtonBuilder().setCustomId(`buy_${newProduct.id}`).setLabel('Comprar').setStyle(ButtonStyle.Success).setEmoji('🛒')
	            );
	
	            await canal.send({ embeds: [embed], components: [row] });
	            return interaction.reply({ content: '✅ Produto criado e enviado! Lembre-se de adicionar estoque.', ephemeral: true });
	        }

	        if (interaction.customId === 'modal_create_coupon') {
	            const code = interaction.fields.getTextInputValue('coupon_code').toUpperCase();
	            const discount = parseFloat(interaction.fields.getTextInputValue('coupon_discount'));
	            const limit = parseInt(interaction.fields.getTextInputValue('coupon_limit'));

	            if (isNaN(discount) || discount <= 0 || discount > 100) {
	                return interaction.reply({ content: '❌ Desconto inválido. Use um número entre 1 e 100.', ephemeral: true });
	            }
	            if (isNaN(limit) || limit < 0) {
	                return interaction.reply({ content: '❌ Limite de uso inválido. Use um número inteiro positivo.', ephemeral: true });
	            }

	            const newCoupon = {
	                code: code,
	                discount: discount,
	                limit: limit,
	                uses: 0
	            };

	            await db.push('coupons', newCoupon);
	            return interaction.reply({ content: `✅ Cupom **${code}** criado com ${discount}% de desconto e limite de ${limit === 0 ? 'usos ilimitados' : limit + ' usos'}.`, ephemeral: true });
	        }
	
	        if (interaction.customId.startsWith('modal_stock_')) {
	            const productId = interaction.customId.replace('modal_stock_', '');
	            const stockItems = interaction.fields.getTextInputValue('stock_items');
	            const product = await getProduct(productId);
	
	            if (!product) return interaction.reply({ content: '❌ Produto não encontrado.', ephemeral: true });
	
	            // Adiciona os novos itens ao estoque, separando por linha
	            const newItems = stockItems.split('\n').filter(item => item.trim() !== '');
	            product.stock.push(...newItems);
	            
	            await saveProduct(product);
	
	            return interaction.reply({ content: `✅ ${newItems.length} itens adicionados ao estoque de **${product.name}**. Total em estoque: ${product.stock.length}`, ephemeral: true });
	        }

	        if (interaction.customId === 'modal_create_ad') {
	            const channelId = interaction.fields.getTextInputValue('ad_channel');
	            const message = interaction.fields.getTextInputValue('ad_message');
	            const time = interaction.fields.getTextInputValue('ad_time'); // Ex: 14:30

	            const [hour, minute] = time.split(':').map(Number);

	            if (isNaN(hour) || isNaN(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
	                return interaction.reply({ content: '❌ Horário inválido. Use o formato HH:MM (Ex: 14:30).', ephemeral: true });
	            }

	            const newAd = {
	                channelId: channelId,
	                message: message,
	                hour: hour,
	                minute: minute,
	                lastSent: 0
	            };

	            await db.push('scheduled_ads', newAd);
	            return interaction.reply({ content: `✅ Anúncio agendado para ser enviado diariamente às **${time}** no canal com ID **${channelId}**.`, ephemeral: true });
	        }
    }

    // --- BUTTON/SELECT CLICKS ---
    if (interaction.isButton() || interaction.isStringSelectMenu()) {
        const customId = interaction.isStringSelectMenu() ? interaction.values[0] : interaction.customId;

        if (customId === 'btn_cfg_global') {
            const modal = new ModalBuilder().setCustomId('btn_cfg_global').setTitle('🌍 Configuração Global');
            modal.addComponents(
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('g_pix').setLabel('Chave PIX').setStyle(TextInputStyle.Short).setValue(config.pix).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('g_cor').setLabel('Cor Hex (ex: #ff0000)').setStyle(TextInputStyle.Short).setValue(config.cor).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('g_banner').setLabel('URL do Banner Global').setStyle(TextInputStyle.Short).setValue(config.banner || '').setRequired(false))
            );
            await interaction.showModal(modal);
        }

	        if (customId === 'btn_cfg_ticket') {
	            return showTicketConfigPanel(interaction);
	        }

	        if (customId === 'btn_cfg_shop') {
	            return showShopConfigPanel(interaction);
	        }
	
	        if (customId === 'btn_back_config') {
	            // Re-show the main config panel
	            const embed = new EmbedBuilder()
	                .setTitle('⚙️ CENTRAL DE CONTROLE')
	                .setDescription('Clique nos botões abaixo para configurar o bot via janelas (Modais).')
	                .setColor(config.cor);
	            if (config.banner) embed.setImage(config.banner);
	
	            const row = new ActionRowBuilder().addComponents(
	                new ButtonBuilder().setCustomId('btn_cfg_global').setLabel('Config Global').setEmoji('🌍').setStyle(ButtonStyle.Primary),
	                new ButtonBuilder().setCustomId('btn_cfg_ticket').setLabel('Config Ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary),
	                new ButtonBuilder().setCustomId('btn_cfg_shop').setLabel('Loja').setEmoji('🛒').setStyle(ButtonStyle.Primary)
	            );
	
	            return interaction.update({ embeds: [embed], components: [row] });
	        }

	        if (customId === 'btn_back_shop') {
	            return showShopConfigPanel(interaction);
	        }

	        if (customId === 'shop_manage_coupons') {
	            return showCouponManagementPanel(interaction);
	        }

	        if (customId === 'shop_manage_ads') {
	            return showAdManagementPanel(interaction);
	        }

	        if (customId === 'shop_show_stats') {
	            return showStatsPanel(interaction);
	        }

	        if (customId === 'shop_create_ad') {
	            const modal = new ModalBuilder().setCustomId('modal_create_ad').setTitle('📢 Criar Novo Anúncio');
	            modal.addComponents(
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('ad_channel').setLabel('ID do Canal de Destino').setStyle(TextInputStyle.Short).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('ad_message').setLabel('Mensagem do Anúncio').setStyle(TextInputStyle.Paragraph).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('ad_time').setLabel('Horário de Envio (Ex: 14:30)').setStyle(TextInputStyle.Short).setRequired(true))
	            );
	            await interaction.showModal(modal);
	        }

	        if (customId === 'shop_create_coupon') {
	            const modal = new ModalBuilder().setCustomId('modal_create_coupon').setTitle('🎁 Criar Novo Cupom');
	            modal.addComponents(
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('coupon_code').setLabel('Código do Cupom (Ex: BLACK10)').setStyle(TextInputStyle.Short).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('coupon_discount').setLabel('Desconto (%)').setStyle(TextInputStyle.Short).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('coupon_limit').setLabel('Limite de Usos (0 para ilimitado)').setStyle(TextInputStyle.Short).setRequired(true))
	            );
	            await interaction.showModal(modal);
	        }

	        if (customId === 'shop_create_product') {
	            // Reusa o modal do comando /criar_produto
	            const modal = new ModalBuilder().setCustomId('modal_produto').setTitle('🛒 Criar Novo Produto');
	            modal.addComponents(
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_nome').setLabel('Nome do Produto').setStyle(TextInputStyle.Short).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_preco').setLabel('Preço (Ex: 10.00)').setStyle(TextInputStyle.Short).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_desc').setLabel('Descrição').setStyle(TextInputStyle.Paragraph).setRequired(true)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_img').setLabel('URL da Imagem (Opcional)').setStyle(TextInputStyle.Short).setRequired(false)),
	                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('p_canal').setLabel('ID do Canal').setStyle(TextInputStyle.Short).setRequired(true))
	            );
	            await interaction.showModal(modal);
	        }

	        if (customId === 'shop_manage_stock') {
	            return showStockManagementPanel(interaction);
	        }

	        if (customId.startsWith('select_stock_product')) {
	            const productId = interaction.values[0];
	            const product = await getProduct(productId);
	            
	            const modal = new ModalBuilder().setCustomId(`modal_stock_${productId}`).setTitle(`📦 Estoque: ${product.name}`);
	            modal.addComponents(
	                new ActionRowBuilder().addComponents(
	                    new TextInputBuilder()
	                        .setCustomId('stock_items')
	                        .setLabel(`Adicionar Itens (1 por linha). Estoque atual: ${product.stock.length}`)
	                        .setStyle(TextInputStyle.Paragraph)
	                        .setPlaceholder('Ex: chave-de-licenca-1\nchave-de-licenca-2\n...')
	                        .setRequired(true)
	                )
	            );
	            await interaction.showModal(modal);
	        }

        if (interaction.isStringSelectMenu() && interaction.customId === 'select_cfg_ticket') {
            const selected = interaction.values[0];
            const tCfg = await getTicketChannelsConfig();
            let modal;

            switch (selected) {
                case 'cfg_log_channel':
                case 'cfg_review_channel':
                case 'cfg_category':
                    const key = selected.replace('cfg_', '');
                    modal = new ModalBuilder().setCustomId(`modal_${selected}`).setTitle('Configurar Canal/Categoria');
                    modal.addComponents(
                        new ActionRowBuilder().addComponents(
                            new TextInputBuilder()
                                .setCustomId('input_id')
                                .setLabel('ID do Canal/Categoria')
                                .setStyle(TextInputStyle.Short)
                                .setValue(tCfg[`${key}_id`] || tCfg[key] || '')
                                .setRequired(true)
                        )
                    );
                    await interaction.showModal(modal);
                    break;
                case 'cfg_staff_role':
                    modal = new ModalBuilder().setCustomId(`modal_${selected}`).setTitle('Configurar Cargo Staff');
                    modal.addComponents(
                        new ActionRowBuilder().addComponents(
                            new TextInputBuilder()
                                .setCustomId('input_id')
                                .setLabel('ID do Cargo')
                                .setStyle(TextInputStyle.Short)
                                .setValue(tCfg.staff_role_id || '')
                                .setRequired(true)
                        )
                    );
                    await interaction.showModal(modal);
                    break;
                case 'cfg_hours':
                    modal = new ModalBuilder().setCustomId(`modal_${selected}`).setTitle('Configurar Horário de Atendimento');
                    modal.addComponents(
                        new ActionRowBuilder().addComponents(
                            new TextInputBuilder()
                                .setCustomId('input_hours')
                                .setLabel('Horário (Ex: 9h às 18h)')
                                .setStyle(TextInputStyle.Short)
                                .setValue(tCfg.hours === 'Não configurado.' ? '' : tCfg.hours)
                                .setRequired(true)
                        )
                    );
                    await interaction.showModal(modal);
                    break;
                case 'cfg_inactivity':
                    modal = new ModalBuilder().setCustomId(`modal_${selected}`).setTitle('Fechar por Inatividade');
                    modal.addComponents(
                        new ActionRowBuilder().addComponents(
                            new TextInputBuilder()
                                .setCustomId('input_toggle')
                                .setLabel('Ativar ou Desativar (A/D)')
                                .setStyle(TextInputStyle.Short)
                                .setValue(tCfg.inactivity_close ? 'A' : 'D')
                                .setRequired(true)
                        )
                    );
                    await interaction.showModal(modal);
                    break;
                case 'cfg_ai':
                    modal = new ModalBuilder().setCustomId(`modal_${selected}`).setTitle('IA de Atendimento');
                    modal.addComponents(
                        new ActionRowBuilder().addComponents(
                            new TextInputBuilder()
                                .setCustomId('input_api_key')
                                .setLabel('API Key da IA (Opcional)')
                                .setStyle(TextInputStyle.Short)
                                .setValue(tCfg.ai_api_key || '')
                                .setRequired(false)
                        ),
                        new ActionRowBuilder().addComponents(
                            new TextInputBuilder()
                                .setCustomId('input_toggle')
                                .setLabel('Ativar ou Desativar (A/D)')
                                .setStyle(TextInputStyle.Short)
                                .setValue(tCfg.ai_enabled ? 'A' : 'D')
                                .setRequired(true)
                        )
                    );
                    await interaction.showModal(modal);
                    break;
            }
            return;
        }

        if (customId.startsWith('tkt_open_')) {
            const tCfg = await db.get('ticket_config');
            const category = interaction.guild.channels.cache.get(tCfg.categoria);
            
            const channel = await interaction.guild.channels.create({
                name: `ticket-${interaction.user.username}`,
                type: ChannelType.GuildText,
                parent: category ? category.id : null,
                permissionOverwrites: [
                    { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                    { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] }
                ]
            });

            const embed = new EmbedBuilder()
                .setTitle('🎫 SUPORTE ABERTO')
                .setDescription(`Olá ${interaction.user}, aguarde um momento. Nossa equipe já vai te atender.\n\n**Motivo:** ${customId.includes('select') ? 'Selecionado no menu' : 'Botão clicado'}`)
                .setColor(config.cor);
            
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('close_ticket').setLabel('Fechar Ticket').setStyle(ButtonStyle.Danger).setEmoji('🔒')
            );

            await channel.send({ embeds: [embed], components: [row] });
            return interaction.reply({ content: `✅ Ticket aberto em ${channel}`, ephemeral: true });
        }

        if (customId === 'close_ticket') {
            await interaction.reply('🔒 Fechando ticket em 5 segundos...');
            setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
        }

	        if (customId.startsWith('buy_')) {
	            const productId = customId.replace('buy_', '');
	            const product = await getProduct(productId);
	
	            if (!product) return interaction.reply({ content: '❌ Produto não encontrado.', ephemeral: true });
	
	            // 1. Checar Estoque
	            if (product.stock.length === 0) {
	                return interaction.reply({ content: `❌ O produto **${product.name}** está fora de estoque.`, ephemeral: true });
	            }
	
	            // 2. Simular Criação do Carrinho (Futuramente será um canal)
	            // Por enquanto, apenas mostra o PIX e simula a entrega.
	            
	            const embed = new EmbedBuilder()
	                .setTitle('🛒 PAGAMENTO PIX')
	                .setDescription(`Realize o pagamento para receber seu produto.\n\n**Chave PIX:** \`${config.pix}\``)
	                .setColor(config.cor)
	                .setImage(`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(config.pix)}`);
	            
	            const deliverButton = new ActionRowBuilder().addComponents(
	                new ButtonBuilder().setCustomId(`deliver_${productId}`).setLabel('Simular Pagamento e Entrega').setStyle(ButtonStyle.Success).setEmoji('✅')
	            );
	
	            return interaction.reply({ embeds: [embed], components: [deliverButton], ephemeral: true });
	        }

	        if (customId.startsWith('deliver_')) {
	            const productId = customId.replace('deliver_', '');
	            const product = await getProduct(productId);
	
	            if (!product || product.stock.length === 0) {
	                return interaction.update({ content: '❌ Erro na entrega ou estoque esgotado.', components: [], embeds: [] });
	            }
	
	            // 3. Entregar Item e Remover do Estoque
	            const deliveredItem = product.stock.shift(); // Pega o primeiro item e remove
	            await saveProduct(product);
	
	            // 4. Registrar Venda (Para Estatísticas - Fase 2)
	            await db.push('sales_history', { productId, userId: interaction.user.id, timestamp: Date.now(), price: product.price });
	
	            const deliveryEmbed = new EmbedBuilder()
	                .setTitle('✅ ENTREGA REALIZADA!')
	                .setDescription(`Obrigado por sua compra! Aqui está o seu item:\n\n\`\`\`\n${deliveredItem}\n\`\`\`\n\n**Estoque restante:** ${product.stock.length}`)
	                .setColor(ButtonStyle.Success);
	
	            return interaction.update({ embeds: [deliveryEmbed], components: [] });
	        }
    }
});

client.login(process.env.TOKEN);
