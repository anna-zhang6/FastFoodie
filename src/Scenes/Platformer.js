class Platformer extends Phaser.Scene {
    constructor() {
        super("platformerScene");
    }

    init(data) {
        // variables and settings
        this.ACCELERATION = 300;
        this.DRAG = 1500;    // DRAG < ACCELERATION = icy slide
        this.NORMAL_ACCELERATION = this.ACCELERATION;
        this.NORMAL_DRAG = this.DRAG;
        this.physics.world.gravity.y = 1050;
        this.JUMP_VELOCITY = -360;

        // slowdown effect timer (so repeated slowdowns don't stack)
        this.slowdownTimer = null;

        this.isGameOver = false;
        this.isWin = false;
        this.endScreenShown = false;
        this.controlsLocked = false;

        // level tracking
        this.TOTAL_LEVELS = 5;
        this.currentLevel = (data && data.level) || 1;

        // saw boss
        this.SAW_SPEED = 70;
        this.SAW_PATH_INTERVAL = 300;

        // npc dialogue
        this.npcTriggered = false;
        this.dialogueActive = false;
        this.dialogueLines = [];
        this.dialogueIndex = 0;
        this.dialogueOnComplete = null;
    }

    preload(){
        this.load.scenePlugin('AnimatedTiles', './lib/AnimatedTiles.js', 'animatedTiles', 'animatedTiles');

        this.load.audio('bgmusic', 'assets/bgmusic.mp3');
        this.load.audio('lostSfx', 'assets/lost.ogg');
        this.load.audio('jumpSfx', 'assets/jump.ogg');
        this.load.audio('winSfx', 'assets/winning.ogg');
        this.load.audio('foodSfx', 'assets/food.ogg');
        this.load.audio('powerupSfx', 'assets/powerup.ogg');
        this.load.audio('slowdownSfx', 'assets/slowdowns.ogg');

    }

    updateHungerBar() {
        if (!this.hungerBar) return;

        const x = 10;
        const y = 10;
        const width = 300;
        const height = 50;

        const value = Phaser.Math.Clamp(this.HUNGER, 0, this.HUNGER_MAX);
        const percent = value / this.HUNGER_MAX;

        this.hungerBar.clear();

        this.hungerBar.fillStyle(0x000000, 1);
        this.hungerBar.fillRect(x - 2, y - 2, width + 4, height + 4);

        this.hungerBar.fillStyle(0x440000, 1);
        this.hungerBar.fillRect(x, y, width, height);

        let color = 0x00ff00;
        if (percent < 0.6) color = 0xffff00;
        if (percent < 0.3) color = 0xff0000;

        this.hungerBar.fillStyle(color, 1);
        this.hungerBar.fillRect(x, y, width * percent, height);
    }

    create() {
        this.bgmusic = this.sound.add('bgmusic', {
            loop: true,
            volume: 0.4
        });
        if (!this.bgmusic.play()){
            this.bgmusic.play();
        }

        // SFX
        this.jumpSound = this.sound.add('jumpSfx', { volume: 0.5 });
        this.winSound = this.sound.add('winSfx', { volume: 0.7 });
        this.lostSound = this.sound.add('lostSfx', { volume: 0.7 });
        this.foodSound = this.sound.add('foodSfx', { volume: 0.6 });
        this.powerupSound = this.sound.add('powerupSfx', { volume: 0.6 });
        this.slowdownSound = this.sound.add('slowdownSfx', { volume: 0.6 });

        this.cameras.main.setZoom(2.5);
        // Create a new tilemap game object which uses 18x18 pixel tiles, and is
        // 45 tiles wide and 25 tiles tall.
        this.map = this.add.tilemap("gametile_lvl" + this.currentLevel);
        this.animatedTiles.init(this.map);

        // Add a tileset to the map
        // First parameter: name we gave the tileset in Tiled
        // Second parameter: key for the tilesheet (from this.load.image in Load.js)
        this.tileset = this.map.addTilesetImage("tilemap_packed", "tilemap_tiles");

        //backdrop
        this.backdropLayer = this.map.createLayer("background", this.tileset, 0, 0);
        //this.backdropLayer.setScale(2.5);

        // Create a layer
        this.groundLayer = this.map.createLayer("ground-n-platform", this.tileset, 0, 0);
        //this.groundLayer.setScale(2.5);
        this.physics.world.setBounds(0, 0, this.map.widthInPixels, this.map.heightInPixels);

        // Make it collidable
        // (some tilemaps use "collides", others use "collide" - support both)
        this.groundLayer.setCollisionByProperty({
            collides: true
        });
        this.groundLayer.setCollisionByProperty({
            collide: true
        });

        // build a walkable-tile grid for boss pathfinding (open air = walkable)
        this.navGrid = this.buildNavGrid();

        //moving platforms
        this.movingPlatforms = this.physics.add.group({
            immovable: true,
            allowGravity: false
        });

        const movingTiles = this.groundLayer.filterTiles(tile => {
            return tile.properties.moving === true;
        });

        movingTiles.forEach(tile => {

            // hide original tile
            this.groundLayer.removeTileAt(tile.x, tile.y);

            const platform = this.movingPlatforms.create(
                tile.getCenterX(),
                tile.getCenterY(),
                'tilemap_tiles',
                tile.index - 1
            );

            platform.body.setAllowGravity(false);
            platform.body.setImmovable(true);

            // move up/down forever
            this.tweens.add({
                targets: platform,
                y: platform.y - 48,
                duration: 2000,
                yoyo: true,
                repeat: -1,
                ease: 'Linear'
            });
        });

        ////////////////
        //collectibles//
        ////////////////
        // setting up powerups
        this.powerups = this.map.createFromObjects("powerups", {
            name: "powerup",
        });

        //this.powerups.forEach(p => p.setScale(2.5));
        this.powerupGroup = this.physics.add.staticGroup(this.powerups);

        this.anims.create({
            key: 'powerAnim', // Animation key
            frames: this.anims.generateFrameNumbers('tilemap_tiles', 
                {start: 107, end: 108}
            ),
            frameRate: 8,  // Higher is faster
            repeat: -1      // Loop the animation indefinitely
        });

        this.powerups.forEach(p => p.play('powerAnim'));

        // setting up slows
        this.slowdowns = this.map.createFromObjects("slowdowns", {
            name: "slowdowns",
        });
        this.slowdownGroup = this.physics.add.staticGroup(this.slowdowns);
        this.anims.create({
            key: 'slowAnim',
            frames: this.anims.generateFrameNumbers('tilemap_tiles',
                {start: 90, end: 92}
            ),
            frameRate: 8,
            repeat: -1
        });
        this.slowdowns.forEach(p => p.play('slowAnim'));

        // setting up food
        this.food = this.map.createFromObjects("food", {
            name: "food",
        });
        this.foodGroup = this.physics.add.staticGroup(this.food);
        this.anims.create({
            key: 'foodAnim',
            frames: this.anims.generateFrameNumbers('tilemap_tiles',
                {start: 13, end: 15}
            ),
            frameRate: 8,
            repeat: -1
        });
        this.food.forEach(p => p.play('foodAnim'));

        this.goalZone = this.map.createFromObjects("goal", {
            name: "goal"
        });

        this.physics.world.enable(this.goalZone, Phaser.Physics.Arcade.STATIC_BODY);

        this.goalGroup = this.add.group(this.goalZone);

        // optional: hide it visually
        this.goalZone.forEach(zone => zone.setVisible(false));

        ////////////////////////
        // set up npc (story dialogue)
        this.npcSprites = this.map.createFromObjects("npc", {
            name: "npc",
            key: "myAtlas",
            frame: "character_purple_idle"
        });

        this.physics.world.enable(this.npcSprites, Phaser.Physics.Arcade.STATIC_BODY);

        this.npcGroup = this.physics.add.staticGroup(this.npcSprites);

        // story dialogue per level
        this.dialogueData = {
            1: [
                "We were all once part of a beautiful graham cracker village, named Foodsville.",
                "One day, our town was squashed. Taken apart piece by piece and eaten by these big guys with choco-staches.",
                "They called themselves chains sent by big corporations.",
                "Please help us find our secret hideout and save us from Fast Food. Find the door!"
            ],
            5: [
                "You have found our secret hideout.",
                "Thank you for saving us and goodbye."
            ]
        };

        // "!" indicator above npc until the player talks to them
        this.npcIndicators = [];
        if (this.dialogueData[this.currentLevel]) {
            this.npcSprites.forEach(npc => {
                const indicator = this.add.text(npc.x, npc.y - npc.height / 2 - 10, "!", {
                    fontSize: "24px",
                    color: "#ffff00",
                    fontStyle: "bold"
                }).setOrigin(0.5);

                this.tweens.add({
                    targets: indicator,
                    y: indicator.y - 6,
                    duration: 500,
                    yoyo: true,
                    repeat: -1,
                    ease: "Sine.easeInOut"
                });

                this.npcIndicators.push(indicator);
            });
        }


        ////////////////////////
        // set up player avatar
        my.sprite.player = this.physics.add.sprite(game.config.width/13, game.config.height/5, "myAtlas", `character_${my.playerColor || 'beige'}_idle`)
        my.sprite.player.setScale(0.11);
        my.sprite.player.setOrigin(0.5, 0.5);

        my.sprite.player.body.setSize(150, 210, true);
        my.sprite.player.setCollideWorldBounds(true);

        my.sprite.player.setMaxVelocity(300, 1000);
        my.sprite.player.setDragX(this.DRAG);

        /////////////////////////////
        // Enable collision handling
        this.physics.add.collider(my.sprite.player, this.groundLayer);
        this.physics.add.collider(my.sprite.player, this.movingPlatforms);

        ////////////////////////
        // set up saw boss (not present in level 1 or level 5)
        this.saw = null;

        if (this.currentLevel !== 1 && this.currentLevel !== this.TOTAL_LEVELS) {
            const sawSpawnTile = { x: 0, y: 10 };
            const tileSize = this.map.tileWidth;

            this.saw = this.physics.add.sprite(
                sawSpawnTile.x * tileSize + tileSize / 2,
                sawSpawnTile.y * tileSize + tileSize / 2,
                "saw"
            );
            this.saw.setScale(0.5);
            this.saw.body.setAllowGravity(false);

            this.sawPath = [];
            this.sawPathIndex = 0;
            this.nextSawPathTime = 0;

            // boss catches the player -> game over
            this.physics.add.overlap(my.sprite.player, this.saw, () => {
                if (this.isGameOver || this.isWin) return;

                this.isGameOver = true;
                this.saw.body.setVelocity(0, 0);
                this.lostSound.play();
                this.showEndScreen("The saw got you!");
            });
        }

        // collision with powerup
        this.physics.add.overlap(my.sprite.player, this.powerupGroup, (obj1, obj2) => {
            obj2.destroy(); // remove powerup on overlap
            this.powerupSound.play();
            const originalJUMP = this.JUMP_VELOCITY;
            this.JUMP_VELOCITY = -600
            this.time.delayedCall(1500, () => {
                this.JUMP_VELOCITY = originalJUMP;
            });
        });

        //collision with slowdown
        this.physics.add.overlap(my.sprite.player, this.slowdownGroup, (obj1, obj2) => {
            obj2.destroy(); // remove powerup on overlap
            this.slowdownSound.play();
            this.ACCELERATION = 100;
            this.DRAG = 1000;

            // cancel any previous slowdown reset so effects don't stack/extend
            if (this.slowdownTimer) {
                this.slowdownTimer.remove();
            }
            this.slowdownTimer = this.time.delayedCall(1300, () => {
                this.ACCELERATION = this.NORMAL_ACCELERATION;
                this.DRAG = this.NORMAL_DRAG;
                my.sprite.player.setDragX(this.NORMAL_DRAG);
                my.sprite.player.setMaxVelocity(300, 1000); // reset to normal
                this.slowdownTimer = null;
            });
        });

        //collision with food
        this.physics.add.overlap(my.sprite.player, this.foodGroup, (obj1, obj2) => {
            obj2.destroy(); // remove powerup on overlap
            this.HUNGER = Math.min(this.HUNGER_MAX, this.HUNGER + 12);
            this.foodSound.play();
        });

        // set up Phaser-provided cursor key input
        cursors = this.input.keyboard.createCursorKeys();

        this.input.keyboard.on('keydown-R', () => {
            this.scene.restart({ level: this.currentLevel });
        });

        // E advances dialogue one line at a time
        this.input.keyboard.on('keydown-E', () => {
            if (this.dialogueActive) {
                this.advanceDialogue();
            }
        });

        // SPACE skips dialogue, or continues to the next level after a win
        this.input.keyboard.on('keydown-SPACE', () => {
            if (this.dialogueActive) {
                this.endDialogue();
                return;
            }

            if (this.isWin && this.endScreenShown && this.currentLevel < this.TOTAL_LEVELS) {
                this.scene.restart({ level: this.currentLevel + 1 });
            }
        });

        // debug key listener (assigned to D key)
        this.input.keyboard.on('keydown-D', () => {
            this.physics.world.drawDebug = this.physics.world.drawDebug ? false : true
            this.physics.world.debugGraphic.clear()
        }, this);

        my.vfx.walking = this.add.particles(10, 100, "kenny-particles", {
            frame: ['smoke_03.png', 'smoke_09.png'],
            // TODO: Try: add random: true
            scale: {start: 0.02, end: 0.08},
            // TODO: Try: maxAliveParticles: 8,
            lifespan: 350,
            gravityY: -200,
            alpha: {start: 1, end: 0.1}, 
        });

        my.vfx.walking.stop();

        ////////////////
        // hunger bar //
        this.HUNGER_MAX = 100;
        this.HUNGER = 100;

        this.hungerBar = this.add.graphics();
        this.hungerBar.setScrollFactor(0);
        this.hungerBar.setDepth(9999);

        this.hungerLabel = this.add.text(160, 35, "HUNGER", {
            fontSize: "14px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5).setScrollFactor(0).setDepth(10000);

        this.time.addEvent({
            delay: 1000,
            loop: true,
            callback: () => {
                this.HUNGER = Math.max(0, this.HUNGER - 3);
            }
        });

        this.hungerBar.setVisible(true);

        this.updateHungerBar();

        this.cameras.main.setBounds(0, 0, this.map.widthInPixels, this.map.heightInPixels);
        this.cameras.main.startFollow(my.sprite.player, true, 0.25, 0.25); // (target, [,roundPixels][,lerpX][,lerpY])
        this.cameras.main.setDeadzone(10, 10);

        this.uiCamera = this.cameras.add(0, 0, game.config.width, game.config.height);
        this.uiCamera.setScroll(0, 0);

        this.uiCamera.ignore([
            this.backdropLayer,
            this.groundLayer,
            my.sprite.player,
            my.vfx.walking,
            ...(this.saw ? [this.saw] : []),
            ...this.powerups,
            ...this.slowdowns,
            ...this.food,
            ...this.goalZone,
            ...this.npcSprites,
            ...this.npcIndicators,
            ...this.movingPlatforms.getChildren()
        ]);

        ////////////////
        // end screen shaded box //
        const endBoxWidth = 500;
        const endBoxHeight = 180;
        this.endBox = this.add.graphics();
        this.endBox.fillStyle(0x000000, 0.8);
        this.endBox.fillRoundedRect(
            game.config.width / 2 - endBoxWidth / 2,
            game.config.height / 2 - endBoxHeight / 2 - 10,
            endBoxWidth,
            endBoxHeight,
            12
        );
        this.endBox.lineStyle(2, 0xffffff, 1);
        this.endBox.strokeRoundedRect(
            game.config.width / 2 - endBoxWidth / 2,
            game.config.height / 2 - endBoxHeight / 2 - 10,
            endBoxWidth,
            endBoxHeight,
            12
        );
        this.endBox.setScrollFactor(0);
        this.endBox.setDepth(9999);

        this.endText = this.add.text(
            game.config.width / 2,
            game.config.height / 2 - 30,
            "",
            {
                fontSize: "28px",
                color: "#ffffff",
                align: "center",
                fontStyle: "bold"
            }
        ).setOrigin(0.5).setScrollFactor(0).setDepth(10000);

        this.restartText = this.add.text(
            game.config.width / 2,
            game.config.height / 2 + 20,
            "Press R to play again",
            {
                fontSize: "16px",
                color: "#ffff00"
            }
        ).setOrigin(0.5).setScrollFactor(0).setDepth(10000);

        this.continueText = this.add.text(
            game.config.width / 2,
            game.config.height / 2 + 50,
            "Press SPACE for next level",
            {
                fontSize: "16px",
                color: "#00ff88"
            }
        ).setOrigin(0.5).setScrollFactor(0).setDepth(10000);

        ////////////////
        // dialogue box //
        const dialogueWidth = game.config.width - 160;
        const dialogueHeight = 110;
        const dialogueX = game.config.width / 2 - dialogueWidth / 2;
        const dialogueY = game.config.height - dialogueHeight - 30;

        this.dialogueBox = this.add.graphics();
        this.dialogueBox.fillStyle(0x000000, 0.8);
        this.dialogueBox.fillRoundedRect(dialogueX, dialogueY, dialogueWidth, dialogueHeight, 12);
        this.dialogueBox.lineStyle(2, 0xffffff, 1);
        this.dialogueBox.strokeRoundedRect(dialogueX, dialogueY, dialogueWidth, dialogueHeight, 12);
        this.dialogueBox.setScrollFactor(0);
        this.dialogueBox.setDepth(10000);

        this.dialogueText = this.add.text(
            dialogueX + 20,
            dialogueY + 18,
            "",
            {
                fontSize: "18px",
                color: "#ffffff",
                wordWrap: { width: dialogueWidth - 40 }
            }
        ).setScrollFactor(0).setDepth(10001);

        this.dialoguePrompt = this.add.text(
            dialogueX + dialogueWidth - 20,
            dialogueY + dialogueHeight - 24,
            "[E] Continue   [SPACE] Skip",
            {
                fontSize: "13px",
                color: "#ffff00"
            }
        ).setOrigin(1, 0).setScrollFactor(0).setDepth(10001);

        this.cameras.main.ignore([
            this.hungerBar,
            this.hungerLabel,
            this.endBox,
            this.endText,
            this.restartText,
            this.continueText,
            this.dialogueBox,
            this.dialogueText,
            this.dialoguePrompt
        ]);

        this.endBox.setVisible(false);
        this.endText.setVisible(false);
        this.restartText.setVisible(false);
        this.continueText.setVisible(false);
        this.dialogueBox.setVisible(false);
        this.dialogueText.setVisible(false);
        this.dialoguePrompt.setVisible(false);

        this.physics.add.overlap(my.sprite.player, this.goalGroup, (player, goal) => {

            if (this.isWin || this.isGameOver) return;

            this.isWin = true;
            this.controlsLocked = true;

            this.physics.pause();

            const px = goal.x;
            const py = goal.y;

            

            this.tweens.add({
                targets: player,
                scale: 0,
                duration: 700,
                ease: "Back.In",
                onComplete: () => {
                    player.setPosition(px, py);

                    const hasNext = this.currentLevel < this.TOTAL_LEVELS;
                    const message = hasNext
                        ? `Level ${this.currentLevel} Complete!`
                        : "You Win! All Levels Complete!";

                    this.showEndScreen(message, { hasNext });
                    this.winSound.play();
                }
            });

        });

        // npc interaction -> story dialogue
        this.physics.add.overlap(my.sprite.player, this.npcGroup, () => {
            if (this.npcTriggered || this.dialogueActive || this.isGameOver || this.isWin) return;

            const lines = this.dialogueData[this.currentLevel];
            if (!lines) return;

            this.npcTriggered = true;
            this.npcIndicators.forEach(indicator => indicator.setVisible(false));

            if (this.currentLevel === this.TOTAL_LEVELS) {
                // final level: dialogue leads straight into the winning ending
                this.startDialogue(lines, () => {
                    this.isWin = true;
                    this.showEndScreen("You Win! All Levels Complete!", { hasNext: false });
                    this.winSound.play();
                });
            } else {
                this.startDialogue(lines);
            }
        });

    }

    startDialogue(lines, onComplete) {
        if (this.dialogueActive || !lines || lines.length === 0) return;

        this.dialogueActive = true;
        this.dialogueLines = lines;
        this.dialogueIndex = 0;
        this.dialogueOnComplete = onComplete || null;

        my.sprite.player.body.setVelocityX(0);
        my.sprite.player.body.setAccelerationX(0);

        this.showDialogueLine();
    }

    showDialogueLine() {
        this.dialogueText.setText(this.dialogueLines[this.dialogueIndex]);
        this.dialogueBox.setVisible(true);
        this.dialogueText.setVisible(true);
        this.dialoguePrompt.setVisible(true);
    }

    advanceDialogue() {
        if (!this.dialogueActive) return;

        this.dialogueIndex++;

        if (this.dialogueIndex >= this.dialogueLines.length) {
            this.endDialogue();
        } else {
            this.showDialogueLine();
        }
    }

    endDialogue() {
        if (!this.dialogueActive) return;

        this.dialogueActive = false;
        this.dialogueBox.setVisible(false);
        this.dialogueText.setVisible(false);
        this.dialoguePrompt.setVisible(false);

        const onComplete = this.dialogueOnComplete;
        this.dialogueOnComplete = null;

        if (onComplete) onComplete();
    }

    showEndScreen(message, options = {}) {
        if (this.endScreenShown) return;

        this.endScreenShown = true;

        this.physics.pause();

        this.endBox.setVisible(true);
        this.endText.setText(message);
        this.endText.setVisible(true);

        if (options.hasNext) {
            this.restartText.setText("Press R to restart this level");
            this.continueText.setVisible(true);
        } else {
            this.restartText.setText("Press R to play again");
            this.continueText.setVisible(false);
        }

        this.restartText.setVisible(true);
    }


    update(time, delta) {

        if (this.HUNGER <= 0 && !this.isGameOver && !this.isWin) {
            this.isGameOver = true;
            this.lostSound.play();
            this.showEndScreen("Your stomach is empty!");
        }

        this.updateHungerBar();
        if (this.saw) this.updateSaw(time);

        if (this.dialogueActive) {
            my.sprite.player.body.setAccelerationX(0);
            my.sprite.player.body.setVelocityX(0);
            my.sprite.player.anims.play('idle');
            my.vfx.walking.stop();
            return;
        }

        const onGround = my.sprite.player.body.blocked.down;
        const accel = onGround ? this.ACCELERATION : this.ACCELERATION * 0.4;

        if(cursors.left.isDown) {
            // TODO: have the player accelerate to the left
            my.sprite.player.body.setAccelerationX(-accel);
            my.sprite.player.setFlip(true, false);
            my.sprite.player.anims.play('walk', true);
            if (my.sprite.player.body.blocked.down) {
                my.vfx.walking.start();
                my.vfx.walking.setPosition(
                    my.sprite.player.x + 5,
                    my.sprite.player.y + my.sprite.player.displayHeight / 2
                );
            }

        } else if(cursors.right.isDown) {
            // TODO: have the player accelerate to the right
            my.sprite.player.body.setAccelerationX(accel);
            my.sprite.player.resetFlip();
            my.sprite.player.anims.play('walk', true);
            if (my.sprite.player.body.blocked.down) {
                my.vfx.walking.start();
                my.vfx.walking.setPosition(
                    my.sprite.player.x - 5,
                    my.sprite.player.y + my.sprite.player.displayHeight / 2
                );
            }

        } else {
            // TODO: set acceleration to 0 and have DRAG take over
            my.sprite.player.body.setAccelerationX(0);
            //my.sprite.player.body.setDragX(this.DRAG);
            my.sprite.player.anims.play('idle');
            my.vfx.walking.stop();
        }

        //player duck
        if(cursors.down.isDown) {
            my.sprite.player.anims.play('duck', true);
            my.sprite.player.body.setSize(150, 140, true);
            my.sprite.player.setOrigin(0.5, 0.5);
        }
        else {
            my.sprite.player.setOrigin(0.5, 0.5);
            my.sprite.player.body.setSize(150, 210, true);
        }

        // player jump
        // note that we need body.blocked rather than body.touching b/c the former applies to tilemap tiles and the latter to the "ground"
        if(!my.sprite.player.body.blocked.down) {
            my.sprite.player.anims.play('jump');
            my.vfx.walking.stop();
        }
        if(my.sprite.player.body.blocked.down && Phaser.Input.Keyboard.JustDown(cursors.up)) {
            // TODO: set a Y velocity to have the player "jump" upwards (negative Y direction)
            my.sprite.player.body.setVelocityY(this.JUMP_VELOCITY);
            this.jumpSound.play();

            const vx = Phaser.Math.Clamp(
                my.sprite.player.body.velocity.x,
                -400,
                400
            );
            my.sprite.player.setVelocityX(vx);
        }
        if (my.sprite.player.body.touching.down) {
            this.movingPlatforms.children.iterate(platform => {
                if (!platform) return;
                if (my.sprite.player.body.touching.down &&
                    my.sprite.player.body.blocked.down &&
                    Phaser.Geom.Intersects.RectangleToRectangle(
                        my.sprite.player.getBounds(),
                        platform.getBounds()
                    )) {
                    my.sprite.player.y += platform.body.velocity.y * (1/60);
                }
            });
        }
    }

    // builds a grid of tiles the saw boss may fly through (any tile without "collides"/"collide" is open)
    buildNavGrid() {
        const grid = [];

        for (let y = 0; y < this.map.height; y++) {
            const row = [];
            for (let x = 0; x < this.map.width; x++) {
                const tile = this.groundLayer.getTileAt(x, y);
                const collides = tile && tile.properties && (tile.properties.collides || tile.properties.collide);
                row.push(!collides);
            }
            grid.push(row);
        }

        return grid;
    }

    // grid-based A* search over this.navGrid, returns an array of {x, y} tile coordinates (excluding start)
    findPath(start, goal) {
        const grid = this.navGrid;
        const w = this.map.width;
        const h = this.map.height;

        const inBounds = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
        if (!inBounds(start.x, start.y) || !inBounds(goal.x, goal.y)) return [];
        if (!grid[start.y][start.x] || !grid[goal.y][goal.x]) return [];

        const key = (x, y) => `${x},${y}`;
        const heuristic = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

        const open = [{ x: start.x, y: start.y, g: 0, f: heuristic(start, goal) }];
        const cameFrom = new Map();
        const gScore = new Map([[key(start.x, start.y), 0]]);
        const visited = new Set();

        while (open.length > 0) {
            open.sort((a, b) => a.f - b.f);
            const current = open.shift();
            const currentKey = key(current.x, current.y);

            if (current.x === goal.x && current.y === goal.y) {
                const path = [];
                let node = { x: current.x, y: current.y };
                let nodeKey = currentKey;
                while (cameFrom.has(nodeKey)) {
                    path.unshift(node);
                    node = cameFrom.get(nodeKey);
                    nodeKey = key(node.x, node.y);
                }
                return path;
            }

            if (visited.has(currentKey)) continue;
            visited.add(currentKey);

            for (const [dx, dy] of dirs) {
                const nx = current.x + dx;
                const ny = current.y + dy;
                if (!inBounds(nx, ny) || !grid[ny][nx]) continue;

                const neighborKey = key(nx, ny);
                const tentativeG = current.g + 1;

                if (!gScore.has(neighborKey) || tentativeG < gScore.get(neighborKey)) {
                    gScore.set(neighborKey, tentativeG);
                    cameFrom.set(neighborKey, { x: current.x, y: current.y });
                    open.push({ x: nx, y: ny, g: tentativeG, f: tentativeG + heuristic({ x: nx, y: ny }, goal) });
                }
            }
        }

        return [];
    }

    // chases the player along a pathfound route, ignoring tile collisions
    updateSaw(time) {
        if (this.isGameOver || this.isWin) {
            this.saw.body.setVelocity(0, 0);
            return;
        }

        this.saw.rotation += 0.15;

        const tileSize = this.map.tileWidth;

        if (time > this.nextSawPathTime) {
            this.nextSawPathTime = time + this.SAW_PATH_INTERVAL;

            const start = {
                x: Math.floor(this.saw.x / tileSize),
                y: Math.floor(this.saw.y / tileSize)
            };
            const goal = {
                x: Math.floor(my.sprite.player.x / tileSize),
                y: Math.floor(my.sprite.player.y / tileSize)
            };

            this.sawPath = this.findPath(start, goal);
            this.sawPathIndex = 0;
        }

        let target = null;

        while (this.sawPathIndex < this.sawPath.length) {
            const node = this.sawPath[this.sawPathIndex];
            const nodeX = node.x * tileSize + tileSize / 2;
            const nodeY = node.y * tileSize + tileSize / 2;

            if (Phaser.Math.Distance.Between(this.saw.x, this.saw.y, nodeX, nodeY) < 4) {
                this.sawPathIndex++;
                continue;
            }

            target = { x: nodeX, y: nodeY };
            break;
        }

        if (target) {
            this.physics.moveTo(this.saw, target.x, target.y, this.SAW_SPEED);
        } else {
            this.physics.moveToObject(this.saw, my.sprite.player, this.SAW_SPEED);
        }
    }
}