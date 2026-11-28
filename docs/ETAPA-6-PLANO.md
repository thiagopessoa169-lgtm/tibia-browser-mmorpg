# Etapa 6 — Expansão do mundo e novos desafios (histórico)

## Status
**Etapas 6.1 a 6.5 foram implementadas e aprovadas no escopo original. A Etapa 6.6 foi pausada em 2026-11-28 por decisão de produto do usuário.**

O objetivo original era transformar Aetheria Online em um MMORPG com regiões, missões, monstros, equipamentos e progressão. Esse objetivo foi substituído por uma experiência multiplayer curta para uma apresentação escolar do curso de Desenvolvimento de Sistemas a alunos do 9º ano.

## Conteúdo implementado que deve ser preservado como histórico
- 6.1 — Ruínas de Elyndor.
- 6.2 — Sentinela de Pedra e Fagulha Rúnica.
- 6.3 — Guardião de Elyndor, chefe regional com estado compartilhado.
- 6.4 — NPCs Selene e Kael e missões regionais.
- 6.5 — Cristal Rúnico, Núcleo do Guardião, Manto Rúnico, Botas do Guardião e Selo de Elyndor.

## Etapa 6.6 — Multiplayer e balanceamento
**Status: pausada; não concluir nem marcar como aprovada no escopo antigo.**
- A proteção contra consultas simultâneas ao estado do Guardião foi commitada no GitHub (ff5ffd5), mas aguardava deploy/teste online devido ao limite diário da Vercel.
- A auditoria identificou que o estado do Guardião é compartilhado no servidor, enquanto HP/IA dos monstros comuns ainda são locais por cliente.
- Correções úteis de sincronização, reconexão e validação poderão ser reaproveitadas na nova arquitetura de grupos e Boss.
- Não ajustar valores de combate antigos sem necessidade; o novo Boss terá balanceamento próprio orientado por número de participantes.

## Próxima direção
A nova prioridade é a experiência de apresentação escolar descrita em [PLANO-APRESENTACAO-ESCOLAR.md](PLANO-APRESENTACAO-ESCOLAR.md). Nenhuma implementação antiga deve ser removida antes de mapear dependências e decidir o que será reaproveitado.
