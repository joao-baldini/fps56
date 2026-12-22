# RIXA

FPS tático 1v1 de navegador, no espírito do CS:GO.

**Jogar:** https://joao-baldini.github.io/fps56/

- **1v1 online:** um jogador cria a sala, o outro digita o código em "Entrar em uma sala".
- **Contra bot:** quatro dificuldades.
- **Modos:** Duelo, Bomba, Mata-mata e Corrida Armada. Colete, capacete e loja são grátis; dá para ligar a economia no menu.
- **Mapas:** Poeira, Porto, Jardim e Ringue.
- **Armas:** o arsenal do CS:GO, com recuo fixo por arma, rajada, silenciador, luneta e granadas.
- **Facas:** padrão, baioneta, butterfly, karambit, esqueleto, nômade, combate e adagas, em Ajustes, Faca. Só a aparência muda. F inspeciona.
- **Movimento:** strafe, contra-strafe, air strafe, fadiga de pulo e de agachamento, escadas.
- **Leve:** armas, mapas, texturas e sons são gerados por código; o único arquivo de modelos é o das facas, com 0,6 MB.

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
| Criar um mapa | `src/shared/maps/index.ts` |
| Criar um modo | `src/shared/modes.ts` e `src/shared/match.ts` |
| Mudar o movimento | `src/shared/move.ts` e `src/shared/cs-movement/` |
| Mudar as granadas | `src/shared/nades.ts` |
| Mudar a rede | `src/client/session.ts` e `src/client/net.ts` |
| Mudar o bot | `src/shared/bot.ts` |
| Mudar a animação de uma faca | `src/client/render/knives.ts` |
| Mudar um modelo 3D | `src/client/render/weapons.ts` e `character.ts` |

`src/shared` não depende de tela nem de rede. `RECOIL_X` e `RECOIL_Y`, em `weapons.ts`, escalam o recuo de todas as armas.

## Como o online funciona

Os dois navegadores se ligam direto, por WebRTC. Quem cria a sala roda a partida; o convidado prevê o próprio movimento e os tiros dele são conferidos no instante que ele via. O servidor público do [PeerJS](https://peerjs.com) só apresenta um ao outro pelo código.

- Os jogadores ficam sabendo o IP um do outro, como em qualquer ligação direta. Jogue com quem você conhece.
- Redes com firewall rígido podem impedir a conexão.
- O anfitrião joga sem atraso, e não há proteção contra trapaça da parte dele.
- `?peer=host:porta` usa um servidor PeerJS próprio.

## Créditos

- Movimento: [8liam/cs-movement](https://github.com/8liam/cs-movement), Apache-2.0, em `src/shared/cs-movement`.
- Padrões de recuo: [RoyZ-iwnl/spray.training](https://github.com/RoyZ-iwnl/spray.training), MIT, em `src/shared/spray`.
- Facas: [Low Poly Knife Collection](https://sketchfab.com/3d-models/low-poly-knife-collection-000c0c7c9ee740a28469e3c393ae133d), de [BUttERflY_Bee](https://sketchfab.com/BUttERflY_Bee), [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: peças separadas, escala e texturas reduzidas. A faca padrão e as animações são do projeto.
- Conexão: [PeerJS](https://github.com/peers/peerjs), MIT. Desenho: [three.js](https://threejs.org), MIT.

Projeto de fã, sem ligação com a Valve. Nenhum arquivo do CS:GO é usado.
