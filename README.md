# RIXA

FPS tático 1v1 de navegador, no espírito de CS e Valorant.

**Jogar:** https://joao-baldini.github.io/fps56/

- **Modos:** Duelo, Bomba, Mata-mata e Corrida Armada, contra bot em quatro dificuldades.
- **Mapas:** Poeira, Porto, Jardim e Ringue.
- **Tiro:** padrão de recuo fixo por arma, imprecisão por movimento, contra-strafe, penetração, colete e queda de dano.
- **Leve:** modelos, texturas e sons são gerados por código, sem baixar assets.

## Rodar

Precisa de Node 22.18 ou mais novo.

```bash
npm install
npm run dev
```

`npm test` roda a simulação sem tela, com partidas inteiras entre bots. `npm run build` gera `dist/`.

## Onde mexer

| Quero | Arquivo |
| --- | --- |
| Ajustar uma arma | `src/shared/weapons.ts` |
| Criar um mapa | `src/shared/maps/index.ts` |
| Criar um modo | `src/shared/modes.ts` e `src/shared/match.ts` |
| Mudar o bot | `src/shared/bot.ts` |
| Mudar um modelo 3D | `src/client/render/weapons.ts` e `character.ts` |

`src/shared` não depende de tela nem de rede: a mesma `Match` pode rodar em um servidor quando o 1v1 online chegar.
