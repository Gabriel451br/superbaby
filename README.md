# SuperBaby

App (PWA) para acompanhar o crescimento da sua filha, em português, que funciona no celular e offline.

## O que tem
- **Perfil**: nome, foto, data de nascimento, peso e comprimento ao nascer.
- **Crescimento**: peso, altura e perímetro cefálico com foto do dia, gráfico com curvas de referência da OMS (meninas) e álbum por idade.
- **Saúde**
  - **Vacinas**: calendário do SUS (PNI) com datas calculadas pelo nascimento, status (tomada / atrasada / próxima), local, lote, reações e vacinas extras.
  - **Exames e consultas**: triagem neonatal (pezinho, orelhinha, olhinho, coraçãozinho, linguinha), consultas de puericultura e registro de exames com foto e resultado.
- **Atividades** (a aba principal): do nascimento e do puerpério, depois mês a mês até 1 ano, a cada 2 meses até 2 anos e depois por ano até 6 anos. Cada fase tem:
  - marcos a atingir (com a data em que aconteceu);
  - rotina de **30 minutos** com brincadeiras e exercícios, marcação de "feito hoje" e **rotina guiada com cronômetro**;
  - exercícios de recuperação para a mamãe no puerpério;
  - sinais para conversar com a pediatra.
- **Lembretes**: lembretes próprios (com repetição), avisos automáticos de vacinas e consultas, notificações e exportação para o calendário do celular (`.ics`, com aviso 7 dias antes e na véspera).
- **Backup**: baixar e restaurar todos os dados (Configurações).

## Conta compartilhada (Supabase)
Login simples com **nome do bebê + senha**. Pai, mãe, avós ou babá entram com os mesmos dados e veem tudo
sincronizado (medidas, fotos, vacinas, exames, lembretes, marcos e atividades). Outras famílias podem criar
a conta do próprio bebê em "Criar conta".

- O app continua funcionando offline: os dados ficam no aparelho e sincronizam quando houver internet
  (ao abrir, a cada 20 s e logo após cada alteração).
- Cada registro sincroniza separado, então duas pessoas podem editar ao mesmo tempo.
- Banco: projeto `Claude_Projects`, tabelas `superbaby_*` (esquema em `supabase/schema.sql`). As tabelas não têm
  acesso direto; tudo passa por funções `superbaby_*` que exigem o token da sessão. Senhas guardadas com bcrypt e
  bloqueio de 15 min após 8 tentativas erradas.
- Também dá para usar sem conta ("Usar só neste aparelho"). Faça backups em Configurações.

## Como usar
Ele precisa ser servido por HTTP(S) para instalar e funcionar offline. Por exemplo, ative o GitHub Pages
neste repositório (Settings → Pages → branch) e abra o endereço no celular:
- Android/Chrome: menu ⋮ → **Instalar app**
- iPhone/Safari: Compartilhar → **Adicionar à Tela de Início** (notificações no iPhone só funcionam com o app instalado)

Para testar no computador: `python3 -m http.server` nesta pasta e abra `http://localhost:8000`.

## Aviso
Conteúdo informativo, baseado na Caderneta da Criança (Ministério da Saúde), no Calendário Nacional de
Vacinação e nos marcos do CDC. Não substitui a pediatra. O calendário oficial de vacinas muda: confira na UBS.
