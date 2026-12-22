# RIXA

FPS tático de navegador, no espírito do CS:GO.

**Jogar:** https://joao-baldini.github.io/fps56/

- **Duelo do 1v1 ao 8v8:** escolha quantos jogam em cada equipe e quantas rodadas vencem. Dá para jogar 2 amigos contra 5 bots.
- **Bomba 5v5:** plantar e desarmar em dois pontos, com a economia do CS2, troca de lado e bots que jogam em equipe.
- **Online:** um jogador cria a sala, os outros digitam o código em "Entrar em uma sala".
- **Teclas:** em Ajustes, cada ação aceita duas teclas, botões do mouse ou a roda. As teclas citadas aqui são as padrão.
- **Minimapa:** em Ajustes, dá para girar ou fixar, centralizar o boneco, mudar zoom, tamanho, ícones, opacidade e formato.
- **Placar (Tab):** mostra o mapa completo e não interrompe o movimento; o botão direito solta o cursor para adicionar ou remover bots, trocar de equipe e reiniciar a partida.
- **Mata-mata para 12:** 6 contra 6. Crie a sala e passe o código; quem entra ocupa o lugar de um bot, mesmo com a partida andando.
- **Bots:** quatro dificuldades. Andam por malha de navegação, dividem posições, usam granadas, avisam pelo rádio, retomam o ponto e economizam.
- **Treino:** alvos parados ou em movimento e painéis na parede para ajustar mira, arma na tela e regras. Tem desafio de 60 segundos.
- **Practice:** qualquer mapa só para você, com noclip (N), dinheiro, munição e granadas infinitos. Bots entram pelo Tab.
- **Loja por lado:** TR e CT compram armas diferentes, como no CS. Fora da Bomba, com tudo grátis, dá para escolher dos dois lados.
- **Modos:** Duelo, Bomba, Mata-mata, Corrida Armada, Practice e Treino. No Duelo, colete, capacete e loja são grátis; a economia liga e desliga no menu.
- **Mapas 1v1:** Poeira, Porto, Jardim e Ringue. **De TDM:** Hangar, além dos mapas de Bomba e Mata-mata. **Mapas de Bomba e Mata-mata:** Duna, Toscana e Reator, com a estrutura de rotas de Dust2, Inferno e Cache, além de Medina, Usina e Orla. **Só de Bomba:** Prison (prisão abandonada na neve; a porta dupla do A abre com E e dá na lavanderia), Santorini (as rotas da Mirage numa vila branca das Cíclades, com mar em volta), Azulejo, Cais e Ladeira.
- **Armas:** o arsenal do CS:GO, com recuo fixo por arma, rajada, silenciador, luneta e granadas.
- **Facas:** padrão, baioneta, butterfly, karambit, esqueleto, nômade, M9 baioneta e adagas, em Ajustes, Faca. Só a aparência muda. F inspeciona.
- **Morto na rodada:** você assiste em primeira pessoa, pelos olhos do companheiro, com a arma, a vida e a munição dele. Clique passa para o próximo, espaço alterna com a câmera de fora.
- **Movimento:** strafe, contra-strafe, air strafe, fadiga de pulo e de agachamento, escadas.
- **Leve:** mapas, texturas, sons e quase todas as armas são gerados por código. AK-47, M4A4, M4A1-S e facas vêm em dois arquivos, com 1,4 MB no total.

## Bomba com um amigo

Escolha **Bomba → Azulejo → Criar sala 5v5** e passe o código ao seu amigo. Enquanto houver vaga, os convidados entram na equipe de quem abriu a sala. Com dois humanos, três bots completam o grupo e cinco jogam do outro lado. O placar permite trocar de equipe.

No Azulejo, o meio dá acesso à varanda do A e à passagem curta do B. O ataque alterna split 3+2, entrada longa, pressão no meio, contato e finta. A defesa mantém posições nos dois pontos e reage aos contatos. Segure **Tab** durante o movimento para consultar o placar.

- **Y** abre o chat geral. **Enter** envia e **Esc** cancela.
- **5** equipa a C4. Com ela em mãos, **G** solta e o botão esquerdo mantido planta dentro da marcação. Passe sobre a C4 para recuperá-la pelo ataque.
- **E** mantido planta ou desarma. O início do desarme produz um clique, mesmo quando o CT solta a tecla logo depois.
- **3** alterna entre faca e Zeus quando disponível.

A praça dá acesso aos dois pontos. A grua identifica o A e a oficina coberta identifica o B. Os atacantes podem se reunir na entrada longa, fechar as rotações com fumaça e usar fogo e flash antes de entrar. A defesa pode responder pela curta e pelo retorno.

## Rodar

Precisa de Node 22.18 ou mais novo.

```bash
npm install
npm run dev
```

`npm test` roda a simulação sem tela, com partidas inteiras entre bots e uma sala com atraso e perda de pacotes. `npm run build` gera `dist/`.

## Onde mexer

| Quero | Arquivo |
| --- | --- |
| Ajustar uma arma | `src/shared/weapons.ts` |
| Criar um mapa 1v1 | `src/shared/maps/index.ts` |
| Mudar a Santorini | `src/shared/maps/mirage.ts` (rotas, luz e as vistas para o mar em `VISTA`), `src/client/render/mirageMesh.ts` (cores e materiais) e `cicladico.ts` (igrejas, moinho, flores, ilhas) |
| Mapas vindos de `.glb` | `tools/glb-mapa.mjs` converte o arquivo para `src/client/render/mapas/<id>.bin` (malha, texturas e luz gravada), `src/shared/maps/pacote.ts` liga a malha à física, `src/shared/maps/<id>.ts` traz divisa, teto, nascimentos, pontos e jogadas dos bots; depois rode (com `--telhados` para tampar telhados e topos de muro) `tools/mapa-piso.mjs <id>`, que percorre o mapa, avisa de vazamentos e grava o radar |
| Objetos da Santorini | `src/shared/maps/vila.ts` (barco, capela, barris, ânforas, caixotes: sólidos no lugar da van, da guarita e dos paletes do arquivo), `src/client/render/vilaDeco.ts` (acabamento e mercadorias). Ao mudar um volume, rode `tools/mirage-vila.mjs` e `tools/mirage-clips.mjs` |
| Colisão da Santorini | `src/shared/maps/shell.ts` liga a malha desenhada (`mirage.bin`) à física; `src/shared/trimesh.ts` faz o raio e a varredura; `tools/mirage-clips.mjs` refaz os bloqueios de telhado e o radar (`mirageData.ts`) |
| Mudar Duna, Toscana ou Reator | `src/shared/maps/duna.ts`, `toscana.ts` e `reator.ts`, montados com `town.ts`; `play` guarda as posições dos bots |
| Criar um mapa grande | `src/shared/maps/big.ts`, desenhado em texto |
| Mudar o treino | `src/shared/train.ts` e `src/client/trainer.ts` |
| Mudar o mapa Ladeira | `src/shared/maps/ladeira.ts` |
| Criar um modo | `src/shared/modes.ts` e `src/shared/match.ts` |
| Mudar o movimento | `src/shared/move.ts` e `src/shared/cs-movement/` |
| Mudar as granadas | `src/shared/nades.ts` |
| Mudar a rede | `src/client/session.ts` e `src/client/net.ts` |
| Mudar as decisões do bot | `src/shared/bot.ts` (árvore de comportamento) |
| Mudar as jogadas da equipe | `src/shared/squad.ts` |
| Mudar a dificuldade dos bots | `src/shared/skills.ts` |
| Mudar o caminho dos bots | `src/shared/nav.ts` |
| Mudar a animação de uma faca | `src/client/render/knives.ts` |
| Mudar um modelo 3D | `src/client/render/weapons.ts`, `armas.ts` (AK-47, M4 e M9) e `character.ts` |
| Mudar preços e lados | `src/shared/weapons.ts` |
| Mudar a economia | `ECO`, em `src/shared/match.ts` |

`src/shared` não depende de tela nem de rede. `RECOIL_X` e `RECOIL_Y`, em `weapons.ts`, escalam o recuo de todas as armas; `RIFLE_X` escala só o recuo lateral dos fuzis.

## Como o online funciona

Cada convidado se liga direto ao navegador de quem criou a sala, por WebRTC. O anfitrião roda a partida; o convidado prevê o próprio movimento e os tiros dele são conferidos no instante que ele via. O servidor público do [PeerJS](https://peerjs.com) só apresenta os dois lados pelo código.

- Os jogadores ficam sabendo o IP um do outro, como em qualquer ligação direta. Jogue com quem você conhece.
- Redes com firewall rígido podem impedir a conexão.
- No mata-mata, a internet de envio do anfitrião atende todos os convidados. Se ele sair, a partida acaba.
- O anfitrião joga sem atraso, e não há proteção contra trapaça da parte dele.
- `?peer=host:porta` usa um servidor PeerJS próprio.

## Créditos

- Movimento: [8liam/cs-movement](https://github.com/8liam/cs-movement), Apache-2.0, em `src/shared/cs-movement`.
- Padrões de recuo: [RoyZ-iwnl/spray.training](https://github.com/RoyZ-iwnl/spray.training), MIT, em `src/shared/spray`.
- Mapa Prison: [Prison](https://sketchfab.com/3d-models/prison-94142be210854ac1b0f07e0e50945e99), de [frostychaos144](https://sketchfab.com/frostychaos144), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: escala, luz gravada, texturas em WebP, sem adesivos, com divisa, bombsites e nascimentos próprios.
- Mapa Hangar: [warface map hangar](https://sketchfab.com/3d-models/warface-map-hangar-2f352b6549664f21abfbc16685ee5885), de [davidstiva](https://sketchfab.com/davidstiva), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: escala, texturas e cores do projeto, luz gravada, nascimentos próprios.
- Facas: [Low Poly Knife Collection](https://sketchfab.com/3d-models/low-poly-knife-collection-000c0c7c9ee740a28469e3c393ae133d), de [BUttERflY_Bee](https://sketchfab.com/BUttERflY_Bee), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: peças separadas, escala e texturas reduzidas. A faca padrão e as animações são do projeto.
- AK-47: [AK47 Low Poly](https://sketchfab.com/3d-models/ak47-low-poly-6494d175cdce4eb28d14ffe904cb2a5f), de [pachu11](https://sketchfab.com/pachu11), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: mais fina, cores e sombras próprias.
- M4A1-S: [Colt M4A1 (Low-Poly)](https://sketchfab.com/3d-models/colt-m4a1-low-poly-82302ecfa6c148329ffe1f488ae23f1f), de [GoldbergR](https://sketchfab.com/GoldbergR), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: sem as argolas da bandoleira, cano mais curto, silenciador do projeto, cores próprias e versão leve para longe.
- M4A4: [M4A4 Low Poly](https://sketchfab.com/3d-models/m4a4-low-poly-f24361f036ca4bfa99f66b3016f8187f), de [Ivan Goryachev](https://sketchfab.com/mentalghost), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: mais fina, cores próprias e detalhes acrescentados.
- M9 baioneta: [M9 Bayonet (Low-Poly)](https://sketchfab.com/3d-models/m9-bayonet-low-poly-1db65dbd274144ed9740b7f78d3dc8b7), de [GoldbergR](https://sketchfab.com/GoldbergR), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: escala e cores.
- Bots: [mistreevous](https://github.com/nikkorn/mistreevous), árvore de comportamento, MIT, e [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js), malha de navegação, MIT.
- Conexão: [PeerJS](https://github.com/peers/peerjs), MIT. Desenho: [three.js](https://threejs.org), MIT.

Projeto de fã, sem ligação com a Valve. Nenhum arquivo do CS:GO é usado.
