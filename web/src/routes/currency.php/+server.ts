import {
	answerHelperRequest,
	buyCurrencyForViewer,
	quoteCurrency
} from '#lib/server/money/helper.js';
import { runtime } from '#lib/server/runtime.js';
import { addressKey } from 'shared/server/rate-limit';
import type { RequestHandler } from './$types';

/** The viewer's Buy currency window. The simulator gives viewers this portal as its economy URL. */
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
		getCurrencyQuote: quoteCurrency,
		buyCurrency: buyCurrencyForViewer
	});
};
