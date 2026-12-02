import bcrypt from 'bcryptjs';
import { normalizeLoginEmail, verifyLoginPassword } from '../authPassword';
import { getSessionSecret, issueSession, resolveAuthenticatedUser } from '../installments';
import { isPrivilegedUser } from '../../src/config/companyPermissions';
import { checkLoginRateLimit, resetLoginRateLimit } from '../security';

export interface AuthRoutesDeps {
  getClientIp: (req: any) => string;
  logAction: (
    userId: string | null,
    userEmail: string | null,
    userName: string | null,
    action: string,
    entity?: string | null,
    entityId?: string | null,
    details?: any,
    ipAddress?: string
  ) => Promise<void>;
}

export function registerAuthRoutes(app: any, prisma: any, deps: AuthRoutesDeps) {
  const { getClientIp, logAction } = deps;

  app.post('/api/login', async (req: any, res: any) => {
    const clientIp = getClientIp(req);
    try {
      const rateCheck = checkLoginRateLimit(clientIp);
      if (!rateCheck.allowed) {
        return res.status(429).json({
          error: `Muitas tentativas de login incorretas. Tente novamente em ${rateCheck.waitSeconds} segundos.`,
        });
      }

      const { password } = req.body;
      const email = normalizeLoginEmail(req.body.email);
      if (!email) {
        return res.status(400).json({ error: 'E-mail ou usuário é obrigatório' });
      }

      const user = await prisma.user.findFirst({
        where: {
          OR: [
            { email },
            { email: `${email}@grupoqmax.com.br` },
            { email: `${email.replace(/_/g, '.')}@grupoqmax.com.br` },
            { email: `${email}@fechamento.com.br` },
            { email: `${email}@qmax.com` },
          ],
        },
        include: {
          sectorPermissions: true,
          screenPermissions: true,
          responsibleAssignments: { select: { companyId: true, sector: true } },
          companyAccess: {
            include: { company: { select: { id: true, name: true, cnpj: true } } },
          },
        },
      });

      if (!user) {
        await logAction(null, email, 'Desconhecido', 'LOGIN_FALHA', 'AUTENTICACAO', null, { motivo: 'Credenciais inválidas' }, clientIp);
        return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      }

      if (!user.active) {
        await logAction(user.id, user.email, user.name || 'Usuário Inativo', 'LOGIN_FALHA', 'AUTENTICACAO', user.id, { motivo: 'Usuário inativo' }, clientIp);
        return res.status(403).json({ error: 'Usuário inativo. Contate o administrador.' });
      }

      if (typeof password !== 'string' || !password) {
        await logAction(user.id, user.email, user.name || 'Usuário', 'LOGIN_FALHA', 'AUTENTICACAO', user.id, { motivo: 'Senha não informada' }, clientIp);
        return res.status(401).json({ error: 'Informe sua senha.' });
      }

      const valid = verifyLoginPassword(user.password, password);
      if (!valid) {
        await logAction(user.id, user.email, user.name || 'Usuário', 'LOGIN_FALHA', 'AUTENTICACAO', user.id, { motivo: 'Credenciais inválidas' }, clientIp);
        return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      }

      resetLoginRateLimit(clientIp);

      void logAction(
        user.id,
        user.email,
        user.name || 'Usuário',
        'LOGIN',
        'AUTENTICACAO',
        user.id,
        { motivo: 'Login realizado com sucesso', role: user.role },
        clientIp
      );

      const { password: _, ...userSafe } = user;
      res.json({ ...userSafe, sessionToken: issueSession(user.id, getSessionSecret()) });
    } catch (error) {
      console.error('Erro no login:', error);
      res.status(500).json({ error: 'Erro ao processar login' });
    }
  });

  app.post('/api/session/refresh', async (req: any, res: any) => {
    try {
      const resolved = await resolveAuthenticatedUser(prisma, req);
      if (!resolved) {
        return res.status(401).json({ error: 'Sessão inválida.' });
      }
      if (!resolved.active) {
        return res.status(403).json({ error: 'Usuário inativo.' });
      }
      const fullUser = await prisma.user.findUnique({
        where: { id: resolved.id },
        include: {
          sectorPermissions: true,
          screenPermissions: true,
          responsibleAssignments: { select: { companyId: true, sector: true } },
          companyAccess: {
            include: { company: { select: { id: true, name: true, cnpj: true } } },
          },
        },
      });
      if (!fullUser || !fullUser.active) {
        return res.status(401).json({ error: 'Usuário não disponível.' });
      }
      const { password: _, ...userSafe } = fullUser;
      res.json({ ...userSafe, sessionToken: issueSession(fullUser.id, getSessionSecret()) });
    } catch (error) {
      console.error('Erro ao renovar sessão:', error);
      res.status(500).json({ error: 'Erro ao renovar sessão' });
    }
  });

  app.post('/api/logout', async (req: any, res: any) => {
    const clientIp = getClientIp(req);
    try {
      const { userId, userEmail, userName } = req.body;
      if (userId || userEmail) {
        void logAction(
          userId || null,
          userEmail || null,
          userName || 'Usuário',
          'LOGOUT',
          'AUTENTICACAO',
          userId || null,
          { motivo: 'Logout efetuado com sucesso' },
          clientIp
        );
      }
      res.json({ success: true });
    } catch (error) {
      console.error('Erro no logout:', error);
      res.status(500).json({ error: 'Erro ao registrar logout' });
    }
  });

  app.post('/api/user/change-password', async (req: any, res: any) => {
    const clientIp = getClientIp(req);
    try {
      const actor = await resolveAuthenticatedUser(prisma, req);
      if (!actor) {
        return res.status(401).json({ error: 'Sessão necessária para alterar a senha. Faça login novamente.' });
      }

      const { userId, currentPassword, newPassword } = req.body;
      const targetUserId = userId || actor.id;

      if (!newPassword || typeof newPassword !== 'string' || newPassword.trim().length < 6) {
        return res.status(400).json({ error: 'A nova senha deve ter no mínimo 6 caracteres.' });
      }

      const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
      if (!targetUser) {
        return res.status(404).json({ error: 'Usuário não encontrado.' });
      }

      const isSelf = actor.id === targetUserId;
      if (isSelf) {
        if (!currentPassword) {
          return res.status(400).json({ error: 'Informe sua senha atual para continuar.' });
        }
        const valid = verifyLoginPassword(targetUser.password, currentPassword);
        if (!valid) {
          return res.status(401).json({ error: 'A senha atual digitada está incorreta.' });
        }
      } else {
        if (!isPrivilegedUser(actor)) {
          return res.status(403).json({ error: 'Permissão negada. Apenas Administradores e Sócios podem alterar senhas de outros usuários.' });
        }
        if (actor.role === 'SOCIO' && targetUser.role === 'ADMIN') {
          return res.status(403).json({ error: 'Sócios não podem alterar a senha de administradores.' });
        }
      }

      const hashedPassword = bcrypt.hashSync(newPassword.trim(), 10);
      await prisma.user.update({
        where: { id: targetUserId },
        data: { password: hashedPassword },
      });

      await logAction(
        actor.id,
        actor.email,
        actor.name || actor.email,
        'ALTEROU_SENHA',
        'USUARIO',
        targetUser.id,
        {
          alvoEmail: targetUser.email,
          alvoNome: targetUser.name,
          alteradoPorAdmin: !isSelf,
        },
        clientIp
      );

      res.json({ success: true, message: 'Senha alterada com sucesso!' });
    } catch (error) {
      console.error('Erro ao alterar senha:', error);
      res.status(500).json({ error: 'Erro ao alterar a senha.' });
    }
  });
}
