# Personagens do Arena Wars

Cada personagem fica em uma pasta própria. Exemplo:

```
assets/characters/
  manifest.json
  guerreiro/
    character.json
    sprite.png
    portrait.png
```

O `sprite.png` usa spritesheet horizontal: cada quadro tem `frameWidth` x `frameHeight`. As linhas são definidas em `animations` (idle, run, jump, attack, hurt). O primeiro quadro de cada linha é usado como fallback.

Exemplo de `character.json`:

```json
{
  "id": "guerreiro",
  "name": "Guerreiro",
  "classId": "fighter",
  "description": "Combatente da arena",
  "sprite": "sprite.png",
  "portrait": "portrait.png",
  "frameWidth": 96,
  "frameHeight": 96,
  "animations": {
    "idle": { "row": 0, "frames": 4, "fps": 5 },
    "run": { "row": 1, "frames": 6, "fps": 10 },
    "jump": { "row": 2, "frames": 1, "fps": 1 },
    "attack": { "row": 3, "frames": 4, "fps": 12 },
    "hurt": { "row": 4, "frames": 2, "fps": 8 }
  },
  "scale": 1,
  "stats": { "hp": 270, "atk": 100, "def": 85, "moveSpeed": 100 }
}
```

O `classId` vincula o visual a uma classe existente: `assassin`, `fighter`, `tank` ou `mage`. O sistema mantém os atributos e habilidades da classe escolhida; o personagem personalizado substitui o visual.

## Editor dentro do jogo

A aba Admin Assets ganhou um editor de personagens. Ele permite importar uma pasta, testar o sprite, salvar localmente e exportar o pacote de personagem. Para que o personagem apareça também para os outros jogadores, coloque os arquivos exportados nesta pasta do projeto e publique no GitHub. O armazenamento local do navegador não é compartilhado entre dispositivos.
