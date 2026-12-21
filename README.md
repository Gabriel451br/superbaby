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

Os dados ficam só no aparelho (IndexedDB). Faça backups de vez em quando.

## Como usar
Ele precisa ser servido por HTTP(S) para instalar e funcionar offline. Por exemplo, ative o GitHub Pages
neste repositório (Settings → Pages → branch) e abra o endereço no celular:
- Android/Chrome: menu ⋮ → **Instalar app**
- iPhone/Safari: Compartilhar → **Adicionar à Tela de Início** (notificações no iPhone só funcionam com o app instalado)

Para testar no computador: `python3 -m http.server` nesta pasta e abra `http://localhost:8000`.

## Aviso
Conteúdo informativo, baseado na Caderneta da Criança (Ministério da Saúde), no Calendário Nacional de
Vacinação e nos marcos do CDC. Não substitui a pediatra. O calendário oficial de vacinas muda: confira na UBS.
