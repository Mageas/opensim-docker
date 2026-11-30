import { answerHelperRequest, buyLand, quoteLand } from '#lib/server/money/helper.js';
import { runtime } from '#lib/server/runtime.js';
import { addressKey } from 'shared/server/rate-limit';
import type { RequestHandler } from './$types';

/** The viewer's Buy land window, which buys the currency a parcel needs beyond the balance. */
export const POST: RequestHandler = ({ request, url, getClientAddress }) => {
	const { payments, db, grid } = runtime();
	const context = {
		payments,
		db,
		origin: url.origin,
		gridName: grid.name,
		address: addressKey(getClientAddress())
	};
	return answerHelperRequest(context, request, {
		preflightBuyLandPrep: quoteLand,
		buyLandPrep: buyLand
	});
};
