# Aetheria Online — experiência multiplayer para apresentação escolar

Aetheria Online está sendo reformulado para uma apresentação do curso de Desenvolvimento de Sistemas a alunos do 9º ano. O objetivo é oferecer uma experiência curta, colorida e acessível: personalizar um personagem, explorar um mapa, formar um grupo privado e derrotar um Boss cooperativo para conquistar uma recompensa física entregue pela organização.

A direção visual aprovada é fantasia estilizada e colorida, com personagens carismáticos, cenários vivos e criaturas marcantes. As referências visuais são inspiração artística, não assets para copiar.

## Escopo da nova versão
- Criador de personagens com opções visuais e salvamento da aparência.
- Exploração livre antes de entrar em um grupo.
- Grupos privados, convite por código e indicação da quantidade de participantes.
- Batalha isolada por grupo contra um Boss com dificuldade dinâmica.
- Controles adaptados a celular e computador e botão de tela cheia.
- Sem chat nesta primeira versão.
- Recompensa física retirada com a organização, mediante confirmação única de vitória.

## Estado do projeto
As etapas antigas 1–5 e as subetapas 6.1–6.5 foram concluídas/aprovadas no objetivo anterior. A Etapa 6.6 foi pausada para priorizar a reformulação. Sistemas antigos serão auditados e reaproveitados quando fizer sentido; não serão apagados indiscriminadamente.

Consulte [o plano da apresentação escolar](docs/PLANO-APRESENTACAO-ESCOLAR.md) e [o roadmap](docs/ROADMAP.md).

## Tecnologia atual
- Phaser 3.80.1, JavaScript clássico e hospedagem estática.
- Supabase Auth, PostgreSQL, RLS, Edge Functions e Realtime.
- Sem etapa de build local.
- Nunca expor chaves secret/service_role no navegador.

## Execução local
Abra index.html no navegador. Se necessário, execute python -m http.server 8000 na pasta do projeto e acesse http://localhost:8000.
