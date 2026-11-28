# Aetheria Online — Plano da apresentação escolar

## 1. Objetivo do produto
Criar uma experiência multiplayer curta para uma apresentação do curso de Desenvolvimento de Sistemas a alunos do 9º ano. Em poucos minutos, cada aluno deve conseguir entrar, personalizar um personagem, explorar o mapa, reunir colegas e participar de uma batalha cooperativa contra um Boss. A vitória dá direito a uma recompensa física (por exemplo, pirulito ou lápis), entregue pela organização do evento.

O projeto deixa de priorizar sistemas de MMORPG de longa duração, grind, níveis, economia complexa, muitas missões ou inventário extenso.

## 2. Direção visual aprovada
- Fantasia estilizada, colorida e acolhedora.
- Personagens carismáticos, modelos/sprites bem acabados, silhuetas reconhecíveis e roupas/acessórios variados.
- Cenários vivos, com vegetação, construções, iluminação, cores vibrantes e pontos de interesse.
- Criaturas originais e expressivas.
- Boss grande e memorável, com animações e ataques fáceis de compreender.
- Interface moderna, legível e simples.
- As referências de imagem aprovadas pelo usuário orientam a arte; não copiar personagens, marcas ou assets protegidos.

### Diretriz técnica de arte
O jogo atual usa Phaser 3.80.1, um motor 2D. A primeira opção é criar arte 2D/2.5D estilizada com sprites de alta qualidade, animações, camadas, sombras e efeitos para transmitir volume. Não migrar para um motor 3D nem adicionar dependências pesadas sem uma avaliação técnica que demonstre necessidade e compatibilidade com celulares.

## 3. Fluxo principal do aluno
1. Abrir o jogo no celular ou computador.
2. Informar apenas um apelido apropriado para o evento e criar/personalizar o personagem.
3. Entrar no mapa público de exploração e conhecer o ambiente sem pressão.
4. Abrir a área de grupos, visualizar nome/código, quantidade de participantes e estado de cada grupo.
5. Criar um grupo privado ou entrar em um grupo por código.
6. Quando estiver pronto, o grupo inicia sua própria batalha isolada contra o Boss.
7. Ao vencer, o servidor registra a vitória e emite uma confirmação única para retirada da recompensa com a organização.

## 4. Sistemas e requisitos

### 4.1 Criador de personagens
- Pré-visualização atualizada enquanto personaliza.
- Opções combináveis de aparência: tipo/base de corpo, cabelo e cores, rosto/olhos, roupas, calçados e acessórios.
- Apelido separado da aparência.
- Salvar e carregar a aparência.
- Permitir editar antes da batalha.
- Oferecer um conjunto inicial generoso de opções sem exigir desbloqueios, compras ou progressão.
- Validar no servidor os identificadores/opções permitidos; não aceitar caminhos de arquivo ou código enviados pelo cliente.

### 4.2 Exploração livre
- Mapa acessível antes de entrar em grupo.
- Movimento e interação simples; poucos pontos de interesse e orientações visuais claras.
- Não iniciar combate de Boss automaticamente durante a exploração.
- A exploração pública não permite que um grupo interfira na instância de batalha de outro.

### 4.3 Grupos privados
- Criar grupo com nome curto e código de convite não previsível.
- Entrar por código; listar grupos disponíveis somente se o organizador do evento decidir habilitar essa descoberta.
- Exibir quantidade de participantes e limite do grupo.
- Exibir estados: recrutando, pronto, em batalha e encerrado.
- Líder pode iniciar a batalha e, se necessário, encerrar/recriar o grupo.
- Apenas membros daquele grupo podem entrar na instância e afetar seu Boss.
- Validar entrada, saída, liderança e início da batalha no servidor.
- Tratar desconexão e reconexão sem duplicar participantes ou vitórias.

### 4.4 Boss cooperativo e dificuldade dinâmica
- Uma batalha principal, com leitura visual clara dos ataques e janelas para reagir.
- Dificuldade calculada pelo número de participantes ativos no momento de iniciar a batalha, usando limites definidos pelo servidor.
- Escalar vida, dano e/ou frequência de ataques de forma controlada; não simplesmente multiplicar todos os atributos linearmente.
- Fixar a escala no início da instância para evitar manipulação entrando/saindo durante a luta. Se o grupo perder participantes, tratar isso com regra clara de reconexão e substituição.
- Recompensar somente membros elegíveis registrados naquela instância.
- PvP desativado fora de qualquer modo explicitamente autorizado; não é necessário para esta apresentação.

### 4.5 Recompensa física e painel do organizador
- Vitória confirmada pelo servidor, não por variável do navegador.
- Criar um registro/código de resgate de uso único por jogador elegível ou por equipe, conforme a operação do evento definir.
- Painel protegido para a organização consultar vitórias e marcar recompensas como entregues.
- Impedir que atualizar a página, reconectar ou repetir chamadas gere uma segunda recompensa.
- O jogo não envia nem promete entregar itens físicos automaticamente.
- Planejar operação simples para o dia do evento, inclusive alternativa manual se a conexão cair.

### 4.6 Celular, computador e tela cheia
- Layout responsivo para telas pequenas e grandes.
- Celular: joystick virtual e botões de ação grandes, posicionados para uso confortável; adaptar à orientação retrato/paisagem.
- Computador: WASD/setas e ação por teclado/mouse.
- Botão visível para solicitar tela cheia usando a Fullscreen API quando disponível.
- Mostrar alternativa/instrução quando navegador ou sistema não permitir tela cheia.
- Respeitar áreas seguras, notch, barras do navegador e mudanças de tamanho/orientação.
- Otimizar texturas, efeitos, quantidade de entidades e chamadas de rede para celulares modestos.

### 4.7 Comunicação
- **Sem chat nesta primeira versão.**
- Não implementar chat de texto ou voz durante a reformulação inicial.
- Sinais visuais e indicadores de estado são suficientes para coordenar o grupo. Chat pode ser reconsiderado depois do evento.

## 5. Privacidade e segurança para o evento
- Usar apelidos; não exibir e-mail, nome completo ou dados de conta.
- Evitar coleta de dados pessoais que não sejam necessários para operar a sessão.
- Não incluir chat aberto na primeira versão.
- Grupos privados e códigos de convite devem ser validados no servidor.
- Recompensas, participantes elegíveis, escala do Boss e estado de vitória devem ser controlados no backend.
- Nunca colocar service_role ou segredos no código entregue ao navegador.
- Definir com a escola/organização um aviso simples de uso e retenção dos dados temporários do evento.

## 6. Arquitetura e reaproveitamento
- Manter Phaser 3.80.1, JavaScript clássico e publicação estática como primeira opção.
- Auditar Supabase Auth, tabelas, Edge Functions e Realtime antes de alterar o modelo de acesso.
- Reaproveitar presença e sincronização de posição quando adequadas; criar canais/escopos separados para grupos e instâncias.
- Reaproveitar a validação server-side existente do Guardião como referência, mas projetar o novo Boss para instâncias privadas e escala por participantes.
- Reaproveitar o sistema de personagem como base para salvar cosméticos; não pressupor que a estrutura atual já suporte todos os componentes.
- Remover ou ocultar da experiência principal missões, inventário, equipamentos, níveis e regiões antigas somente depois de mapear dependências e decidir o que pode ser arquivado.
- A Etapa 6.6 antiga permanece pausada; correções úteis serão incorporadas ao novo escopo.

## 7. Plano de execução priorizado
1. **Auditoria e corte de escopo:** mapear telas, tabelas, funções, dependências e o que permanece visível. Registrar arquitetura mínima do evento.
2. **Fundação visual e gameplay simples:** nova tela inicial, cenário principal, personagem estilizado, movimentação e uma ação simples de combate.
3. **Criador de personagens:** opções visuais, pré-visualização, persistência e validação.
4. **Controles multiplataforma:** joystick/toque, teclado, responsividade e tela cheia.
5. **Exploração e fluxo de grupos:** mapa público, lobby, códigos privados, contagem de membros, estados e isolamento.
6. **Boss cooperativo:** instâncias privadas, escala de dificuldade no servidor, reconexão e vitória.
7. **Recompensas e organizador:** registros únicos, painel protegido e fluxo de entrega.
8. **Teste de evento e publicação:** teste em celulares e computadores, grupos simultâneos, carga, rede instável, segurança e ensaio presencial.

Cada fase será implementada incrementalmente. Não considerar uma funcionalidade pronta até estar publicada (quando aplicável), testada e aprovada pelo usuário.

## 8. Critérios de sucesso
- Um aluno consegue entrar e começar a explorar sem tutorial longo.
- Criar ou personalizar o personagem é rápido e intuitivo.
- Celular e computador oferecem controles funcionais.
- A tela cheia funciona quando suportada e há fallback claro.
- Jogadores podem explorar antes de formar grupo.
- Um grupo não consegue acessar ou alterar a batalha de outro.
- A dificuldade corresponde ao tamanho do grupo e não pode ser manipulada pelo cliente.
- O Boss pode ser derrotado cooperativamente em uma sessão curta.
- A vitória gera somente uma confirmação resgatável, sem duplicação.
- A organização consegue conferir e registrar a entrega dos prêmios.
- Não há chat nesta primeira versão.
- O jogo mantém desempenho aceitável em aparelhos modestos e conexões comuns.

## 9. Decisões em aberto para implementação
Não bloqueiam a auditoria inicial; devem ser definidas antes da implementação correspondente:
- Limite máximo de jogadores por grupo.
- Duração-alvo da batalha e número de tentativas.
- Se os grupos aparecem numa lista pública ou apenas por código.
- Se a recompensa é individual por jogador ou uma por equipe.
- Quantidade e variedade final de cosméticos.
- Regras operacionais de cadastro/acesso para o evento.
