class Load extends Phaser.Scene {
    constructor() {
        super("loadScene");
    }

    preload() {
        this.load.setPath("./assets/");

        // Load tilemap information
        this.load.spritesheet("tilemap_tiles", "tilemap_packed.png", {
            frameWidth: 18,
            frameHeight: 18
        });
        // Level tilemaps (in JSON)
        this.load.tilemapTiledJSON("gametile_lvl1", "gametile_lvl1.tmj");
        this.load.tilemapTiledJSON("gametile_lvl2", "gametile_lvl2.tmj");
        this.load.tilemapTiledJSON("gametile_lvl3", "gametile_lvl3.tmj");
        this.load.tilemapTiledJSON("gametile_lvl4", "gametile_lvl4.tmj");
        this.load.tilemapTiledJSON("gametile_lvl5", "gametile_lvl5.tmj");
        this.load.multiatlas("kenny-particles", "kenny-particles.json");

        // Boss enemy
        this.load.image("saw", "saw_a.png");
    }

    create() {
        const color = my.playerColor || 'beige';

        this.anims.create({
        key: 'walk',
        frames: this.anims.generateFrameNames('myAtlas', {
            frames: [`character_${color}_walk_a`, `character_${color}_walk_b`]
        }),
        frameRate: 10,
        repeat: -1
        });

        this.anims.create({
            key: 'idle',
            frames: this.anims.generateFrameNames('myAtlas', {
                frames: [`character_${color}_idle`]
            }),
            repeat: -1
        });

        this.anims.create({
            key: 'duck',
            frames: this.anims.generateFrameNames('myAtlas', {
                frames: [`character_${color}_duck`]
            }),
            repeat: -1
        });

        this.anims.create({
            key: 'jump',
            frames: this.anims.generateFrameNames('myAtlas',{
                frames: [`character_${color}_jump`]
            }),
        });

         // ...and pass to the next Scene, starting at level 1
         this.scene.start("platformerScene", { level: 1 });
    }

    // Never get here since a new scene is started in create()
    update() {
    }
}