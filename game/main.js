import { Game } from './game-main.js';
import { preShake, postShake, tickShake } from './animations/shake.js';
import { fadeIn } from './animations/fading.js';
import { CANVAS_WIDTH, CANVAS_HEIGHT, FADE_IN_DELAY_MS, FADE_IN_COMPLETE_MS, GameState } from './config/constants.js';
import { startLoadingScreen } from './loading.js';
import { installDevConsole } from './multiplayer/localPlayer2.js';

const loading = startLoadingScreen();

window.addEventListener("load", function () {
    loading.finish().then(() => {
        const canvas = document.getElementById("canvas1");
        const ctx = canvas.getContext("2d");
        canvas.width = CANVAS_WIDTH;
        canvas.height = CANVAS_HEIGHT;

        const game = new Game(canvas, canvas.width, canvas.height);
        // dev-only: firedogDev in the DevTools console (multiplayer/localPlayer2.js)
        installDevConsole(game);
        let lastTime = 0;

        function animate(timeStamp) {
            const rawDelta = timeStamp - lastTime;
            lastTime = timeStamp;
            const deltaTime = rawDelta > 100 ? 100 : rawDelta;
            game.deltaTime = deltaTime;

            if (game.shakeActive) tickShake(deltaTime);

            game.updateGlobalOverlays(deltaTime);
            game.coop.update(deltaTime);

            switch (game.gameState) {
                case GameState.CUTSCENE: {
                    if (game.fadingIn) {
                        if (!game.fadingInInitiated) {
                            game.fadingInInitiated = true;
                            game.waitForFadeInOpacity = true;
                            canvas.style.opacity = 0;
                            setTimeout(() => {
                                game.fadingIn = false;
                                game.fadingInInitiated = false;
                                fadeIn(canvas, FADE_IN_DELAY_MS, () => { });
                            }, FADE_IN_DELAY_MS);
                            setTimeout(() => {
                                game.waitForFadeInOpacity = false;
                            }, FADE_IN_COMPLETE_MS);
                        }
                    } else {
                        game.currentCutscene.draw(ctx);

                        if (game.menu.pause.isPaused && game.currentMenu) {
                            game.currentMenu.menuActive = true;
                            game.currentMenu.draw(ctx);
                            game.currentMenu.update(deltaTime);
                        }
                    }
                    break;
                }

                case GameState.MENU: {
                    game.isPlayerInGame = false;
                    game.currentMenu.menuActive = true;
                    game.currentMenu.draw(ctx);
                    game.currentMenu.update(deltaTime);
                    break;
                }

                case GameState.GAMEPLAY: {
                    game.update(deltaTime);

                    const canShake =
                        game.shakeActive &&
                        !game.menu.pause.isPaused &&
                        game.tutorial.tutorialPause === false;

                    if (canShake) preShake(ctx);
                    game.draw(ctx);
                    if (canShake) postShake(ctx);

                    if (game.distortionActive || game.distortionEffect.amount > 0.01) {
                        game.distortionEffect.apply(ctx);
                    }

                    game.UI.draw(ctx);

                    if (game.currentMenu) {
                        game.currentMenu.menuActive = true;
                        game.currentMenu.draw(ctx);
                        game.currentMenu.update(deltaTime);
                    }
                    break;
                }
            }

            if (game.gameState === GameState.MENU) {
                game.menuLayer.drawToasts(game.metaToasts, game.coinConvertToasts, game.coop.onMapScreen ? game.coop.notices : []);
            } else {
                game.menuLayer.drawToasts(game.coop.notices);
            }

            requestAnimationFrame(animate);
        }
        animate(0);
    });
});
