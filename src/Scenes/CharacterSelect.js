class CharacterSelect extends Phaser.Scene {
    constructor() {
        super("characterSelect");
    }

    preload() {
        this.load.setPath("./assets/");
        this.load.atlasXML("myAtlas", "spritesheet-characters-double.png", "spritesheet-characters-double.xml");
    }

    create() {
        this.cameras.main.setBackgroundColor('#9b48b1');

        this.colorOptions = [
            { key: 'beige', label: 'Peach' },
            { key: 'purple', label: 'Blueberry' },
            { key: 'pink', label: 'Strawberry' },
            { key: 'green', label: 'Mint' }
        ];

        this.selectedIndex = Math.max(0, this.colorOptions.findIndex(c => c.key === my.playerColor));

        this.add.text(
            game.config.width / 2,
            120,
            'CHOOSE YOUR CHARACTER',
            {
                fontSize: '40px',
                color: '#ffffff',
                fontStyle: 'bold'
            }
        ).setOrigin(0.5);

        this.add.text(
            game.config.width / 2,
            170,
            'Use Left / Right arrows to choose, then press SPACE',
            {
                fontSize: '18px',
                color: '#dddddd'
            }
        ).setOrigin(0.5);

        const spacing = game.config.width / (this.colorOptions.length + 1);
        const centerY = game.config.height / 2;

        this.optionSprites = [];
        this.optionLabels = [];

        this.colorOptions.forEach((option, i) => {
            const x = spacing * (i + 1);

            const sprite = this.add.sprite(x, centerY - 40, 'myAtlas', `character_${option.key}_idle`);
            sprite.setScale(0.3);
            this.optionSprites.push(sprite);

            const label = this.add.text(x, centerY + 90, option.label, {
                fontSize: '20px',
                color: '#ffffff',
                align: 'center'
            }).setOrigin(0.5);
            this.optionLabels.push(label);
        });

        this.selectionBox = this.add.graphics();
        this.drawSelectionBox(spacing, centerY);

        this.startText = this.add.text(
            game.config.width / 2,
            game.config.height - 80,
            'PRESS SPACE TO CONTINUE',
            {
                fontSize: '28px',
                color: '#ffffff',
                backgroundColor: '#000000',
                padding: {
                    x: 20,
                    y: 10
                }
            }
        ).setOrigin(0.5);

        this.tweens.add({
            targets: this.startText,
            alpha: 0.3,
            duration: 800,
            yoyo: true,
            repeat: -1
        });

        this.input.keyboard.on('keydown-LEFT', () => {
            this.selectedIndex = (this.selectedIndex - 1 + this.colorOptions.length) % this.colorOptions.length;
            this.drawSelectionBox(spacing, centerY);
        });

        this.input.keyboard.on('keydown-RIGHT', () => {
            this.selectedIndex = (this.selectedIndex + 1) % this.colorOptions.length;
            this.drawSelectionBox(spacing, centerY);
        });

        this.input.keyboard.once('keydown-SPACE', () => {
            my.playerColor = this.colorOptions[this.selectedIndex].key;
            this.scene.start('loadScene');
        });
    }

    drawSelectionBox(spacing, centerY) {
        this.selectionBox.clear();
        this.selectionBox.lineStyle(4, 0xffff00, 1);

        const x = spacing * (this.selectedIndex + 1);
        const boxWidth = spacing * 0.7;
        const boxHeight = 220;

        this.selectionBox.strokeRect(
            x - boxWidth / 2,
            centerY - boxHeight / 2 - 30,
            boxWidth,
            boxHeight
        );
    }
}
