import { NetSession } from '../../../game/multiplayer/net/netSession.js';
import { DEFAULT_SERVER_URL } from '../../../game/multiplayer/net/protocol.js';
import { MenuNavigator } from '../../../game/menu/menuNavigator.js';
import { ForestMapMenu } from '../../../game/menu/forestMap.js';
import { PlayModeMenu } from '../../../game/menu/playModeMenu.js';
import { MultiplayerMenu } from '../../../game/menu/multiplayer/multiplayerMenu.js';
import { LobbyBrowserMenu } from '../../../game/menu/multiplayer/lobbyBrowserMenu.js';
import { LobbyMenu } from '../../../game/menu/multiplayer/lobbyMenu.js';
import { DifficultyMenu } from '../../../game/menu/difficultyMenu.js';
import { makeSdk } from '../../multiplayer/net/fakeColyseus.js';

export const SERVER = DEFAULT_SERVER_URL;

export const SHINY_LOOK = '{"skin":"shinySkin","cosmetics":{},"chroma":{}}';

export async function settle(rounds = 5) {
    for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

export const key = (name) => ({
    key: name,
    preventDefault: jest.fn(),
    stopImmediatePropagation: jest.fn(),
});

export const click = (target) => ({
    target,
    clientX: 0,
    clientY: 0,
    preventDefault: jest.fn(),
    stopImmediatePropagation: jest.fn(),
});

function stubMenu(game) {
    const menu = {
        menuActive: false,
        getNavState: () => ({ selectedOption: 0 }),
        activateMenu: jest.fn(() => {
            for (const name in game.menu) game.menu[name].menuActive = false;
            menu.menuActive = true;
            game.currentMenu = menu;
        }),
    };
    menu.activateFromNav = jest.fn((state) => menu.activateMenu(state));
    return menu;
}

export function makeGame({ sdk = makeSdk(), unlocked = {} } = {}) {
    const game = {
        width: 1920,
        height: 689,
        canSelect: true,
        canSelectForestMap: true,
        isPlayerInGame: false,
        cutsceneActive: false,
        currentMenu: null,
        currentMap: null,

        audioHandler: { menu: { playSound: jest.fn(), stopSound: jest.fn() } },
        input: { handleEscapeKey: jest.fn() },
        saveGameState: jest.fn(),
        canvas: {
            width: 1920,
            height: 689,
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 689 }),
        },

        multiplayerName: '',
        multiplayerServer: SERVER,
        multiplayerNotice: null,

        map1Unlocked: true,
        map2Unlocked: false,
        map3Unlocked: false,
        map4Unlocked: false,
        map5Unlocked: false,
        map6Unlocked: false,
        map7Unlocked: false,
        bonusMap1Unlocked: false,
        bonusMap2Unlocked: false,
        bonusMap3Unlocked: false,
        glacikalDefeated: false,
        elyvorgDefeated: false,
        ...unlocked,
    };

    game.net = new NetSession({ loadSdk: async () => sdk });

    const forestMap = stubMenu(game);
    forestMap.game = game;
    forestMap.isNodeUnlocked = ForestMapMenu.prototype.isNodeUnlocked;
    forestMap.canEnterBonusMap3 = ForestMapMenu.prototype.canEnterBonusMap3;
    forestMap.sharedNodes = ForestMapMenu.prototype.sharedNodes;
    forestMap.ownNodeUnlocked = ForestMapMenu.prototype.ownNodeUnlocked;
    forestMap.ownBonusMap3Sealed = ForestMapMenu.prototype.ownBonusMap3Sealed;

    game.menu = {
        main: stubMenu(game),
        forestMap,
        pause: { isPaused: false, menuActive: false },
        gameOver: { menuActive: false },
        wardrobe: {
            menuActive: false,
            currentSkinKey: 'shinySkin',
            getCurrentCosmeticKey: () => 'none',
            getCurrentCosmeticsChromaState: () => ({}),
        },
    };
    game.menu.playMode = new PlayModeMenu(game);
    game.menu.multiplayer = new MultiplayerMenu(game);
    game.menu.lobbyBrowser = new LobbyBrowserMenu(game);
    game.menu.lobby = new LobbyMenu(game);
    game.menu.difficulty = new DifficultyMenu(game);

    game.nav = new MenuNavigator(game);
    game.openMenu = (menu, arg = 0) => game.nav.open(menu, arg);
    game.goBackMenu = () => game.nav.back();
    game.nav.setRoot(game.menu.main, 0);

    return { game, sdk };
}

// BaseMenu listens on document for good, so an old test's menus would still react.
export function closeMenus(game) {
    if (!game) return;
    for (const name in game.menu) game.menu[name].menuActive = false;
}

export function render(menu) {
    menu.ensurePanel();
    menu.syncPanel();
    return menu.panel;
}

// By name: a failing toBe on the menu objects makes Jest print the whole game and run out of memory.
export const nameOf = (game, menu) => Object.keys(game.menu).find((name) => game.menu[name] === menu) ?? null;
export const current = (game) => nameOf(game, game.currentMenu);

export const statusOf = (menu) => {
    render(menu);
    const line = menu.panel.querySelector('.mp-status');
    return { text: line.hidden ? '' : line.querySelector('.mp-status__text').textContent, tone: line.className.replace(/.*mp-status--/, '') };
};
