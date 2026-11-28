# Roadmap — Aetheria Online

## Novo objetivo — Apresentação escolar
**Prioridade atual: reformulação do jogo para uma experiência multiplayer curta, acessível e divertida para alunos do 9º ano conhecerem o curso de Desenvolvimento de Sistemas.**

O MMORPG de longa duração deixa de ser o objetivo. O foco passa a ser: criar um personagem, explorar livremente, formar um grupo privado, derrotar um Boss cooperativo e receber uma confirmação de recompensa física organizada pela equipe do evento.

- [x] Nova direção de produto definida pelo usuário em 2026-11-28.
- [x] Direção visual estilizada/colorida aprovada como referência.
- [ ] Reformulação do projeto e simplificação da gameplay.
- [ ] Criador de personagens e personalização visual.
- [ ] Controles responsivos para celular e computador + tela cheia.
- [ ] Exploração livre antes de entrar em grupo.
- [ ] Grupos privados com lista e quantidade de participantes.
- [ ] Boss cooperativo com dificuldade escalada pelo tamanho do grupo.
- [ ] Recompensas físicas com validação e controle pelo organizador.
- [ ] Testes presenciais, otimização e publicação.

## Histórico técnico preservado
As etapas anteriores construíram uma base funcional que será auditada e reaproveitada quando fizer sentido:
- [x] Etapas 1–5: base, backend/multiplayer, combate/progressão, conteúdo e polimento — concluídas/aprovadas anteriormente.
- [x] Etapa 6.1: Ruínas de Elyndor.
- [x] Etapa 6.2: Sentinela de Pedra e Fagulha Rúnica.
- [x] Etapa 6.3: Guardião de Elyndor.
- [x] Etapa 6.4: NPCs e missões regionais.
- [x] Etapa 6.5: recompensas e equipamentos.
- [ ] Etapa 6.6: multiplayer e balanceamento — **pausada**. Não será finalizada no escopo antigo antes da reformulação; suas correções úteis serão avaliadas e incorporadas ao novo modo de grupos/Boss.

## Princípios da nova versão
- Manter Phaser 3.80.1 e JavaScript clássico inicialmente, evitando uma migração de motor sem necessidade.
- Reaproveitar Supabase, autenticação, persistência e Realtime após auditoria.
- Não remover conteúdo aprovado sem avaliar dependências e compatibilidade.
- Sem chat nesta primeira versão.
- Não exigir nome completo, e-mail visível ou dados pessoais dos alunos na experiência de jogo; usar apelido. O modelo de acesso será simplificado após análise do fluxo atual de autenticação.
- O mapa de exploração é aberto; a batalha e seus participantes ficam isolados por grupo.
- Dificuldade do Boss ajustada no servidor conforme o número de jogadores efetivamente presentes na instância.
- Recompensas físicas são entregues pela organização. O jogo emite um código/registro de vitória de uso único; não promete entrega automática nem permite reivindicações duplicadas.
- Cada etapa deve preservar segurança, funcionar em celulares e computadores e ser testada antes de ser considerada concluída.

Consulte [o plano da nova versão escolar](PLANO-APRESENTACAO-ESCOLAR.md) para escopo e critérios de aceitação.
