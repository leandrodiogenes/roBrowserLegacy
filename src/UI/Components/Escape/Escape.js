/**
 * UI/Components/Escape/Escape.js
 *
 * Game Escape window, manage options
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 *
 * @author Vincent Thibault
 */

import KEYS from 'Controls/KeyEventHandler.js';
import DB from 'DB/DBManager.js';
import Renderer from 'Renderer/Renderer.js';
import UIManager from 'UI/UIManager.js';
import GUIComponent from 'UI/GUIComponent.js';
import ExitHooks from 'UI/ExitHooks.js';
import MenuHooks from 'UI/MenuHooks.js';
import SoundOption from 'UI/Components/SoundOption/SoundOption.js';
import GraphicsOption from 'UI/Components/GraphicsOption/GraphicsOption.js';
import ShortCutOption from 'UI/Components/ShortCutOption/ShortCutOption.js';
import htmlText from './Escape.html?raw';
import cssText from './Escape.css?raw';

/**
 * Create Escape window component
 */
const Escape = new GUIComponent('Escape', cssText);

/**
 * Render HTML
 */
Escape.render = () => htmlText;

/**
 * Initialize UI
 */
Escape.init = function init() {
	const root = this.getRoot();
	const rect = this._host.getBoundingClientRect();
	this._host.style.top = (Renderer.height - rect.height) * 0.75 + 'px';
	this._host.style.left = (Renderer.width - rect.width) * 0.5 + 'px';
	this.draggable();

	const nodeBtn = root.querySelector('.node');
	if (nodeBtn) {
		nodeBtn.addEventListener('mousedown', function (event) {
			event.stopImmediatePropagation();
			return false;
		});
	}

	// Only used in specific case
	root.querySelectorAll('button').forEach(function (el) {
		el.style.display = '';
	});
	root.querySelectorAll('.resurection, .savepoint').forEach(function (el) {
		el.style.display = 'none';
	});

	root.querySelector('.sound').addEventListener('click', onToggleSoundUI);
	root.querySelector('.graphics').addEventListener('click', onToggleGraphicUI);
	root.querySelector('.resurection').addEventListener('click', function () {
		Escape.onResurectionRequest();
	});
	root.querySelector('.savepoint').addEventListener('click', onSavePoint);
	root.querySelector('.charselect').addEventListener('click', function () {
		ExitHooks.emit('charSelect', 'escape');
		Escape.onCharSelectionRequest();
	});
	root.querySelector('.hotkey').addEventListener('click', onToggleShortcutUI);
	root.querySelector('.exit').addEventListener('click', function () {
		ExitHooks.emit('login', 'escape');
		Escape.onExitRequest();
	});
	root.querySelector('.cancel').addEventListener('click', hideMenu);

	// Buttons added by plugins (UI/MenuHooks.js)
	renderHookedButtons();
	MenuHooks.onChange(renderHookedButtons);

	// Start hidden
	this._host.style.display = 'none';
};

/**
 * Window must not be visible once append
 * but need to be here to manage key event
 */
Escape.onAppend = function onAppend() {
	this._host.style.display = 'none';
};

/**
 * Reset buttons once UI is removed
 */
Escape.onRemove = function onRemove() {
	closeSavePointPrompt();
	this._host.style.display = 'none';
	const root = this.getRoot();
	root.querySelectorAll('.resurection, .savepoint').forEach(function (el) {
		el.style.display = 'none';
	});
	root.querySelectorAll('.graphics, .sound, .hotkey, .hooked, .charselect, .exit').forEach(function (el) {
		el.style.display = '';
	});
};

/**
 * Key Listener
 *
 * @param {object} event
 * @return {boolean}
 */
Escape.onKeyDown = function onKeyDown(event) {
	if (event.which === KEYS.ESCAPE || event.key === 'Escape') {
		if (_savePointPrompt) {
			// the client's question is modal (g_windowMgr.Confirm): Escape answers it no, the menu stays
			closeSavePointPrompt();
		} else if (this._host.style.display === 'none') {
			this._host.style.display = '';
			this.focus();
		} else {
			hideMenu();
		}
	}
};

/**
 * Click on Sound button, toggle the UI
 */
function onToggleSoundUI() {
	if (!SoundOption._host || !SoundOption._host.parentNode) {
		SoundOption.append();
	} else {
		SoundOption.remove();
	}
}

/**
 * Click on Graphic button, toggle the UI
 */
function onToggleGraphicUI() {
	if (!GraphicsOption._host || !GraphicsOption._host.parentNode) {
		GraphicsOption.append();
	} else {
		GraphicsOption.remove();
	}
}

/**
 * @var {object|null} the save point question while it is open
 */
let _savePointPrompt = null;

/**
 * Return to last save point: UIEscOptionWnd asks first (MSI_MOVETO_SAVEPOINT, Yes/No) and
 * closes the menu only on yes
 */
function onSavePoint() {
	if (_savePointPrompt) {
		return;
	}
	_savePointPrompt = UIManager.showPromptBox(
		DB.getClientMessage('MSI_MOVETO_SAVEPOINT', 1548, 'Do you want to return to your save point?'),
		'ok',
		'cancel',
		function () {
			_savePointPrompt = null;
			Escape._host.style.display = 'none';
			Escape.onReturnSavePointRequest();
		},
		function () {
			_savePointPrompt = null;
		}
	);
}

/**
 * The question goes with the death menu (revived meanwhile, or the menu removed)
 */
function closeSavePointPrompt() {
	if (_savePointPrompt) {
		_savePointPrompt.remove();
		_savePointPrompt = null;
	}
}

/**
 * Hide the menu (Return to game, Escape), and the save point question with it: the client's is modal, so
 * it never outlives the menu
 */
function hideMenu() {
	closeSavePointPrompt();
	Escape._host.style.display = 'none';
}

/**
 * Click on Shortcut button, toggle the UI
 */
function onToggleShortcutUI() {
	if (!ShortCutOption._host || !ShortCutOption._host.parentNode) {
		ShortCutOption.append();
	} else {
		ShortCutOption.remove();
	}
}

/**
 * Show death menu (called when player dies)
 * UIEscOptionWnd's dead layouts: [Resurrection], Return to last save point, Return to game
 */
Escape.showDeathMenu = function showDeathMenu(hasSiegfried) {
	const root = this.getRoot();
	this._host.style.display = '';
	root.querySelector('.savepoint').style.display = '';
	if (hasSiegfried) {
		root.querySelector('.resurection').style.display = '';
	}
	root.querySelectorAll('.graphics, .sound, .hotkey, .hooked, .charselect, .exit').forEach(function (el) {
		el.style.display = 'none';
	});
};

/**
 * Reset to normal menu (called when player resurrects)
 */
Escape.resetMenu = function resetMenu() {
	closeSavePointPrompt();
	this._host.style.display = 'none';
	const root = this.getRoot();
	root.querySelectorAll('.resurection, .savepoint').forEach(function (el) {
		el.style.display = 'none';
	});
	root.querySelectorAll('.graphics, .sound, .hotkey, .hooked, .charselect, .exit').forEach(function (el) {
		el.style.display = '';
	});
};

/**
 * Draw the buttons plugins added (UI/MenuHooks.js) after the settings buttons,
 * from their own pictures, the way the menu's buttons are drawn. Hidden with
 * the settings buttons while the death menu shows.
 */
function renderHookedButtons() {
	const root = Escape.getRoot();
	const exit = root.querySelector('.exit');
	if (!exit) {
		return;
	}
	root.querySelectorAll('.hooked').forEach(el => el.remove());

	const settingsShown = root.querySelector('.graphics')?.style.display !== 'none';
	MenuHooks.list().forEach(button => {
		const el = document.createElement('button');
		el.className = 'hooked';
		el.dataset.background = button.background;
		if (button.hover) {
			el.dataset.hover = button.hover;
		}
		if (button.down) {
			el.dataset.down = button.down;
		}
		if (button.title) {
			el.title = button.title;
			el.setAttribute('aria-label', button.title);
		}
		el.style.display = settingsShown ? '' : 'none';
		el.addEventListener('click', () => MenuHooks.press(button));
		GUIComponent.processDataAttrs(el);
		exit.before(el);
	});
}

/**
 * @var {function} callback when player want to resurect using Token of Siegfried
 */
Escape.onResurectionRequest = function onResurectionRequest() {};

/**
 * @var {function} callback to define to disconnect from game
 */
Escape.onExitRequest = function onExitRequest() {};

/**
 * @var {function} callback when player want to resurect using Token of Siegfried
 */
Escape.onReturnSavePointRequest = function onReturnSavePointRequest() {};

/**
 * @var {function} callback when player want to return to char selection
 */
Escape.onCharSelectionRequest = function onCharSelectionRequest() {};

Escape.mouseMode = GUIComponent.MouseMode.STOP;
Escape.needFocus = true;

/**
 * Create component and export it
 */
export default UIManager.addComponent(Escape);
