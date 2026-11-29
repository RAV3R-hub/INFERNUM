# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Os membros do clã **INFERNUM**, do jogo Diablo Immortal, e a liderança do clã (o líder e os oficiais). O uso se divide meio a meio entre os dois grupos, e o site precisa funcionar igualmente bem no celular e no PC.

- **Membros comuns.** Entram com o Discord, quase sempre pelo celular e pelo link postado no Discord. Respondem Vou ou Não vou em cada evento, confirmam a classe e os atributos, veem o próprio time e cuidam do próprio perfil. Muitos não são técnicos.
- **Pilotos.** Algumas pessoas jogam por várias contas do jogo, inclusive contas sem login próprio. Elas respondem por todas essas contas: pelo seletor "Respondendo como" ou pelo painel "Minhas contas".
- **Liderança (líder e oficiais).** Trabalham mais no PC. Criam e repetem eventos, aprovam membros e montam os times. Também registram a presença real, acompanham a frequência e as estatísticas e cuidam de recrutamentos e rivais. As permissões são configuráveis por cargo.

## Product Purpose

O site organiza os eventos semanais do clã (Guerra das Sombras, Vigília, Rito do Exílio, Torre Amaldiçoada e outros). Ele cobre o ciclo inteiro: a confirmação de presença, a montagem dos times e o registro de quem realmente compareceu.

O sucesso é a liderança saber, antes de cada evento, quem vai e com qual força. Depois do evento, ela mede quem compareceu. Isso sem caçar respostas no Discord nem montar times à mão.

## Positioning

O site faz o que um bot ou uma enquete do Discord não fazem:

- **Montagem de times** com a classe e os atributos de quem confirmou, nos formatos Guerra e Outros (Rito). O resultado sai em textos prontos para colar no Discord.
- **Frequência e histórico:** presença real e quem confirmou e faltou. Também guarda o histórico de entradas e saídas do clã e as estatísticas.
- **Contas pilotadas:** uma pessoa responde por várias contas do jogo, inclusive contas sem login.
- **Rivais e recrutamento:** o dossiê dos clãs rivais, as faixas de Ressonância comparadas ao Top 10 do clã e o acompanhamento dos recrutamentos.

## Operating Context

- **Ciclo semanal de eventos:**
  - os eventos são criados ou repetidos;
  - os membros respondem até o prazo;
  - os oficiais montam e travam os times;
  - o evento acontece;
  - um oficial registra a presença real.
- **Discord.** É o canal principal do clã. O login é feito pelo Discord, as listas e os times são copiados para lá e as notificações vão para lá.
- **Vocabulário do jogo, usado na interface:**
  - classes: DH, Cruzado, Mago, BK, Monge, Druida, Bárbaro, Necromante, Bruxo, Tempest;
  - atributos: Armadura, Perfurar Armadura, Potência, Resistência, Ressonância;
  - nomes de times: Exaltação, Eminência, Renome, Orgulho.
- **Regras de evento:**
  - **Torre Amaldiçoada:** não cabe o clã inteiro, por isso fica fora da conta de frequência geral. No formato Outros, aceita até 10 membros por time.
  - **Demais eventos:** 8 membros por time.
- **Modo demonstração** (`?demo`, ou o site sem configuração). Roda com dados fictícios e serve para testar mudanças antes de publicar.

## Capabilities and Constraints

- **Tudo gratuito.** O site é estático no GitHub Pages (domínio infernumcla.com.br) e os dados ficam no Supabase, no plano free. Não pode haver servidor pago nem etapa de build.
- **Código.** É JavaScript puro: `index.html`, `app.js`, `styles.css` e `config.js`. Cada publicação aumenta a versão do `?v=` no `index.html`.
- **Segurança no banco.** As regras de permissão ficam no banco: RLS, gatilhos e funções RPC em `supabase/*.sql`. As mudanças de SQL só podem acrescentar coisas, nunca remover.
- **Só português do Brasil.** A interface é toda em português, com os termos do Diablo Immortal.
- **Membros leigos.** Tudo precisa ser óbvio na primeira vez, sem tutorial.
- **Base compartilhada com a For Honor.** O mesmo código também serve o site de outro clã, a For Honor. Nenhuma mudança pode quebrar o login por Google de lá.
- **Privacidade entre membros.** Membros comuns não veem as respostas dos outros. As listas e os contadores ficam só com a liderança.

## Brand Commitments

- **Nome e lema.** O nome é **INFERNUM** e o lema é "Forjados no fogo. Unidos na batalha.". Os dois ficam no `config.js` e aparecem no topo e no login.

## Evidence on Hand

- **Dados reais.** Membros, eventos, presenças, histórico de entradas e saídas, Ressonância e rivais estão no Supabase do clã.
- **Vídeo de sorteio.** Fica em `videos/sorteio-passes-2026-11-26/` (local, fora do git).
- **O que não existe e não pode ser inventado:** depoimentos, números de membros ou vitórias, e qualquer outra afirmação sobre o clã.

## Product Principles

1. **Responder tem que ser instantâneo.** Para o membro, o caminho até "Vou" ou "Não vou" é o mais curto possível em qualquer tela, e também para quem pilota várias contas.
2. **A liderança decide com dados, não com memória.** Times, frequência, rivais e recrutamento partem do que foi registrado, e cada número precisa ser rastreável.
3. **Tudo sai pronto para o Discord.** O que a liderança precisa comunicar vira um texto copiável com um clique.
4. **Óbvio para leigos.** Os textos são claros, as regras ficam visíveis (prazos, times travados, limites por time) e os erros dizem o que fazer.
5. **Funcionar de graça e sem quebrar a For Honor.** Toda mudança cabe no GitHub Pages com o Supabase free e preserva o outro clã.
