import { chromium, type BrowserContext, type Page } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import mariadb from 'mariadb';
import 'dotenv/config';
import { getOutlookVerificationCode } from './read-outlook-code';

// Configurações
const USER_DESKTOP = path.join(os.homedir(), 'Desktop');
const BACKUP_DIR = process.env.DOMINIO_BACKUP_DIR || path.join(USER_DESKTOP, 'backups_dominio');
const PROFILE_DIR = process.env.DOMINIO_PROFILE_DIR || path.join(os.homedir(), 'AppData', 'Local', 'DominioBotProfile');
const TARGET_URL = 'https://suporte.dominioatendimento.com/backup/faces/bkp-realizado.html';

const DOMINIO_EMAIL = process.env.DOMINIO_EMAIL || '';
const DOMINIO_SENHA = process.env.DOMINIO_SENHA || '';
const DOMINIO_RECOVERY_CODE = process.env.DOMINIO_RECOVERY_CODE || '';

// Garantir que a pasta de destino exista
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

// Limpeza inteligente: mantém o mais recente de cada tipo
function cleanOldBackups(keepCount = 1) {
  try {
    const allFiles = fs.readdirSync(BACKUP_DIR)
      .filter(f => f.toLowerCase().endsWith('.dom'))
      .map(name => {
        const fullPath = path.join(BACKUP_DIR, name);
        const stats = fs.statSync(fullPath);
        const isCompleto = name.toUpperCase().includes('C.DOM');
        return {
          name,
          fullPath,
          isCompleto,
          mtime: stats.mtimeMs,
          sizeMb: (stats.size / 1024 / 1024).toFixed(1)
        };
      });

    const completos = allFiles.filter(f => f.isCompleto).sort((a, b) => b.mtime - a.mtime);
    const modificacoes = allFiles.filter(f => !f.isCompleto).sort((a, b) => b.mtime - a.mtime);

    if (completos.length > keepCount) {
      for (const item of completos.slice(keepCount)) {
        console.log(`🗑️ Removendo backup completo anterior: ${item.name} (${item.sizeMb} MB)`);
        fs.unlinkSync(item.fullPath);
      }
    }

    if (modificacoes.length > keepCount) {
      for (const item of modificacoes.slice(keepCount)) {
        console.log(`🗑️ Removendo backup de modificações anterior: ${item.name} (${item.sizeMb} MB)`);
        fs.unlinkSync(item.fullPath);
      }
    }
  } catch (err) {
    console.warn('Aviso ao gerenciar retenção de backups:', err);
  }
}

// Trata o fluxo completo de login (tela "Vamos começar" -> Email -> Senha -> 2FA)
async function handleLoginFlow(page: Page): Promise<void> {
  console.log('🔄 Monitorando autenticação...');
  const maxWaitMs = 300000; // 5 minutos
  const startTime = Date.now();

  while (Date.now() - startTime < maxWaitMs) {
    const url = page.url();

    // 1. Já está na tela de backups
    if (url.includes('suporte.dominioatendimento.com') && url.includes('bkp-realizado')) {
      console.log('✅ Acesso confirmado à Central de Backups!');
      return;
    }

    console.log(`🔎 Analisando tela: ${url.replace('https://', '').slice(0, 45)}...`);

    // 2. Tela "Vamos começar" com o botão azul "Entrar" (conforme imagem do Onvio)
    const isVamosComecar = await page.evaluate(() => {
      const text = (document.body.innerText || '').toLowerCase();
      return text.includes('vamos começar') || text.includes('vamos comecar');
    }).catch(() => false);

    if (isVamosComecar) {
      console.log('🚪 Tela "Vamos começar" detectada. Acionando botão "Entrar"...');
      
      // 1. Tenta clique direto via texto pelo Playwright
      try {
        await page.click('text=/^\\s*entrar\\s*$/i', { timeout: 2000, force: true });
      } catch {
        try {
          await page.click('button:has-text("Entrar")', { timeout: 2000, force: true });
        } catch {}
      }

      // 2. Tenta clique por coordenadas físicas do mouse
      try {
        const btn = page.locator('button, a, div[role="button"]').filter({ hasText: /^Entrar$/i }).first();
        const box = await btn.boundingBox();
        if (box) {
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        }
      } catch {}

      // 3. Tenta via eventos nativos completos do navegador (Pointer + Mouse)
      await page.evaluate(() => {
        const candidates = Array.from(document.querySelectorAll('button, a, div[role="button"], span, input'));
        for (const el of candidates) {
          const text = (el.textContent || (el as HTMLInputElement).value || '').trim();
          if (/^entrar$/i.test(text)) {
            (el as HTMLElement).focus();
            el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
            el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            (el as HTMLElement).click();
          }
        }
      }).catch(() => {});

      // 4. Pressiona tecla Enter no teclado
      await page.keyboard.press('Enter').catch(() => {});

      await page.waitForTimeout(3000);
      continue;
    }

    // 2.1. Conta já salva/lembrada no navegador
    try {
      const savedAccount = page.locator('.account-tile, [data-testid="account-item"], button:has-text("@"), div[role="button"]:has-text("@")').first();
      if (await savedAccount.isVisible({ timeout: 1000 }).catch(() => false)) {
        console.log('👆 Conta salva encontrada no navegador. Clicando na conta...');
        await savedAccount.click({ force: true }).catch(() => {});
        await page.waitForTimeout(2000);
        continue;
      }
    } catch {}

    // 2.2. Marcar opção de lembrar dispositivo / manter conectado se visível
    try {
      const rememberCheckbox = page.locator('input[type="checkbox"]').first();
      if (await rememberCheckbox.isVisible({ timeout: 500 }).catch(() => false)) {
        const isChecked = await rememberCheckbox.isChecked().catch(() => true);
        if (!isChecked) {
          console.log('☑️ Marcando opção para lembrar este dispositivo / manter conectado...');
          await rememberCheckbox.check({ force: true }).catch(() => {});
        }
      }
    } catch {}

    // 3. Campo de e-mail do Onvio
    try {
      const emailInput = page.locator('input[type="email"], input[name*="email"], input[id*="username"], input[name*="username"]').first();
      if (await emailInput.isVisible({ timeout: 1000 })) {
        const val = await emailInput.inputValue();
        if (!val && DOMINIO_EMAIL) {
          console.log(`✍️ Preenchendo e-mail: ${DOMINIO_EMAIL}...`);
          await emailInput.fill(DOMINIO_EMAIL);
        }
        // Clica em Avançar / Continuar
        const nextBtn = page.locator('button:has-text("Avançar"), button:has-text("Continuar"), button:has-text("Next"), button[type="submit"]').first();
        if (await nextBtn.isVisible({ timeout: 1000 })) {
          console.log('👆 Clicando em Avançar no e-mail...');
          await nextBtn.click();
          await page.waitForTimeout(2000);
          continue;
        }
      }
    } catch {}

    // 4. Campo de senha
    try {
      const passInput = page.locator('input[type="password"]').first();
      if (await passInput.isVisible({ timeout: 1000 })) {
        const val = await passInput.inputValue();
        if (!val && DOMINIO_SENHA) {
          console.log('✍️ Preenchendo senha configurada...');
          await passInput.fill(DOMINIO_SENHA);
        }
        // Clica em Entrar / Sign in
        const submitBtn = page.locator('button[type="submit"], button:has-text("Entrar"), button:has-text("Sign in")').first();
        if (await submitBtn.isVisible({ timeout: 1000 })) {
          console.log('👆 Clicando em Entrar na tela de senha...');
          await submitBtn.click();
          await page.waitForTimeout(3000);
          continue;
        }
      }
    } catch {}

    // 5. Se estiver em transição de loopback do Onvio, aguarda o SSO concluir naturalmente
    if (url.includes('loopback')) {
      console.log('⏳ Aguardando conclusão do redirecionamento do Onvio (loopback SSO)...');
      await page.waitForTimeout(4000);
      continue;
    }

    // 5.1. Tratamento específico caso caia na tela "invalido.html" do Suporte Domínio
    if (url.includes('invalido.html')) {
      console.log('⚠️ Detectada tela de sessão inválida (invalido.html) do Suporte Domínio.');

      const pageInfo = await page.evaluate(() => {
        const text = (document.body.innerText || '').trim();
        const links = Array.from(document.querySelectorAll('a')).map(a => `${(a.innerText || '').trim()} (${a.href})`).filter(s => s.length > 5);
        return { text: text.slice(0, 200), links };
      }).catch(() => ({ text: '', links: [] }));

      console.log(`📄 Conteúdo da tela inválida: ${pageInfo.text || 'Sem texto'}`);
      if (pageInfo.links.length > 0) {
        console.log(`🔗 Links disponíveis na tela: ${pageInfo.links.slice(0, 3).join(', ')}`);
      }

      // Tenta clicar em algum link de retorno ou início
      const homeLink = page.locator('a:has-text("Início"), a:has-text("Voltar"), a:has-text("Página Inicial"), a:has-text("Central"), a:has-text("Home")').first();
      if (await homeLink.isVisible({ timeout: 1500 }).catch(() => false)) {
        console.log('👆 Clicando no link da tela para retornar à Central do Suporte...');
        await homeLink.click();
        await page.waitForTimeout(3000);
        continue;
      }

      // Se não houver link funcional, acessa a Central do Suporte para restabelecer a sessão
      console.log('🔄 Acessando a página principal do Suporte Domínio para criar sessão válida...');
      await page.goto('https://suporte.dominioatendimento.com/central.html', { waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(3500);
      continue;
    }

    // 5.2. Se estiver na Central do Suporte ou qualquer tela do suporte (mas ainda não no bkp-realizado)
    if (url.includes('suporte.dominioatendimento.com') && !url.includes('bkp-realizado') && !url.includes('login')) {
      console.log('🧭 Navegando pelo portal do Suporte Domínio para a área de Backups...');

      // Procura link/menu de Backups
      const bkpMenu = page.locator('a:has-text("Backup Realizado"), a:has-text("Backups Realizados"), a:has-text("Download de Backup"), a:has-text("Backup em Nuvem"), a:has-text("Backup")')
        .or(page.locator('[title*="Backup" i], [aria-label*="Backup" i]'))
        .first();

      if (await bkpMenu.isVisible({ timeout: 2000 }).catch(() => false)) {
        console.log('👆 Clicando no menu/item de Backup...');
        await bkpMenu.click({ force: true }).catch(() => {});
        await page.waitForTimeout(3500);
        continue;
      }

      console.log('➡️ Navegando diretamente para a página de backups...');
      await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(3000);
      continue;
    }

    // 6. Tela "Verificar sua identidade - Código de Recuperação" (conforme imagem do Onvio)
    const isRecoveryScreen = await page.evaluate(() => {
      const text = document.body.innerText || '';
      return text.includes('código de recuperação') && (text.includes('inscrição inicial') || text.includes('Insira seu código'));
    }).catch(() => false);

    if (isRecoveryScreen) {
      console.log('🛡️ Detectada tela "Código de Recuperação".');
      if (DOMINIO_RECOVERY_CODE) {
        console.log('🔑 DOMINIO_RECOVERY_CODE configurado no .env. Preenchendo...');
        const recInput = page.locator('input[type="text"], input').first();
        if (await recInput.isVisible({ timeout: 2000 })) {
          await recInput.fill(DOMINIO_RECOVERY_CODE);
          await page.waitForTimeout(800);
          const contBtn = page.getByRole('button', { name: /continuar|avançar|entrar/i })
            .or(page.locator('button:has-text("Continuar"), input[value*="Continuar"]'))
            .first();
          if (await contBtn.isVisible({ timeout: 2000 })) {
            console.log('👆 Clicando em Continuar...');
            await contBtn.click({ force: true });
            await page.waitForTimeout(3000);
            continue;
          }
        }
      } else {
        console.log('📧 Sem código de recuperação único. Clicando em "Tentar outro método" para ir por E-mail...');
        const otherMethodLink = page.locator('text=/tentar outro método|tentar outro metodo|try another method/i').first();
        if (await otherMethodLink.isVisible({ timeout: 2000 }).catch(() => false)) {
          await otherMethodLink.click({ force: true });
          await page.waitForTimeout(2500);
          continue;
        }
      }
    }

    // 6.1. Tela "Selecione um método para verificar sua identidade" (somente quando estiver na lista de opções)
    const isMethodSelection = await page.evaluate(() => {
      const text = document.body.innerText || '';
      return /selecione um método|choose a (verification )?method/i.test(text);
    }).catch(() => false);

    if (isMethodSelection) {
      console.log('🛡️ Detectada tela "Selecione um método para verificar sua identidade"!');

      if (DOMINIO_RECOVERY_CODE) {
        console.log('🔑 DOMINIO_RECOVERY_CODE configurado no .env. Clicando em "Código de recuperação"...');
        const recoveryOption = page.locator('text=/código de recuperação|recuperação|recovery/i').first();
        if (await recoveryOption.isVisible({ timeout: 2000 }).catch(() => false)) {
          await recoveryOption.click({ force: true }).catch(() => {});
          await page.waitForTimeout(2500);
          continue;
        }
      } else {
        console.log('📧 Selecionando método "E-mail" para envio do código de verificação...');
        const emailOption = page.locator('text=/^\\s*e-mail|email\\s*$/i')
          .or(page.getByText('E-mail', { exact: true }))
          .or(page.locator('div:has-text("E-mail"), button:has-text("E-mail"), li:has-text("E-mail"), p:has-text("E-mail")'))
          .first();

        if (await emailOption.isVisible({ timeout: 2000 }).catch(() => false)) {
          await emailOption.click({ force: true }).catch(() => {});
          await page.waitForTimeout(2500);
          continue;
        }
      }
    }

    // 7. Tela de código por E-mail da Thomson Reuters (mfa-email-challenge ou "Enviamos um e-mail com o código")
    const isEmailCodeChallenge = url.includes('mfa-email-challenge') || await page.evaluate(() => {
      const text = document.body.innerText || '';
      return text.includes('Enviamos um e-mail com o código') || text.includes('Inserir o código');
    }).catch(() => false);

    if (isEmailCodeChallenge) {
      console.log('📬 Detectada tela de código por e-mail da Thomson Reuters (mfa-email-challenge)!');

      let extractedCode: string | null = null;
      for (let attempt = 1; attempt <= 10; attempt++) {
        console.log(`⏳ Buscando código na caixa compartilhada do Outlook Web (tentativa ${attempt}/10)...`);
        extractedCode = await getOutlookVerificationCode(page.context());
        if (extractedCode) break;
        await page.waitForTimeout(3000);
      }

      await page.bringToFront().catch(() => {});
      await page.waitForTimeout(500);

      if (extractedCode) {
        console.log(`🎯 Inserindo código de verificação recebido: ${extractedCode}...`);

        // 1. Preenche diretamente no DOM via JavaScript (compatível com qualquer framework/Angular)
        await page.evaluate((code) => {
          const inputs = Array.from(document.querySelectorAll('input')).filter(i => {
            const isHidden = i.type === 'hidden';
            const isReadonly = i.readOnly;
            const isDisabled = i.disabled;
            return !isHidden && !isReadonly && !isDisabled;
          });
          const target = inputs[inputs.length - 1];
          if (target) {
            target.focus();
            target.value = code;
            target.dispatchEvent(new Event('input', { bubbles: true }));
            target.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }, extractedCode).catch(() => {});

        // 2. Preenche via Playwright no último input editável da tela
        const editInputs = page.locator('input:not([disabled]):not([readonly]):not([type="hidden"])');
        const count = await editInputs.count().catch(() => 0);
        const inputToFill = count > 0 ? editInputs.nth(count - 1) : page.locator('input[type="text"]').last();

        if (await inputToFill.isVisible({ timeout: 2000 }).catch(() => false)) {
          await inputToFill.click({ force: true }).catch(() => {});
          await inputToFill.fill(extractedCode).catch(() => {});
        }

        await page.waitForTimeout(800);

        // 3. Clica no botão Continuar
        const contBtn = page.getByRole('button', { name: /continuar|avançar|entrar/i })
          .or(page.locator('button:has-text("Continuar"), input[value*="Continuar"]'))
          .first();

        if (await contBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          console.log('👆 Clicando em Continuar...');
          await contBtn.click({ force: true }).catch(() => {});
        }

        // Pressiona Enter por garantia
        await page.keyboard.press('Enter').catch(() => {});

        await page.waitForTimeout(4000);
        continue;
      } else {
        console.log('ℹ️ Código ainda não obtido. Se você já tem o e-mail aberto no Outlook, pode digitar na tela.');
      }

      await page.waitForTimeout(3000);
      continue;
    }

    // 7.1. Tela genérica de código de verificação (fallback)
    const isMfaUrl = url.includes('mfa') || url.includes('challenge') || url.includes('code') || url.includes('verification') || url.includes('recover');
    let codeInput = page.locator('input[name*="code" i], input[name*="challenge" i], input[name*="otp" i], input[id*="code" i], input[id*="otp" i], input[autocomplete="one-time-code"], input[placeholder*="código" i]').first();

    const isCodeVisible = await codeInput.isVisible({ timeout: 1500 }).catch(() => false);
    if (isMfaUrl || isCodeVisible) {
      console.log('📬 Detectada tela genérica de código de verificação.');

      let codeToFill = '';
      if (DOMINIO_RECOVERY_CODE) {
        console.log('🔑 Preenchendo com código de recuperação do .env...');
        codeToFill = DOMINIO_RECOVERY_CODE;
      } else {
        for (let attempt = 1; attempt <= 8; attempt++) {
          console.log(`⏳ Aguardando e buscando código no Outlook (tentativa ${attempt}/8)...`);
          const extracted = await getOutlookVerificationCode(page.context());
          if (extracted) {
            codeToFill = extracted;
            break;
          }
          await page.waitForTimeout(4000);
        }
      }

      if (codeToFill && isCodeVisible) {
        console.log(`🎯 Inserindo código de verificação: ${codeToFill.replace(/.(?=.{2})/g, '*')}...`);
        await codeInput.fill(codeToFill);
        await page.waitForTimeout(1000);

        const rememberBox = page.locator('input[type="checkbox"]').first();
        if (await rememberBox.isVisible({ timeout: 1000 }).catch(() => false)) {
          console.log('☑️ Marcando "Lembrar deste computador / Manter conectado"...');
          await rememberBox.check({ force: true }).catch(() => {});
        }

        const confirmBtn = page.getByRole('button', { name: /confirmar|verificar|continuar|avançar|entrar|submit/i })
          .or(page.locator('button[type="submit"], input[type="submit"]'))
          .first();

        if (await confirmBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          console.log('👆 Clicando para confirmar o código...');
          await confirmBtn.click({ force: true }).catch(() => {});
          await page.waitForTimeout(4000);
          continue;
        }
      } else {
        console.log('ℹ️ Código não obtido automaticamente. Caso você receba o código, digite-o na tela do navegador.');
      }
    }

    await page.waitForTimeout(2000);
  }

  throw new Error('Tempo limite excedido aguardando login.');
}

// Tenta baixar o primeiro registro que aparece diretamente na tela atual (o backup mais recente)
async function tryDownloadFromCurrentView(page: Page): Promise<string | null> {
  try {
    // 1. Se houver botão Pesquisar, clica para atualizar a grade
    const pesquisarBtn = page.locator('button:has-text("Pesquisar"), input[value*="Pesquisar" i], a:has-text("Pesquisar"), input[type="submit"][value*="Pesquisar" i]')
      .or(page.getByRole('button', { name: /pesquisar/i }))
      .first();

    if (await pesquisarBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
      console.log('🔍 Acionando botão Pesquisar na tela principal...');
      await pesquisarBtn.click({ force: true }).catch(() => {});
      await page.waitForTimeout(3500);
    }

    // 2. Localiza as linhas da tabela que contenham botão/link de download
    const rows = page.locator('table tbody tr').filter({
      has: page.locator('td a, td button, td [onclick], td img')
    });

    const count = await rows.count().catch(() => 0);
    if (count === 0) {
      console.log('ℹ️ Nenhum arquivo listado diretamente na tela principal.');
      return null;
    }

    // Pega a PRIMEIRA linha da tabela (o último backup gerado no topo da lista)
    const targetRow = rows.first();
    const rowText = (await targetRow.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    console.log(`📋 Último backup localizado (1ª linha): ${rowText.slice(0, 90)}...`);

    // Botão de download na linha
    const downloadBtn = targetRow.locator('td:nth-child(2) a, td:nth-child(2) button, a, button, [onclick], [title*="Download" i], [title*="Baixar" i], img').first();

    if (!await downloadBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.log('⚠️ Botão de download não encontrado na primeira linha.');
      return null;
    }

    console.log(`⬇️ Iniciando download do último backup disponível...`);

    const [ download ] = await Promise.all([
      page.waitForEvent('download', { timeout: 600000 }), // até 10 min
      downloadBtn.click({ force: true })
    ]);

    const suggestedName = download.suggestedFilename() || `backup_${Date.now()}.dom`;
    const finalPath = path.join(BACKUP_DIR, suggestedName);

    console.log(`📥 Gravando em disco: ${suggestedName}...`);
    await download.saveAs(finalPath);

    const stats = fs.statSync(finalPath);
    const sizeMb = (stats.size / 1024 / 1024).toFixed(2);

    console.log(`\n🎉 SUCESSO! BACKUP CONCLUÍDO!`);
    console.log(`📄 Arquivo: ${suggestedName}`);
    console.log(`📦 Tamanho: ${sizeMb} MB`);
    console.log(`📍 Caminho: ${finalPath}`);

    return finalPath;
  } catch (err) {
    console.warn('Aviso ao consultar tela principal de backups:', err);
    return null;
  }
}

// Tenta baixar o primeiro backup disponível de uma aba específica
async function tryDownloadFromTab(page: Page, tabName: string): Promise<string | null> {
  try {
    console.log(`🔎 Acessando aba "${tabName}"...`);
    // Localiza e clica na aba
    const tabBtn = page.getByText(tabTextPattern(tabName), { exact: false })
      .or(page.locator(`button:has-text("${tabName}"), a:has-text("${tabName}"), input[value*="${tabName}" i], span:has-text("${tabName}"), td:has-text("${tabName}"), [title*="${tabName}" i]`))
      .first();

    if (await tabBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await tabBtn.click({ force: true }).catch(() => {});
      console.log(`🖱️ Aba "${tabName}" selecionada.`);
      await page.waitForTimeout(2000);
    }

    // Clica no botão PESQUISAR da aba para carregar a listagem (case-insensitive)
    const pesquisarBtn = page.locator('button:has-text("Pesquisar"), input[value*="Pesquisar" i], a:has-text("Pesquisar"), input[type="submit"][value*="Pesquisar" i]')
      .or(page.getByRole('button', { name: /pesquisar/i }))
      .first();

    if (await pesquisarBtn.isVisible({ timeout: 3500 }).catch(() => false)) {
      console.log(`🔍 Acionando botão Pesquisar na aba "${tabName}"...`);
      await pesquisarBtn.click({ force: true }).catch(() => {});
      await page.waitForTimeout(4000);
    }

    // Localiza as linhas da tabela que contenham botão/link de download
    const rows = page.locator('table tbody tr').filter({
      has: page.locator('td a, td button, td [onclick], td img')
    });

    const count = await rows.count().catch(() => 0);
    if (count === 0) {
      console.log(`ℹ️ Nenhum arquivo disponível na aba "${tabName}".`);
      return null;
    }

    // Pega a primeira linha da tabela (o backup mais recente gerado)
    const targetRow = rows.first();
    const rowText = (await targetRow.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    console.log(`📋 Backup localizado: ${rowText.slice(0, 80)}...`);

    // Botão de download na coluna de ação
    const downloadBtn = targetRow.locator('td:nth-child(2) a, td:nth-child(2) button, a, button, [onclick], [title*="Download" i], [title*="Baixar" i], img').first();

    if (!await downloadBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.log('⚠️ Botão de download não encontrado nesta linha.');
      return null;
    }

    console.log(`⬇️ Iniciando download do backup mais recente...`);

    // Aguarda o disparo do download
    const [ download ] = await Promise.all([
      page.waitForEvent('download', { timeout: 300000 }), // até 5 min
      downloadBtn.click({ force: true })
    ]);

    const suggestedName = download.suggestedFilename() || `backup_${Date.now()}.dom`;
    const finalPath = path.join(BACKUP_DIR, suggestedName);

    console.log(`📥 Gravando em disco: ${suggestedName}...`);
    await download.saveAs(finalPath);

    const stats = fs.statSync(finalPath);
    const sizeMb = (stats.size / 1024 / 1024).toFixed(2);

    console.log(`\n🎉 SUCESSO! BACKUP CONCLUÍDO!`);
    console.log(`📄 Arquivo: ${suggestedName}`);
    console.log(`📦 Tamanho: ${sizeMb} MB`);
    console.log(`📍 Caminho: ${finalPath}`);

    return finalPath;
  } catch (err) {
    console.warn(`Aviso ao consultar aba "${tabName}":`, err);
    return null;
  }
}

function tabTextPattern(tab: string): RegExp {
  if (tab.includes('MODIFICA')) return /modifica/i;
  return /completo/i;
}

// Localiza e baixa o último backup gerado (o primeiro que aparece na listagem, seja Completo ou Modificação)
async function downloadLatestBackup(page: Page): Promise<string | null> {
  console.log(`\n====================================================`);
  console.log(`🎯 LOCALIZANDO O ÚLTIMO BACKUP DO DOMÍNIO`);
  console.log(`====================================================`);

  // 1. Tenta baixar o primeiro registro que aparece diretamente na listagem principal
  console.log('⚡ Checando a lista principal de backups (primeiro item exibido na tela)...');
  const directBackup = await tryDownloadFromCurrentView(page);
  if (directBackup) {
    return directBackup;
  }

  // 2. Se a tela padrão não exibiu, checa a aba "COMPLETO"
  console.log('ℹ️ Listagem padrão não retornou; checando aba "COMPLETO"...');
  const compBackup = await tryDownloadFromTab(page, 'COMPLETO');
  if (compBackup) {
    return compBackup;
  }

  // 3. Fallback: checa a aba "SOMENTE MODIFICAÇÕES"
  console.log('ℹ️ Checando aba "SOMENTE MODIFICAÇÕES"...');
  const modBackup = await tryDownloadFromTab(page, 'SOMENTE MODIFICAÇÕES');
  if (modBackup) {
    return modBackup;
  }

  return null;
}

interface DominioLivesRow {
  codi_emp: string;
  nome_emp: string;
  cgce_emp: string;
  vidas: number;
}

function queryDominioLivesViaOdbc(): DominioLivesRow[] | null {
  const connStr = process.env.DOMINIO_ODBC_CONN
    || (process.env.DOMINIO_ODBC_DSN ? `DSN=${process.env.DOMINIO_ODBC_DSN};` : '');
  if (!connStr) return null;

  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Data
$conn = New-Object System.Data.Odbc.OdbcConnection($env:DOMINIO_ODBC_STR)
$conn.Open()
$cmd = $conn.CreateCommand()
$cmd.CommandText = @"
SELECT
  CAST(e.codi_emp AS VARCHAR(20)) AS codi_emp,
  e.nome_emp,
  COALESCE(e.cgce_emp, '') AS cgce_emp,
  COUNT(DISTINCT f.i_empregados) AS vidas
FROM bethadba.geempre e
INNER JOIN bethadba.foempregados f ON f.codi_emp = e.codi_emp
LEFT JOIN bethadba.forescisoes r ON r.codi_emp = f.codi_emp AND r.i_empregados = f.i_empregados
WHERE r.demissao IS NULL
GROUP BY e.codi_emp, e.nome_emp, e.cgce_emp
ORDER BY e.codi_emp
"@
$reader = $cmd.ExecuteReader()
$list = @()
while ($reader.Read()) {
  $list += [PSCustomObject]@{
    codi_emp = [string]$reader['codi_emp']
    nome_emp = [string]$reader['nome_emp']
    cgce_emp = [string]$reader['cgce_emp']
    vidas    = [int]$reader['vidas']
  }
}
$conn.Close()
$list | ConvertTo-Json -Compress
`;

  const output = execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], {
    env: { ...process.env, DOMINIO_ODBC_STR: connStr },
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  }).trim();

  if (!output) return [];
  const parsed = JSON.parse(output);
  return Array.isArray(parsed) ? parsed : [parsed];
}

// Sincroniza as alterações detectadas com a Central de Aprovação do Fechamento Pro
async function syncDownloadedBackupToStaging(fileName: string): Promise<void> {
  const connectionString = process.env.DATABASE_URL || '';
  if (!connectionString) {
    console.warn('⚠️ DATABASE_URL não configurado no .env; pulando envio para aprovação.');
    return;
  }

  const livesRows = (() => {
    try {
      return queryDominioLivesViaOdbc();
    } catch (odbcErr: any) {
      console.warn('⚠️ Falha ao consultar vidas no Domínio via ODBC:', odbcErr?.message || odbcErr);
      return null;
    }
  })();

  if (livesRows === null) {
    console.log('ℹ️ DOMINIO_ODBC_DSN / DOMINIO_ODBC_CONN não configurado. O arquivo .dom é um backup proprietário SQL Anywhere e não pode ser lido diretamente sem restaurar/conectar ao banco Domínio local.');
    return;
  }

  try {
    const url = new URL(connectionString.replace('mysql://', 'http://'));
    const useSsl = url.hostname.includes('azure') || url.searchParams.get('ssl') === 'true';

    const pool = mariadb.createPool({
      host: url.hostname,
      port: Number(url.port) || 3306,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace(/^\//, ''),
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      connectionLimit: 2
    });

    const conn = await pool.getConnection();
    const companies = await conn.query('SELECT id, code, name, cnpj FROM Company WHERE exitDate IS NULL AND deletedAt IS NULL');

    const now = new Date();
    const refMonth = now.getUTCMonth() === 0 ? 12 : now.getUTCMonth();
    const refYear = now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
    const referencePeriod = `${String(refMonth).padStart(2, '0')}/${refYear}`;
    const refDateIso = `${refYear}-${String(refMonth).padStart(2, '0')}-01`;

    const closings = await conn.query(
      'SELECT companyId, columnsData FROM Closing WHERE type = "DP" AND DATE(referencePeriod) = ?',
      [refDateIso]
    );
    const closingByCompany = new Map<string, any>();
    for (const cl of closings) {
      let cols = cl.columnsData;
      if (typeof cols === 'string') {
        try { cols = JSON.parse(cols); } catch { cols = {}; }
      }
      closingByCompany.set(cl.companyId, cols || {});
    }

    const byCnpj = new Map<string, any>();
    const byCode = new Map<string, any>();
    for (const c of companies) {
      if (c.cnpj) byCnpj.set(String(c.cnpj).replace(/\D/g, ''), c);
      if (c.code) byCode.set(String(Number(c.code) || c.code).trim(), c);
    }

    await conn.query('DELETE FROM DominioStagingChange WHERE sourceFile = ? AND columnKey = "dp_qtde_funcionarios" AND status = "PENDING"', [fileName]);

    let queued = 0;
    for (const row of livesRows) {
      const cleanCnpj = String(row.cgce_emp || '').replace(/\D/g, '');
      const cleanCode = String(Number(row.codi_emp) || row.codi_emp || '').trim();
      const comp = (cleanCnpj && byCnpj.get(cleanCnpj)) || (cleanCode && byCode.get(cleanCode));
      if (!comp) continue;

      const currentCols = closingByCompany.get(comp.id) || {};
      const currentVal = currentCols.dp_qtde_funcionarios !== undefined && currentCols.dp_qtde_funcionarios !== null
        ? Number(currentCols.dp_qtde_funcionarios)
        : null;

      if (currentVal === row.vidas) continue;

      await conn.query(
        `INSERT INTO DominioStagingChange
         (id, companyId, companyCode, companyName, sector, referencePeriod, columnKey, columnLabel, currentValue, proposedValue, status, sourceFile, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, 'DP', ?, 'dp_qtde_funcionarios', 'Qtde Funcionários (Vidas)', ?, ?, 'PENDING', ?, NOW(3), NOW(3))`,
        [
          crypto.randomUUID(),
          comp.id,
          comp.code ? String(comp.code) : cleanCode,
          comp.name,
          referencePeriod,
          currentVal !== null ? String(currentVal) : 'Não informado',
          String(row.vidas),
          fileName
        ]
      );
      queued++;
    }

    console.log(`✅ ${queued} alteração(ões) de Quantidade de Vidas enviadas para a Central de Aprovação (${referencePeriod})!`);
    conn.release();
    await pool.end();
  } catch (err) {
    console.warn('Aviso ao registrar alterações no staging:', err);
  }
}

async function run() {
  console.log('====================================================');
  console.log('🤖 ROBÔ DE DOWNLOAD AUTOMÁTICO - SISTEMA DOMÍNIO');
  console.log(`📁 Pasta de Destino: ${BACKUP_DIR}`);
  console.log(`👤 Perfil de Sessão: ${PROFILE_DIR}`);
  console.log('====================================================');

  const isHeadless = process.argv.includes('--headless');

  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(PROFILE_DIR, {
      channel: 'msedge',
      headless: isHeadless,
      acceptDownloads: true,
      viewport: { width: 1366, height: 868 },
      args: ['--disable-blink-features=AutomationControlled'],
    });
  } catch {
    context = await chromium.launchPersistentContext(PROFILE_DIR, {
      headless: isHeadless,
      acceptDownloads: true,
      viewport: { width: 1366, height: 868 },
    });
  }

  const page = context.pages()[0] || await context.newPage();
  let hasError = false;

  try {
    console.log(`🌐 Acessando: ${TARGET_URL}...`);
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Trata o fluxo de login
    await handleLoginFlow(page);

    await page.waitForTimeout(3000);

    // Baixa o ÚLTIMO backup do Domínio (seja Modificações ou Completo)
    const downloadedPath = await downloadLatestBackup(page);

    if (downloadedPath) {
      // Aplica retenção inteligente
      cleanOldBackups(1);

      // Envia as alterações para a Central de Aprovação
      const fileName = path.basename(downloadedPath);
      await syncDownloadedBackupToStaging(fileName);
    } else {
      console.log('⚠️ Nenhum novo backup foi baixado nesta execução.');
    }

    console.log('\n✨ Processamento concluído com sucesso!');

  } catch (err) {
    hasError = true;
    console.error('\n❌ Ocorreu um erro durante a execução:', err);
    const debugPath = path.join(BACKUP_DIR, 'debug_error.png');
    await page.screenshot({ path: debugPath, fullPage: true }).catch(() => {});
    console.log(`📸 Screenshot de diagnóstico salva em: ${debugPath}`);
  } finally {
    if (isHeadless) {
      await context.close();
    } else {
      if (process.argv.includes('--keep-open')) {
        console.log('👀 Modo --keep-open ativado. O navegador permanecerá aberto.');
        await new Promise(() => {}); // Aguarda indefinidamente
      } else if (hasError) {
        console.log('⚠️ Mantendo navegador aberto por 45 segundos para análise...');
        await page.waitForTimeout(45000);
      } else {
        console.log('⏳ Sucesso! Aguardando 10 segundos antes de fechar o navegador...');
        await page.waitForTimeout(10000);
      }
      await context.close();
    }
    console.log('🏁 Robô finalizado.');
  }
}

run().catch(console.error);
