/**
 * DB/Skills/ModSkillTables.js
 *
 * customSkillId, customSkillInfoList, customSkillDescript and
 * customSkillTreeView: the mods' rows of the four skill tables, read after
 * the client's, in mod order. Each is a list of files shaped like the
 * client's own -- skillid.lub, skillinfolist.lub, skilldescript.lub,
 * skilltreeview.lub -- holding only a mod's rows: its new skills, and stock
 * ones it changes. Every mod's names come first, so the other tables can use
 * a mod's new SKID entries.
 *
 * A mod's skilltreeview.lub may also take skills out of a job's window, for
 * the skills its server no longer teaches:
 *
 *   SKILL_TREEVIEW_HIDE = { [JOBID.JT_GUILLOTINE_CROSS] = { SKID.GC_DARKILLUSION } }
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 */

import Client from 'Core/Client.js';
import Configs from 'Core/Configs.js';
import TextEncoding from 'Utils/CodepageManager.js';
import { lua } from 'DB/Loaders/LuaRuntime.js';
import ParsedTableCache from 'DB/Loaders/ParsedTableCache.js';
import JobId from 'DB/Jobs/JobConst.js';
import SKID from 'DB/Skills/SkillConst.js';
import SkillTreeView from 'DB/Skills/SkillTreeView.js';
import { resetHiddenSkills, hideSkill, placeSkill } from 'DB/Skills/SkillTreeMods.js';

/**
 * The mods' skill descriptions, by skill id, read before the client's own
 * (getSkillDescription). Kept apart: the client's table is put in place when
 * its file has loaded, which can be after the mods' have.
 */
export const ModSkillDescription = {};

/** fn, callable once; later calls do nothing. */
function once(fn) {
	let called = false;
	return (...args) => {
		if (!called) {
			called = true;
			fn(...args);
		}
	};
}

/**
 * Run a mod's skill table with SKID and JOBID as the client's tables see
 * them, a name nobody defined reading as 0. `globals` are cleared first, so
 * a file that leaves one out does not see the previous file's.
 */
async function runCustomSkillTable(filename, buffer, globals) {
	const ctx = lua.ctx;
	const jobIdWithJT = { ...JobId };
	for (const [key, value] of Object.entries(JobId)) {
		jobIdWithJT[`JT_${key}`] = value;
	}
	ctx.JOBID = jobIdWithJT;
	ctx.SKID = SKID;
	await lua.doString(`
		for _, name in ipairs({ ${globals.map(name => `"${name}"`).join(', ')} }) do _G[name] = nil end
		for name, unknown in pairs({ SKID = 0, JOBID = -1 }) do
			local known = _G[name]
			_G[name] = setmetatable({}, { __index = function(t, k) local id = known[k] return id ~= nil and id or unknown end })
		end
	`);
	lua.mountFile(filename, buffer);
	try {
		await lua.doFile(filename);
	} finally {
		lua.unmountFile(filename);
	}
}

/**
 * @param {object} deps
 * @param {function} deps.loadLuaValue the loader's (file, variable, callback, onEnd)
 * @param {function} deps.loadSkillInfoList the loader's (file, callback, onEnd)
 * @param {function} deps.getUserCharpage
 */
export function createModSkillTables({ loadLuaValue, loadSkillInfoList, getUserCharpage }) {
	/** The names a mod's skillid.lub gives its skills, into SKID. */
	function loadCustomSkillId(filename, onEnd) {
		loadLuaValue(
			filename,
			'SKID',
			json => {
				if (json && typeof json === 'object') {
					for (const [name, id] of Object.entries(json)) {
						if (typeof id === 'number' && id > 0) {
							SKID[name] = id;
						}
					}
				}
			},
			onEnd
		);
	}

	/** A mod's skillinfolist.lub: each skill it lists replaces the client's entry. */
	function loadCustomSkillInfoList(filename, onEnd) {
		// Not the client's table again, if the mod's file has none.
		ParsedTableCache.runSerializedForLuaVm(lua, async () => lua.doStringSync('SKILL_INFO_LIST = nil'))
			.catch(error => console.error(`[loadCustomSkillInfoList] ${filename}: `, error))
			.finally(() => loadSkillInfoList(filename, null, onEnd));
	}

	/** A mod's skilldescript.lub: each skill it describes replaces the client's text. */
	function loadCustomSkillDescript(filename, onEnd) {
		Client.loadFile(
			filename,
			file => {
				const buffer = file instanceof ArrayBuffer ? new Uint8Array(file) : file;
				ParsedTableCache.runSerializedForLuaVm(lua, async () => {
					console.log('Loading file "' + filename + '"...');
					await runCustomSkillTable(filename, buffer, ['SKILL_DESCRIPT']);
					const table = {};
					const charpage = getUserCharpage();
					lua.ctx.addCustomSkillDescript = (skillId, line) => {
						table[skillId] = (table[skillId] || '') + TextEncoding.decode(line, charpage) + '\n';
						return 1;
					};
					lua.doStringSync(`
						for skillId, lines in pairs(SKILL_DESCRIPT or {}) do
							if type(lines) == "table" then
								for _, line in ipairs(lines) do addCustomSkillDescript(skillId, line) end
							else
								addCustomSkillDescript(skillId, lines)
							end
						end
					`);
					Object.assign(ModSkillDescription, table);
				})
					.catch(error => console.error(`[loadCustomSkillDescript] ${filename}: `, error))
					.finally(onEnd);
			},
			onEnd
		);
	}

	/**
	 * A mod's skilltreeview.lub: SKILL_TREEVIEW_FOR_JOB places its skills in
	 * jobs' windows (a skill already on a slot it takes moves to a free one), and
	 * SKILL_TREEVIEW_HIDE takes skills out of them.
	 */
	function loadCustomSkillTreeView(filename, onEnd) {
		Client.loadFile(
			filename,
			file => {
				const buffer = file instanceof ArrayBuffer ? new Uint8Array(file) : file;
				ParsedTableCache.runSerializedForLuaVm(lua, async () => {
					console.log('Loading file "' + filename + '"...');
					await runCustomSkillTable(filename, buffer, ['SKILL_TREEVIEW_FOR_JOB', 'SKILL_TREEVIEW_HIDE']);
					// A name the client does not know reads as -1 (a job) or 0 (a skill).
					const known = (jobId, skillId) => {
						if (Number(jobId) >= 0 && Number(skillId) > 0) {
							return true;
						}
						console.error(`[loadCustomSkillTreeView] ${filename}: an unknown job or skill name; left out`);
						return false;
					};
					lua.ctx.placeCustomSkill = (jobId, pos, skillId) => {
						if (known(jobId, skillId) && !placeSkill(SkillTreeView, jobId, pos, skillId)) {
							console.error(`[loadCustomSkillTreeView] ${filename}: no skill tree for job ${jobId}`);
						}
						return 1;
					};
					lua.ctx.hideCustomSkill = (jobId, skillId) => {
						if (known(jobId, skillId)) {
							hideSkill(jobId, skillId);
						}
						return 1;
					};
					lua.doStringSync(`
						for jobId, skills in pairs(SKILL_TREEVIEW_FOR_JOB or {}) do
							for pos, skillId in pairs(skills) do placeCustomSkill(jobId, pos, skillId) end
						end
						for jobId, skills in pairs(SKILL_TREEVIEW_HIDE or {}) do
							for _, skillId in ipairs(skills) do hideCustomSkill(jobId, skillId) end
						end
					`);
				})
					.catch(error => console.error(`[loadCustomSkillTreeView] ${filename}: `, error))
					.finally(onEnd);
			},
			onEnd
		);
	}

	/**
	 * Read every mod's skill tables, in order
	 *
	 * @param {function} onEnd - once every table has been read, or has failed
	 */
	function loadCustomSkillTables(onEnd) {
		resetHiddenSkills();
		for (const id of Object.keys(ModSkillDescription)) {
			delete ModSkillDescription[id];
		}
		const steps = [
			['customSkillId', loadCustomSkillId],
			['customSkillInfoList', loadCustomSkillInfoList],
			['customSkillDescript', loadCustomSkillDescript],
			['customSkillTreeView', loadCustomSkillTreeView]
		].flatMap(([key, load]) => {
			const files = Configs.get(key, []);
			return Array.isArray(files) ? files.map(file => [load, file]) : [];
		});
		const next = (index = 0) => {
			if (index >= steps.length) {
				onEnd();
				return;
			}
			const [load, file] = steps[index];
			load(
				file,
				once(() => next(index + 1))
			);
		};
		next();
	}

	return { loadCustomSkillTables };
}
