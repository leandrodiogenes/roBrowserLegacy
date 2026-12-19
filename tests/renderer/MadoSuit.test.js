import { describe, expect, it } from 'vitest';
import DB from 'DB/DBManager.js';
import JobId from 'DB/Jobs/JobConst.js';
import StatusState from 'DB/Status/StatusState.js';
import EntityStateInit from 'Renderer/Entity/EntityState.js';

describe('Mado Gear armor appearance', () => {
	it('uses the suit only while the suit status and Mado option are active', () => {
		const entity = { _job: JobId.MECHANIC, costume: 0, head: 0, _madoSuit: true };
		EntityStateInit.call(entity);

		entity.effectState = StatusState.EffectState.MADOGEAR;
		expect(entity.costume).toBe(JobId.MADO_SUIT);

		entity._madoSuit = false;
		entity.effectState = entity.effectState;
		expect(entity.costume).toBe(JobId.MECHANIC2);

		entity.effectState = 0;
		expect(entity.costume).toBe(0);
	});

	it('resolves the suit body and palette separately from the robot', () => {
		expect(DB.getBodyPath(JobId.MADO_SUIT, 0)).not.toBe(DB.getBodyPath(JobId.MECHANIC2, 0));
		expect(DB.getBodyPath(JobId.MADO_SUIT, 1)).not.toContain('costume_1');
		expect(DB.getBodyPalPath(JobId.MADO_SUIT, 0, 1)).not.toBe(DB.getBodyPalPath(JobId.MECHANIC2, 0, 1));
	});
});
